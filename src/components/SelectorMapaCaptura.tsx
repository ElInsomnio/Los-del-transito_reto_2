import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { LIMITES_ZONA_UNIMAG } from '../types';
import type { Via } from '../types';

interface SelectorMapaCapturaProps {
  lat: number;
  lng: number;
  vias: Via[];
  cuadraActiva: string;
  alCambiarUbicacion: (lat: number, lng: number) => void;
}

function crearIconoMarcadorMovible(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: '<div style="width:22px;height:22px;border-radius:9999px;background:#1d4ed8;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.45);cursor:grab;"></div>',
  });
}

function limitarAZona(lat: number, lng: number): [number, number] {
  const [[sur, oeste], [norte, este]] = LIMITES_ZONA_UNIMAG;
  return [
    Math.min(norte, Math.max(sur, lat)),
    Math.min(este, Math.max(oeste, lng)),
  ];
}

export function SelectorMapaCaptura({
  lat,
  lng,
  cuadraActiva,
  alCambiarUbicacion,
}: SelectorMapaCapturaProps) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const marcadorRef = useRef<L.Marker | null>(null);
  const callbackRef = useRef(alCambiarUbicacion);
  callbackRef.current = alCambiarUbicacion;
  const omitirSiguientePanRef = useRef(false);

  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor || mapaRef.current) return;

    const [latInicial, lngInicial] = limitarAZona(lat, lng);

    const mapa = L.map(contenedor, {
      center: [latInicial, lngInicial],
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
      if (usandoRespaldo) return;
      usandoRespaldo = true;
      mapa.removeLayer(capaOsm);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19,
      }).addTo(mapa);
    });
    capaOsm.addTo(mapa);

    const marcador = L.marker([latInicial, lngInicial], {
      draggable: true,
      icon: crearIconoMarcadorMovible(),
    }).addTo(mapa);

    marcador.on('dragend', () => {
      const pos = marcador.getLatLng();
      const [latSegura, lngSegura] = limitarAZona(pos.lat, pos.lng);
      marcador.setLatLng([latSegura, lngSegura]);
      omitirSiguientePanRef.current = true;
      callbackRef.current(latSegura, lngSegura);
    });

    mapa.on('click', (evento: L.LeafletMouseEvent) => {
      const [latSegura, lngSegura] = limitarAZona(
        evento.latlng.lat,
        evento.latlng.lng
      );
      marcador.setLatLng([latSegura, lngSegura]);
      omitirSiguientePanRef.current = true;
      callbackRef.current(latSegura, lngSegura);
    });

    mapaRef.current = mapa;
    marcadorRef.current = marcador;

    const timer = window.setTimeout(() => mapa.invalidateSize({ pan: false }), 150);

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
      marcadorRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!marcadorRef.current || !mapaRef.current) return;
    const [latSegura, lngSegura] = limitarAZona(lat, lng);
    marcadorRef.current.setLatLng([latSegura, lngSegura]);
    if (omitirSiguientePanRef.current) {
      omitirSiguientePanRef.current = false;
      return;
    }
    mapaRef.current.panTo([latSegura, lngSegura], { animate: true });
  }, [lat, lng]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div className="h-56 w-full sm:h-64">
        <div ref={contenedorRef} className="h-full w-full" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
        <span>Toca el mapa o arrastra el punto azul.</span>
        <span className="font-mono tabular-nums text-slate-800">
          {lat.toFixed(5)}, {lng.toFixed(5)} · {cuadraActiva}
        </span>
      </div>
    </div>
  );
}
