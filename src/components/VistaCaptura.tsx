import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Crosshair, EyeOff, RotateCcw, ShieldCheck, Timer } from 'lucide-react';
import type {
  ActorObstruccion,
  CategoriaObstruccion,
  Criterios,
  Reporte,
  Via,
} from '../types';
import {
  CENTRO_UNIMAG,
  ETIQUETAS_ACTOR,
  ETIQUETAS_CATEGORIA,
  estaEnZonaUnimag,
} from '../types';
import { calcularCriticidad } from '../logic/criticidad';
import {
  aplicarDifuminadoEnPunto,
  construirNuevoReporte,
  encontrarCuadraMasCercana,
  obtenerFechaHoraLocalISO,
  procesarFotoParaWeb,
} from '../logic/captura';
import { SelectorMapaCaptura } from './SelectorMapaCaptura';

interface VistaCapturaProps {
  vias: Via[];
  criterios: Criterios;
  reportesExistentes: Reporte[];
  alGuardarReporte: (nuevo: Reporte) => { ok: boolean; error?: string };
  alIrATablero: () => void;
}

const CATEGORIAS: Array<{ id: CategoriaObstruccion; etiqueta: string; detalle: string }> = [
  {
    id: 'doble_fila',
    etiqueta: ETIQUETAS_CATEGORIA.doble_fila,
    detalle: 'Vehículo detenido en carril activo o zona prohibida',
  },
  {
    id: 'bloqueo_rampa_cebra_paradero',
    etiqueta: ETIQUETAS_CATEGORIA.bloqueo_rampa_cebra_paradero,
    detalle: 'Impide el cruce seguro o acceso de sillas de ruedas',
  },
  {
    id: 'invasion_anden',
    etiqueta: ETIQUETAS_CATEGORIA.invasion_anden,
    detalle: 'Mercancía, mesas o vehículos ocupando paso peatonal',
  },
];

const ACTORES: Array<{ id: ActorObstruccion; etiqueta: string }> = [
  { id: 'vehiculo_particular', etiqueta: ETIQUETAS_ACTOR.vehiculo_particular },
  { id: 'motocicleta', etiqueta: ETIQUETAS_ACTOR.motocicleta },
  { id: 'vehiculo_carga', etiqueta: ETIQUETAS_ACTOR.vehiculo_carga },
  { id: 'mobiliario_comercial', etiqueta: ETIQUETAS_ACTOR.mobiliario_comercial },
];

