import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { HeatLayer } from 'leaflet.heat';
import { Check, MapPin, X } from 'lucide-react';
import type { Reporte, Via } from '../types';
import {
  CENTRO_UNIMAG,
  ETIQUETAS_ACTOR,
  ETIQUETAS_CATEGORIA_CORTA,
  LIMITES_ZONA_UNIMAG,
} from '../types';
import { encontrarCuadraMasCercana, resolverRutaFoto } from '../logic/captura';

export type ModoCapaMapa = 'calor' | 'puntos' | 'ambos';

interface MapaSantaMartaProps {
  reportes: Reporte[];
  vias: Via[];
  capaActiva: ModoCapaMapa;
  cuadraSeleccionada?: string;
  alSeleccionarReporte?: (reporte: Reporte) => void;
  alEliminarReporte?: (id: string) => void;
  alMoverReporte?: (id: string, lat: number, lng: number, cuadra: string) => void;
  alturaClase?: string;
}

interface MovimientoActivo {
  id: string;
  lat: number;
  lng: number;
  cuadra: string;
}

function colorPorNivel(nivel: Reporte['criticidad']['nivel']): string {
  if (nivel === 'Alto') return '#dc2626';
  if (nivel === 'Medio') return '#d97706';
  return '#16a34a';
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function crearIconoPinMovimiento(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: '<div style="width:28px;height:28px;border-radius:9999px;background:rgba(29,78,216,0.22);display:flex;align-items:center;justify-content:center;cursor:grab;"><div style="width:16px;height:16px;border-radius:9999px;background:#1d4ed8;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.5);"></div></div>',
  });
}

function limitarAZona(lat: number, lng: number): [number, number] {
  const [[sur, oeste], [norte, este]] = LIMITES_ZONA_UNIMAG;
  return [
    Math.min(norte, Math.max(sur, lat)),
    Math.min(este, Math.max(oeste, lng)),
  ];
}

interface HeatLayerConMetodos extends L.Layer {
  setLatLngs: (latlngs: Array<[number, number, number]>) => this;
}

export function MapaSantaMarta({
  reportes,
  vias,
  capaActiva,
  cuadraSeleccionada,
  alSeleccionarReporte,
  alEliminarReporte,
  alMoverReporte,
  alturaClase = 'h-[520px] lg:h-[620px]',
}: MapaSantaMartaProps) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const capaCalorRef = useRef<HeatLayerConMetodos | null>(null);
  const capaPuntosRef = useRef<L.LayerGroup | null>(null);
  const marcadoresPorIdRef = useRef<Map<string, { marker: L.CircleMarker; nivel: Reporte['criticidad']['nivel'] }>>(
    new Map()
  );
  const marcadorMovimientoRef = useRef<L.Marker | null>(null);

  const reportesRef = useRef(reportes);
  reportesRef.current = reportes;
  const viasRef = useRef(vias);
  viasRef.current = vias;

  const alSeleccionarRef = useRef(alSeleccionarReporte);
  alSeleccionarRef.current = alSeleccionarReporte;
  const alEliminarRef = useRef(alEliminarReporte);
  alEliminarRef.current = alEliminarReporte;
  const alMoverRef = useRef(alMoverReporte);
  alMoverRef.current = alMoverReporte;

  const [errorTeselas, setErrorTeselas] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState<{
    src: string;
    titulo: string;
  } | null>(null);
  const [idAEliminar, setIdAEliminar] = useState<string | null>(null);
  const [movimientoActivo, setMovimientoActivo] = useState<MovimientoActivo | null>(null);

  const movimientoIdRef = useRef<string | null>(null);
  movimientoIdRef.current = movimientoActivo?.id ?? null;

  const actualizarCoordenadaMovimiento = (latBruta: number, lngBruta: number) => {
    const [lat, lng] = limitarAZona(latBruta, lngBruta);
    const cercana = encontrarCuadraMasCercana(lat, lng, viasRef.current);
    setMovimientoActivo((prev) =>
      prev
        ? {
            ...prev,
            lat,
            lng,
            cuadra: cercana ? cercana.via.id : prev.cuadra,
          }
        : null
    );
  };

  const actualizarCoordenadaRef = useRef(actualizarCoordenadaMovimiento);
  actualizarCoordenadaRef.current = actualizarCoordenadaMovimiento;

  // Inicializar instancia de Leaflet limitada al sector Vía Unimag
  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor || mapaRef.current) return;

    const mapa = L.map(contenedor, {
      center: CENTRO_UNIMAG,
      zoom: 16,
      minZoom: 15,
      maxZoom: 19,
      maxBounds: LIMITES_ZONA_UNIMAG,
      maxBoundsViscosity: 1.0,
      zoomControl: true,
    });

    let usandoRespaldo = false;
    const capaOsm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    });

    capaOsm.on('tileerror', () => {
      if (usandoRespaldo) {
        setErrorTeselas(true);
        return;
      }
      usandoRespaldo = true;
      mapa.removeLayer(capaOsm);
      const capaRespaldo = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
        {
          attribution: '&copy; OpenStreetMap &copy; CARTO',
          subdomains: 'abcd',
          maxZoom: 19,
        }
      );
      capaRespaldo.on('tileerror', () => {
        setErrorTeselas(true);
      });
      capaRespaldo.addTo(mapa);
    });

    capaOsm.addTo(mapa);

    mapa.on('popupopen', (e) => {
      const el = e.popup.getElement();
      if (!el) return;
      const botonFoto = el.querySelector<HTMLElement>('[data-ampliar-foto]');
      if (botonFoto) {
        botonFoto.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const src = botonFoto.getAttribute('data-ampliar-foto');
          const titulo = botonFoto.getAttribute('data-ampliar-titulo') ?? 'Evidencia';
          if (src) {
            setFotoAmpliada({ src, titulo });
          }
        };
      }
      const botonMover = el.querySelector<HTMLElement>('[data-mover-reporte]');
      if (botonMover) {
        botonMover.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const id = botonMover.getAttribute('data-mover-reporte');
          const encontrado = reportesRef.current.find((rep) => rep.id === id);
          if (encontrado) {
            mapa.closePopup();
            const [latSegura, lngSegura] = limitarAZona(encontrado.lat, encontrado.lng);
            window.requestAnimationFrame(() => {
              setMovimientoActivo({
                id: encontrado.id,
                lat: latSegura,
                lng: lngSegura,
                cuadra: encontrado.cuadra,
              });
            });
          }
        };
      }
      const botonEliminar = el.querySelector<HTMLElement>('[data-eliminar-reporte]');
      if (botonEliminar) {
        botonEliminar.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const id = botonEliminar.getAttribute('data-eliminar-reporte');
          if (id) {
            mapa.closePopup();
            window.requestAnimationFrame(() => {
              setIdAEliminar(id);
            });
          }
        };
      }
    });

    capaPuntosRef.current = L.layerGroup().addTo(mapa);
    mapaRef.current = mapa;

    // Ajuste de tamaño tras render inicial y cambios del contenedor
    const timer = window.setTimeout(() => {
      mapa.invalidateSize({ pan: false });
    }, 150);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        mapa.invalidateSize({ pan: false });
      });
      observer.observe(contenedor);
    }

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
      mapa.remove();
      mapaRef.current = null;
      capaCalorRef.current = null;
      capaPuntosRef.current = null;
      marcadoresPorIdRef.current.clear();
      marcadorMovimientoRef.current = null;
    };
  }, []);

  // Gestionar marcador arrastrable y clic en mapa cuando se está moviendo un reporte
  const hayMovimientoActivo = movimientoActivo !== null;
  const movLat = movimientoActivo?.lat;
  const movLng = movimientoActivo?.lng;

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa) return;

    if (!hayMovimientoActivo || movLat === undefined || movLng === undefined) {
      if (marcadorMovimientoRef.current) {
        mapa.removeLayer(marcadorMovimientoRef.current);
        marcadorMovimientoRef.current = null;
      }
      return;
    }

    const [latSegura, lngSegura] = limitarAZona(movLat, movLng);

    if (!marcadorMovimientoRef.current) {
      const marker = L.marker([latSegura, lngSegura], {
        draggable: true,
        zIndexOffset: 1000,
        icon: crearIconoPinMovimiento(),
      }).addTo(mapa);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const [latPin, lngPin] = limitarAZona(pos.lat, pos.lng);
        marker.setLatLng([latPin, lngPin]);
        actualizarCoordenadaRef.current(latPin, lngPin);
      });

      marcadorMovimientoRef.current = marker;
    } else {
      marcadorMovimientoRef.current.setLatLng([latSegura, lngSegura]);
    }
  }, [hayMovimientoActivo, movLat, movLng]);

  useEffect(() => {
    const mapa = mapaRef.current;
    const contenedor = contenedorRef.current;
    if (!mapa || !hayMovimientoActivo) {
      if (contenedor) {
        L.DomUtil.removeClass(contenedor, 'leaflet-crosshair');
      }
      return;
    }

    L.DomUtil.addClass(contenedor!, 'leaflet-crosshair');
    const manejarClicMapa = (evento: L.LeafletMouseEvent) => {
      actualizarCoordenadaRef.current(evento.latlng.lat, evento.latlng.lng);
    };

    mapa.on('click', manejarClicMapa);
    return () => {
      mapa.off('click', manejarClicMapa);
      if (contenedor) {
        L.DomUtil.removeClass(contenedor, 'leaflet-crosshair');
      }
    };
  }, [hayMovimientoActivo]);

  // Centrar mapa si se filtra una cuadra específica
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !cuadraSeleccionada) return;
    const via = vias.find((v) => v.id === cuadraSeleccionada);
    if (via) {
      mapa.panTo([via.lat, via.lng], { animate: true });
    }
  }, [vias, cuadraSeleccionada]);

  // Actualizar capa de calor in-place sin destruirla ni reconstruirla en cambios de modo
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa) return;

    const debeMostrarCalor = (capaActiva === 'calor' || capaActiva === 'ambos') && reportes.length > 0;
    if (!debeMostrarCalor) {
      if (capaCalorRef.current) {
        mapa.removeLayer(capaCalorRef.current);
        capaCalorRef.current = null;
      }
      return;
    }

    const puntosCalor: Array<[number, number, number]> = reportes.map((r) => {
      const intensidad = Math.min(1, Math.max(0.25, r.criticidad.puntaje / 9));
      return [r.lat, r.lng, intensidad];
    });

    if (capaCalorRef.current) {
      capaCalorRef.current.setLatLngs(puntosCalor);
    } else {
      const capaCalor = new HeatLayer(puntosCalor, {
        radius: 36,
        blur: 22,
        maxZoom: 17,
        max: 0.85,
        minOpacity: 0.45,
        gradient: {
          0.25: '#22c55e',
          0.55: '#f59e0b',
          0.8: '#ea580c',
          1.0: '#dc2626',
        },
      }) as unknown as HeatLayerConMetodos;
      mapa.addLayer(capaCalor);
      capaCalorRef.current = capaCalor;
    }
  }, [reportes, capaActiva]);

  // Actualizar puntos individuales cuando cambian reportes o visibilidad de capa
  useEffect(() => {
    const mapa = mapaRef.current;
    const grupoPuntos = capaPuntosRef.current;
    if (!mapa || !grupoPuntos) return;

    grupoPuntos.clearLayers();
    marcadoresPorIdRef.current.clear();

    if (capaActiva !== 'puntos' && capaActiva !== 'ambos') return;

    const puedeMover = Boolean(alMoverRef.current);
    const puedeEliminar = Boolean(alEliminarRef.current);

    for (const r of reportes) {
      const color = colorPorNivel(r.criticidad.nivel);
      const estaEnMovimiento = movimientoIdRef.current === r.id;
      const punto = L.circleMarker([r.lat, r.lng], {
        radius: r.criticidad.nivel === 'Alto' ? 7 : 6,
        color: estaEnMovimiento ? '#1d4ed8' : '#ffffff',
        weight: estaEnMovimiento ? 3 : 2,
        fillColor: color,
        fillOpacity: estaEnMovimiento ? 0.35 : 0.92,
      });

      const fechaLegible = r.fecha_hora.replace('T', ' ');
      const desgloseTexto = r.criticidad.desglose
        ? `Cat ${r.criticidad.desglose.pesoCategoria} + Vía ${r.criticidad.desglose.pesoVia} + Franja ${r.criticidad.desglose.pesoFranja}`
        : '';
      const obsTexto = r.observaciones?.trim() ?? '';
      const revTexto = r.revisar?.trim() ?? '';

      const obsHtml = obsTexto
        ? `<div style="font-size:11px;color:#1e293b;margin-top:6px;line-height:1.35;">${escaparHtml(obsTexto)}</div>`
        : '';

      const revHtml = revTexto
        ? `<div style="font-size:11px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:4px;padding:4px 6px;margin-top:6px;"><strong>Por revisar:</strong> ${escaparHtml(revTexto)}</div>`
        : '';

      const fotoUrl = r.foto ? resolverRutaFoto(r.foto) : '';
      const fotoHtml = r.foto
        ? `<div style="margin-top:8px;">
             <button type="button" data-ampliar-foto="${escaparHtml(fotoUrl)}" data-ampliar-titulo="${escaparHtml(r.id)} · ${escaparHtml(r.cuadra)}" style="display:block;width:100%;padding:0;border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc;cursor:zoom-in;overflow:hidden;">
               <img src="${escaparHtml(fotoUrl)}" alt="Evidencia ${escaparHtml(r.id)}" onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.style.display='block';}" style="display:block;width:100%;max-height:190px;object-fit:contain;margin:0 auto;" />
               <div style="display:none;font-size:11px;color:#64748b;padding:8px;text-align:left;">Evidencia pendiente de archivo (${escaparHtml(r.foto)})</div>
             </button>
             <div style="font-size:10px;color:#64748b;margin-top:3px;">Toca la imagen para ampliar</div>
           </div>`
        : '';

      const accionesHtml =
        puedeMover || puedeEliminar
          ? `<div style="margin-top:8px;padding-top:6px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;gap:6px;">
               ${
                 puedeMover
                   ? `<button type="button" data-mover-reporte="${escaparHtml(r.id)}" style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;">Mover ubicación</button>`
                   : '<span></span>'
               }
               ${
                 puedeEliminar
                   ? `<button type="button" data-eliminar-reporte="${escaparHtml(r.id)}" style="background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;">Eliminar</button>`
                   : ''
               }
             </div>`
          : '';

      const popupHtml = `
        <div style="min-width:225px;max-width:270px;font-family:inherit;color:#0f172a;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;margin-bottom:4px;">
            <span>${escaparHtml(r.id)} · ${escaparHtml(r.cuadra)}</span>
            <span style="color:${color};">${escaparHtml(r.criticidad.nivel)} (${r.criticidad.puntaje})</span>
          </div>
          <div style="font-size:12px;color:#334155;margin-bottom:2px;">
            <strong>${escaparHtml(ETIQUETAS_CATEGORIA_CORTA[r.categoria])}</strong>
          </div>
          <div style="font-size:11px;color:#475569;margin-bottom:4px;">
            ${escaparHtml(ETIQUETAS_ACTOR[r.actor])} · ${escaparHtml(fechaLegible)}
          </div>
          ${
            desgloseTexto
              ? `<div style="font-size:11px;font-family:monospace;color:#475569;background:#f1f5f9;padding:3px 6px;border-radius:4px;">${escaparHtml(desgloseTexto)}</div>`
              : ''
          }
          ${obsHtml}
          ${revHtml}
          ${fotoHtml}
          ${accionesHtml}
        </div>
      `;

      punto.on('click', (evento: L.LeafletMouseEvent) => {
        if (movimientoIdRef.current) {
          L.DomEvent.stopPropagation(evento);
          actualizarCoordenadaRef.current(evento.latlng.lat, evento.latlng.lng);
          return;
        }
        L.popup({ maxWidth: 290 })
          .setLatLng(punto.getLatLng())
          .setContent(popupHtml)
          .openOn(mapa);
        alSeleccionarRef.current?.(r);
      });

      punto.addTo(grupoPuntos);
      marcadoresPorIdRef.current.set(r.id, {
        marker: punto,
        nivel: r.criticidad.nivel,
      });
    }
  }, [reportes, capaActiva]);

  // Resaltar el marcador en movimiento sin reconstruir las capas del mapa
  useEffect(() => {
    const idActivo = movimientoActivo?.id ?? null;
    marcadoresPorIdRef.current.forEach(({ marker, nivel }, id) => {
      const activo = id === idActivo;
      marker.setStyle({
        color: activo ? '#1d4ed8' : '#ffffff',
        weight: activo ? 3 : 2,
        fillColor: colorPorNivel(nivel),
        fillOpacity: activo ? 0.35 : 0.92,
      });
    });
  }, [movimientoActivo?.id, reportes, capaActiva]);

  const restablecerVista = () => {
    mapaRef.current?.setView(CENTRO_UNIMAG, 16, { animate: true });
  };

  const cambiarCuadraEnMovimiento = (nuevaCuadraId: string) => {
    const via = vias.find((v) => v.id === nuevaCuadraId);
    if (!via) return;
    const [latSegura, lngSegura] = limitarAZona(via.lat, via.lng);
    setMovimientoActivo((prev) =>
      prev
        ? {
            ...prev,
            cuadra: via.id,
            lat: latSegura,
            lng: lngSegura,
          }
        : null
    );
    mapaRef.current?.panTo([latSegura, lngSegura], { animate: true });
  };

  return (
    <div className={`relative w-full ${alturaClase} overflow-hidden rounded-xl border border-slate-200 bg-slate-100`}>
      <div ref={contenedorRef} className="h-full w-full" />

      <button
        type="button"
        onClick={restablecerVista}
        className="absolute right-3 top-3 z-[400] rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        Centrar zona
      </button>

      {movimientoActivo && alMoverReporte && (
        <div className="absolute inset-x-3 bottom-3 z-[450] rounded-xl border border-blue-200 bg-white/95 px-4 py-3 text-xs text-slate-800 shadow-lg backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-blue-950">
                <MapPin className="h-4 w-4 text-blue-700" />
                <span>
                  Moviendo reporte <code className="font-mono">{movimientoActivo.id}</code>
                </span>
              </p>
              <p className="text-slate-700">
                Haz clic sobre el mapa o arrastra el pin azul hasta la nueva ubicación.{' '}
                <span className="font-mono text-slate-800">
                  ({movimientoActivo.lat.toFixed(5)}, {movimientoActivo.lng.toFixed(5)})
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Cuadra destino"
                value={movimientoActivo.cuadra}
                onChange={(e) => cambiarCuadraEnMovimiento(e.target.value)}
                className="min-h-[38px] max-w-[260px] rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {vias.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.id} · {v.nombre}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  alMoverReporte(
                    movimientoActivo.id,
                    movimientoActivo.lat,
                    movimientoActivo.lng,
                    movimientoActivo.cuadra
                  );
                  setMovimientoActivo(null);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                Guardar posición
              </button>

              <button
                type="button"
                onClick={() => setMovimientoActivo(null)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {errorTeselas && !movimientoActivo && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] max-w-xs rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-xs text-amber-900">
          Sin conexión a teselas de OpenStreetMap. La capa de calor y los puntos locales siguen activos.
        </div>
      )}

      {fotoAmpliada && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={fotoAmpliada.titulo}
          onClick={() => setFotoAmpliada(null)}
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <p className="font-mono text-sm font-semibold text-slate-900">
                {fotoAmpliada.titulo}
              </p>
              <button
                type="button"
                onClick={() => setFotoAmpliada(null)}
                aria-label="Cerrar imagen"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[78vh] items-center justify-center bg-slate-100 p-3">
              <img
                src={fotoAmpliada.src}
                alt={fotoAmpliada.titulo}
                className="max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {idAEliminar && alEliminarReporte && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Confirmar eliminación de ${idAEliminar}`}
          onClick={() => setIdAEliminar(null)}
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Eliminar reporte <span className="font-mono">{idAEliminar}</span>
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              El registro se quitará del mapa de calor, de los filtros y de los cálculos de
              criticidad en este navegador.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIdAEliminar(null)}
                className="min-h-[40px] rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  alEliminarReporte(idAEliminar);
                  setIdAEliminar(null);
                }}
                className="min-h-[40px] rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
              >
                Eliminar reporte
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