export function VistaCaptura({
  vias,
  criterios,
  reportesExistentes,
  alGuardarReporte,
  alIrATablero,
}: VistaCapturaProps) {
  const viaInicial = vias[0];
  const [lat, setLat] = useState<number>(viaInicial?.lat ?? CENTRO_UNIMAG[0]);
  const [lng, setLng] = useState<number>(viaInicial?.lng ?? CENTRO_UNIMAG[1]);
  const [cuadraId, setCuadraId] = useState<string>(viaInicial?.id ?? 'CR22-C32-GLOR');
  const [distanciaCuadra, setDistanciaCuadra] = useState<number>(0);

  const [categoria, setCategoria] = useState<CategoriaObstruccion | null>(null);
  const [actor, setActor] = useState<ActorObstruccion | null>(null);
  const [fechaHora, setFechaHora] = useState<string>(() => obtenerFechaHoraLocalISO());

  const [fotoDataUrl, setFotoDataUrl] = useState<string | null>(null);
  const [fotoOriginalUrl, setFotoOriginalUrl] = useState<string | null>(null);
  const [infoFoto, setInfoFoto] = useState<string | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [modoDifuminar, setModoDifuminar] = useState(false);
  const [observaciones, setObservaciones] = useState<string>('');
  const [revisar, setRevisar] = useState<string>('');

  const [cargandoGps, setCargandoGps] = useState(false);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [reporteGuardado, setReporteGuardado] = useState<{
    reporte: Reporte;
    segundosTardados: number;
  } | null>(null);

  // Cronómetro de prueba rápida (< 30 segundos, RF-01)
  const [inicioMs, setInicioMs] = useState<number | null>(null);
  const [segundosTranscurridos, setSegundosTranscurridos] = useState<number>(0);
  const inputFotoRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inicioMs === null || reporteGuardado !== null) return;
    const intervalo = window.setInterval(() => {
      setSegundosTranscurridos(Math.floor((Date.now() - inicioMs) / 100) / 10);
    }, 100);
    return () => window.clearInterval(intervalo);
  }, [inicioMs, reporteGuardado]);

  const iniciarCronometroSiAplica = () => {
    if (inicioMs === null) {
      setInicioMs(Date.now());
    }
  };

  const viaSeleccionada = useMemo(
    () => vias.find((v) => v.id === cuadraId) ?? vias[0],
    [vias, cuadraId]
  );

  const criticidadPrevia = useMemo(() => {
    if (!categoria || !cuadraId) return null;
    return calcularCriticidad(
      { cuadra: cuadraId, categoria, fecha_hora: fechaHora },
      vias,
      criterios
    );
  }, [categoria, cuadraId, fechaHora, vias, criterios]);

  const manejarPuntoMapa = (nuevaLat: number, nuevaLng: number) => {
    iniciarCronometroSiAplica();
    setLat(nuevaLat);
    setLng(nuevaLng);
    setMensajeError(null);
    const cercana = encontrarCuadraMasCercana(nuevaLat, nuevaLng, vias);
    if (cercana) {
      setCuadraId(cercana.via.id);
      setDistanciaCuadra(cercana.distanciaMetros);
    }
  };

  const manejarCambioCuadraManual = (id: string) => {
    iniciarCronometroSiAplica();
    setCuadraId(id);
    const encontrada = vias.find((v) => v.id === id);
    if (encontrada) {
      setLat(encontrada.lat);
      setLng(encontrada.lng);
      setDistanciaCuadra(0);
    }
  };

  const usarUbicacionGps = () => {
    iniciarCronometroSiAplica();
    setMensajeError(null);

    if (!navigator.geolocation) {
      setMensajeError('Este navegador no soporta geolocalización. Selecciona el punto en el mapa.');
      return;
    }

    setCargandoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCargandoGps(false);
        const { latitude, longitude } = pos.coords;
        if (!estaEnZonaUnimag(latitude, longitude)) {
          setMensajeError(
            'Tu ubicación GPS actual está fuera del sector Vía Unimag. Marca el punto directamente sobre las cuadras del mapa.'
          );
          return;
        }
        manejarPuntoMapa(latitude, longitude);
      },
      () => {
        setCargandoGps(false);
        setMensajeError(
          'No fue posible obtener señal GPS. Toca directamente la cuadra en el mapa.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
    );
  };

  const manejarArchivoFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    iniciarCronometroSiAplica();
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setMensajeError(null);
    setProcesandoFoto(true);
    try {
      const resultado = await procesarFotoParaWeb(archivo, 1024);
      setFotoDataUrl(resultado.dataUrl);
      setFotoOriginalUrl(resultado.dataUrl);
      setModoDifuminar(false);
      setInfoFoto(
        `Lista para web (${resultado.ancho}×${resultado.alto} px · ${resultado.tamanoKB} KB)`
      );
    } catch (err) {
      setMensajeError(err instanceof Error ? err.message : 'Error al procesar la foto.');
    } finally {
      setProcesandoFoto(false);
    }
  };

  const manejarToqueDifuminado = async (e: React.MouseEvent<HTMLImageElement>) => {
    if (!modoDifuminar || !fotoDataUrl || procesandoFoto) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // Calcular coordenadas reales dentro del área visible de la imagen (object-contain)
    const imgEl = e.currentTarget;
    const natW = imgEl.naturalWidth || rect.width;
    const natH = imgEl.naturalHeight || rect.height;
    const ratioContenedor = rect.width / rect.height;
    const ratioImagen = natW / natH;

    let renderW = rect.width;
    let renderH = rect.height;
    let offsetX = 0;
    let offsetY = 0;

    if (ratioImagen > ratioContenedor) {
      renderH = rect.width / ratioImagen;
      offsetY = (rect.height - renderH) / 2;
    } else {
      renderW = rect.height * ratioImagen;
      offsetX = (rect.width - renderW) / 2;
    }

    const xNorm = (e.clientX - rect.left - offsetX) / renderW;
    const yNorm = (e.clientY - rect.top - offsetY) / renderH;
    if (xNorm < 0 || xNorm > 1 || yNorm < 0 || yNorm > 1) return;

    setProcesandoFoto(true);
    try {
      const res = await aplicarDifuminadoEnPunto(fotoDataUrl, xNorm, yNorm);
      setFotoDataUrl(res.dataUrl);
      setInfoFoto((prev) =>
        prev ? `${prev.split(' · ')[0]} · ${res.tamanoKB} KB (zona difuminada)` : `${res.tamanoKB} KB`
      );
    } catch {
      setMensajeError('No se pudo difuminar esa zona.');
    } finally {
      setProcesandoFoto(false);
    }
  };

  const manejarEnvio = (e: React.FormEvent) => {
    e.preventDefault();
    setMensajeError(null);

    if (!categoria) {
      setMensajeError('Selecciona la categoría de la obstrucción.');
      return;
    }
    if (!actor) {
      setMensajeError('Selecciona el tipo de actor.');
      return;
    }

    const nuevo = construirNuevoReporte(
      {
        lat,
        lng,
        cuadra: cuadraId,
        categoria,
        actor,
        foto: fotoDataUrl,
        fechaHora,
        observaciones,
        revisar,
      },
      reportesExistentes,
      vias,
      criterios
    );

    const resp = alGuardarReporte(nuevo);
    if (!resp.ok) {
      setMensajeError(resp.error ?? 'No se pudo guardar el reporte.');
      return;
    }

    const tiempoFinal = inicioMs ? Math.max(1, Math.round((Date.now() - inicioMs) / 100) / 10) : 1.0;
    setReporteGuardado({ reporte: nuevo, segundosTardados: tiempoFinal });
  };

  const reiniciarFormulario = () => {
    setCategoria(null);
    setActor(null);
    setFotoDataUrl(null);
    setFotoOriginalUrl(null);
    setInfoFoto(null);
    setModoDifuminar(false);
    setObservaciones('');
    setRevisar('');
    setFechaHora(obtenerFechaHoraLocalISO());
    setReporteGuardado(null);
    setInicioMs(null);
    setSegundosTranscurridos(0);
    setMensajeError(null);
    if (inputFotoRef.current) {
      inputFotoRef.current.value = '';
    }
  };

  if (reporteGuardado) {
    const { reporte, segundosTardados } = reporteGuardado;
    const colorNivel =
      reporte.criticidad.nivel === 'Alto'
        ? 'text-red-700'
        : reporte.criticidad.nivel === 'Medio'
          ? 'text-amber-700'
          : 'text-emerald-700';

    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-medium text-emerald-700">Registro guardado en navegador</p>
            <h2 className="mt-1 text-2xl font-semibold text-slate-900">
              Reporte {reporte.id} incorporado al mapa
            </h2>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Check className="h-5 w-5" />
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Cuadra y sector</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {reporte.cuadra} · {viaSeleccionada?.sector}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Criticidad calculada</dt>
            <dd className={`mt-0.5 font-mono font-semibold tabular-nums ${colorNivel}`}>
              {reporte.criticidad.nivel} · {reporte.criticidad.puntaje} pts
              {reporte.criticidad.desglose && (
                <span className="ml-2 text-xs font-normal text-slate-500">
                  ({reporte.criticidad.desglose.pesoCategoria} +{' '}
                  {reporte.criticidad.desglose.pesoVia} +{' '}
                  {reporte.criticidad.desglose.pesoFranja})
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Categoría y actor</dt>
            <dd className="mt-0.5 text-slate-800">
              {ETIQUETAS_CATEGORIA[reporte.categoria]} · {ETIQUETAS_ACTOR[reporte.actor]}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Tiempo de captura</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
              {segundosTardados.toFixed(1)} s{' '}
              <span className="font-sans text-xs text-slate-500">
                ({segundosTardados <= 30 ? 'Cumple meta < 30 s' : 'Completado'})
              </span>
            </dd>
          </div>
          {reporte.observaciones && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">Observaciones</dt>
              <dd className="mt-0.5 text-slate-800">{reporte.observaciones}</dd>
            </div>
          )}
          {reporte.revisar && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-amber-700">Nota de revisión</dt>
              <dd className="mt-0.5 text-amber-900">{reporte.revisar}</dd>
            </div>
          )}
        </dl>

        {reporte.foto && (
          <div className="mt-5">
            <p className="mb-1.5 text-xs text-slate-500">Evidencia guardada</p>
            <img
              src={reporte.foto}
              alt={`Evidencia ${reporte.id}`}
              className="max-h-72 w-full rounded-xl border border-slate-200 bg-slate-100 object-contain"
            />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={alIrATablero}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
          >
            Ver en mapa de calor
          </button>
          <button
            type="button"
            onClick={reiniciarFormulario}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            Registrar otro
          </button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={manejarEnvio} className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Captura rápida de obstrucción
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Marca el punto, elige categoría y actor. La vía y la franja horaria se asignan
            automáticamente.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Timer className="h-4 w-4 text-slate-500" />
          <span>Cronómetro:</span>
          <span
            className={`font-mono text-sm font-semibold tabular-nums ${
              segundosTranscurridos > 30 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {segundosTranscurridos.toFixed(1)} s
          </span>
          <span className="text-slate-400">/ 30.0 s</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Columna izquierda: Ubicación */}
        <div className="space-y-4 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">1. Ubicación en la zona</h2>
              <button
                type="button"
                onClick={usarUbicacionGps}
                disabled={cargandoGps}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
              >
                <Crosshair className="h-4 w-4" />
                {cargandoGps ? 'Obteniendo GPS...' : 'Usar mi ubicación'}
              </button>
            </div>

            <SelectorMapaCaptura
              lat={lat}
              lng={lng}
              vias={vias}
              cuadraActiva={cuadraId}
              alCambiarUbicacion={manejarPuntoMapa}
            />

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Cuadra asignada{' '}
                  {distanciaCuadra > 0 ? `(a ${distanciaCuadra} m)` : ''}
                </span>
                <select
                  value={cuadraId}
                  onChange={(e) => manejarCambioCuadraManual(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {vias.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} · {v.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Fecha y hora</span>
                <input
                  type="datetime-local"
                  value={fechaHora}
                  onChange={(e) => {
                    iniciarCronometroSiAplica();
                    setFechaHora(e.target.value);
                  }}
                  className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>

            {viaSeleccionada && (
              <p className="mt-2.5 text-xs text-slate-500">
                Sector: <strong className="font-medium text-slate-700">{viaSeleccionada.sector}</strong>{' '}
                · Clasificación en <code className="font-mono">vias.json</code>:{' '}
                <strong className="font-medium text-slate-700">
                  {viaSeleccionada.tipo_via === 'arterial' ? 'Vía arterial' : 'Vía secundaria'}
                </strong>
              </p>
            )}
          </div>
        </div>

        {/* Columna derecha: Categoría, Actor, Foto y Envío */}
        <div className="space-y-4 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="mb-3 text-base font-semibold text-slate-900">
              2. Categoría de obstrucción
            </h2>
            <div className="space-y-2">
              {CATEGORIAS.map((cat) => {
                const activo = categoria === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      iniciarCronometroSiAplica();
                      setCategoria(cat.id);
                      setMensajeError(null);
                    }}
                    className={`flex min-h-[48px] w-full flex-col items-start rounded-xl border px-4 py-2.5 text-left transition-colors ${
                      activo
                        ? 'border-blue-700 bg-blue-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-medium">{cat.etiqueta}</span>
                    <span className="text-xs text-slate-500">{cat.detalle}</span>
                  </button>
                );
              })}
            </div>

            <h2 className="mb-3 mt-5 text-base font-semibold text-slate-900">
              3. Tipo de actor
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ACTORES.map((item) => {
                const activo = actor === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      iniciarCronometroSiAplica();
                      setActor(item.id);
                      setMensajeError(null);
                    }}
                    className={`flex min-h-[48px] items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-medium transition-colors ${
                      activo
                        ? 'border-blue-700 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {item.etiqueta}
                  </button>
                );
              })}
            </div>

            <h2 className="mb-2 mt-5 text-base font-semibold text-slate-900">
              4. Foto de evidencia (opcional)
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">
                <Camera className="h-4 w-4 text-slate-600" />
                <span>{procesandoFoto ? 'Procesando imagen...' : 'Adjuntar o tomar foto'}</span>
                <input
                  ref={inputFotoRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={manejarArchivoFoto}
                  className="sr-only"
                />
              </label>

              {fotoDataUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => setModoDifuminar((v) => !v)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      modoDifuminar
                        ? 'border-blue-700 bg-blue-50 text-blue-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>{modoDifuminar ? 'Toca placa o rostro' : 'Difuminar placa'}</span>
                  </button>

                  {fotoOriginalUrl && fotoDataUrl !== fotoOriginalUrl && (
                    <button
                      type="button"
                      onClick={() => setFotoDataUrl(fotoOriginalUrl)}
                      className="min-h-[44px] px-2 text-xs font-medium text-slate-700 hover:underline"
                    >
                      Restaurar original
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setFotoDataUrl(null);
                      setFotoOriginalUrl(null);
                      setInfoFoto(null);
                      setModoDifuminar(false);
                      if (inputFotoRef.current) inputFotoRef.current.value = '';
                    }}
                    className="min-h-[44px] px-2 text-xs font-medium text-red-700 hover:underline"
                  >
                    Quitar foto
                  </button>
                </>
              )}
            </div>

            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>
                La imagen se conserva nítida y visible (máx. 1024 px, sin metadatos EXIF). Puedes
                activar «Difuminar placa» para ocultar placas o rostros puntualmente.
              </span>
            </p>

            {fotoDataUrl && (
              <div className="mt-3">
                <img
                  src={fotoDataUrl}
                  alt="Vista previa de evidencia"
                  onClick={manejarToqueDifuminado}
                  className={`max-h-72 w-full rounded-xl border bg-slate-100 object-contain ${
                    modoDifuminar
                      ? 'cursor-crosshair border-blue-600 ring-2 ring-blue-200'
                      : 'border-slate-200'
                  }`}
                />
                {infoFoto && <p className="mt-1 font-mono text-xs text-slate-500">{infoFoto}</p>}
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Observaciones (opcional)
                </span>
                <input
                  type="text"
                  value={observaciones}
                  onChange={(e) => {
                    iniciarCronometroSiAplica();
                    setObservaciones(e.target.value);
                  }}
                  placeholder="Ej. Camioneta junto al sardinel"
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Nota para revisar (opcional)
                </span>
                <input
                  type="text"
                  value={revisar}
                  onChange={(e) => {
                    iniciarCronometroSiAplica();
                    setRevisar(e.target.value);
                  }}
                  placeholder="Ej. Confirmar si era paradero"
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>

            {/* Cálculo previo transparente */}
            {criticidadPrevia && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <span className="text-slate-600">
                  Índice calculado:{' '}
                  <strong className="font-mono text-slate-900">
                    {criticidadPrevia.desglose?.pesoCategoria} (cat) +{' '}
                    {criticidadPrevia.desglose?.pesoVia} (vía) +{' '}
                    {criticidadPrevia.desglose?.pesoFranja} (
                    {criticidadPrevia.desglose?.franja}) = {criticidadPrevia.puntaje} pts
                  </strong>
                </span>
                <span
                  className={`font-semibold ${
                    criticidadPrevia.nivel === 'Alto'
                      ? 'text-red-700'
                      : criticidadPrevia.nivel === 'Medio'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  Nivel {criticidadPrevia.nivel}
                </span>
              </div>
            )}

            {mensajeError && (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                {mensajeError}
              </p>
            )}

            <button
              type="submit"
              className="mt-5 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              Guardar reporte
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
