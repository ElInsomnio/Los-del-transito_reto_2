import { useMemo, useState } from 'react';
import { MapPin, RefreshCw, Trash2, X } from 'lucide-react';
import type { Criterios, Reporte, Via } from '../types';
import { ETIQUETAS_ACTOR, ETIQUETAS_CATEGORIA_CORTA } from '../types';
import { calcularCriticidad } from '../logic/criticidad';
import {
  calcularUsoLocalStorageKB,
  encontrarCuadraMasCercana,
  resolverRutaFoto,
} from '../logic/captura';
import { SelectorMapaCaptura } from './SelectorMapaCaptura';

interface VistaDatosYReglasProps {
  vias: Via[];
  criterios: Criterios;
  todosReportes: Reporte[];
  reportesLocales: Reporte[];
  cantidadEliminadosPrecargados: number;
  alRecargarJson: () => Promise<void>;
  alLimpiarLocales: () => void;
  alEliminarReporte: (id: string) => void;
  alMoverReporte: (id: string, lat: number, lng: number, cuadra: string) => void;
  alEliminarSinFoto: () => void;
  alRestaurarPrecargados: () => void;
}

export function VistaDatosYReglas({
  vias,
  criterios,
  todosReportes,
  reportesLocales,
  cantidadEliminadosPrecargados,
  alRecargarJson,
  alLimpiarLocales,
  alEliminarReporte,
  alMoverReporte,
  alEliminarSinFoto,
  alRestaurarPrecargados,
}: VistaDatosYReglasProps) {
  const [idSeleccionado, setIdSeleccionado] = useState<string>('MP-001');
  const [busqueda, setBusqueda] = useState<string>('');
  const [soloPorRevisar, setSoloPorRevisar] = useState<boolean>(false);
  const [recargando, setRecargando] = useState(false);
  const [confirmandoLimpieza, setConfirmandoLimpieza] = useState(false);
  const [idConfirmandoEliminacion, setIdConfirmandoEliminacion] = useState<string | null>(null);
  const [confirmandoSinFoto, setConfirmandoSinFoto] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState<{
    src: string;
    titulo: string;
  } | null>(null);
  const [reporteMoviendo, setReporteMoviendo] = useState<{
    reporte: Reporte;
    lat: number;
    lng: number;
    cuadra: string;
  } | null>(null);

  const reporteAuditado = useMemo(() => {
    return (
      todosReportes.find((r) => r.id === idSeleccionado) ??
      todosReportes[0] ??
      null
    );
  }, [todosReportes, idSeleccionado]);

  const verificacionManual = useMemo(() => {
    if (!reporteAuditado) return null;
    return calcularCriticidad(reporteAuditado, vias, criterios);
  }, [reporteAuditado, vias, criterios]);

  const usoStorageKB = useMemo(
    () => calcularUsoLocalStorageKB(),
    [reportesLocales]
  );

  const totalPorRevisar = useMemo(
    () => todosReportes.filter((r) => (r.revisar ?? '').trim().length > 0).length,
    [todosReportes]
  );

  const totalSinFoto = useMemo(
    () => todosReportes.filter((r) => !r.foto || r.foto.trim().length === 0).length,
    [todosReportes]
  );

  const reportesFiltradosTabla = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return todosReportes.filter((r) => {
      if (soloPorRevisar && (r.revisar ?? '').trim().length === 0) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.cuadra.toLowerCase().includes(q) ||
        r.categoria.toLowerCase().includes(q) ||
        r.actor.toLowerCase().includes(q) ||
        (r.observaciones ?? '').toLowerCase().includes(q) ||
        (r.revisar ?? '').toLowerCase().includes(q)
      );
    });
  }, [todosReportes, busqueda, soloPorRevisar]);

  const manejarRecarga = async () => {
    setRecargando(true);
    await alRecargarJson();
    setRecargando(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Reglas de criticidad y datos de campo
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Parámetros cargados desde <code className="font-mono">criterios.json</code>,{' '}
            <code className="font-mono">vias.json</code> y{' '}
            <code className="font-mono">reportes.json</code> más registros locales en{' '}
            <code className="font-mono">localStorage</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={manejarRecarga}
          disabled={recargando}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`h-4 w-4 ${recargando ? 'animate-spin' : ''}`} />
          {recargando ? 'Recargando JSON...' : 'Recargar archivos JSON'}
        </button>
      </div>

      {/* Pesos de criterios.json + Verificación manual */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">
            Pesos vigentes en <code className="font-mono text-sm">criterios.json</code>
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Si modificas un peso en <code className="font-mono">public/datos/criterios.json</code>{' '}
            y presionas «Recargar archivos JSON», todo el tablero y el resumen se recalculan.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="font-semibold text-slate-800">Por categoría</p>
              <dl className="mt-2 space-y-1.5">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Doble fila</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {criterios.categoria.doble_fila} pts
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Rampa / cebra / paradero</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {criterios.categoria.bloqueo_rampa_cebra_paradero} pts
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Invasión de andén</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {criterios.categoria.invasion_anden} pts
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="font-semibold text-slate-800">Por tipo de vía y franja</p>
              <dl className="mt-2 space-y-1.5">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Vía arterial</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {criterios.via.arterial} pts
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Vía secundaria</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {criterios.via.secundaria} pts
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Hora pico / valle</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {criterios.franja.pico} / {criterios.franja.valle} pts
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Rangos de nivel y horas pico</span>
                <span className="font-mono text-slate-700">
                  Bajo: {criterios.niveles.Bajo.join('–')} · Medio:{' '}
                  {criterios.niveles.Medio.join('–')} · Alto:{' '}
                  {criterios.niveles.Alto.join('–')}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-slate-600">
                Horas pico: {criterios.horas_pico.join(' · ')}
              </p>
            </div>
          </div>
        </section>

        {/* Verificador de cuenta a mano (RF-02) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">
            Verificación manual de criticidad (RF-02)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Selecciona cualquier registro para auditar el cálculo paso a paso: categoría + vía +
            franja horaria.
          </p>

          <label className="mt-3 block">
            <span className="text-xs font-medium text-slate-700">Registro a inspeccionar</span>
            <select
              value={reporteAuditado?.id ?? ''}
              onChange={(e) => setIdSeleccionado(e.target.value)}
              disabled={todosReportes.length === 0}
              className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
            >
              {todosReportes.length === 0 ? (
                <option value="">Sin reportes cargados</option>
              ) : (
                todosReportes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {r.cuadra} · {r.fecha_hora} · {r.criticidad.nivel} ({r.criticidad.puntaje})
                  </option>
                ))
              )}
            </select>
          </label>

          {reporteAuditado && verificacionManual?.desglose ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-mono font-semibold text-slate-900">
                  {reporteAuditado.id} ({reporteAuditado.origen})
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-600">
                    {reporteAuditado.fecha_hora.replace('T', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setReporteMoviendo({
                        reporte: reporteAuditado,
                        lat: reporteAuditado.lat,
                        lng: reporteAuditado.lng,
                        cuadra: reporteAuditado.cuadra,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100"
                  >
                    <MapPin className="h-3 w-3" />
                    Mover
                  </button>
                </div>
              </div>

              <ol className="mt-3 space-y-1.5 text-slate-700">
                <li className="flex justify-between">
                  <span>1. Categoría ({ETIQUETAS_CATEGORIA_CORTA[reporteAuditado.categoria]})</span>
                  <strong className="font-mono text-slate-900">
                    +{verificacionManual.desglose.pesoCategoria}
                  </strong>
                </li>
                <li className="flex justify-between">
                  <span>
                    2. Vía en <code className="font-mono">vias.json</code> ({reporteAuditado.cuadra}{' '}
                    → {verificacionManual.desglose.tipoVia})
                  </span>
                  <strong className="font-mono text-slate-900">
                    +{verificacionManual.desglose.pesoVia}
                  </strong>
                </li>
                <li className="flex justify-between">
                  <span>3. Franja deducida ({verificacionManual.desglose.franja})</span>
                  <strong className="font-mono text-slate-900">
                    +{verificacionManual.desglose.pesoFranja}
                  </strong>
                </li>
              </ol>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-semibold">
                <span className="text-slate-900">Resultado total</span>
                <span className="font-mono text-blue-800">
                  {verificacionManual.puntaje} puntos → Nivel {verificacionManual.nivel}
                </span>
              </div>

              {(reporteAuditado.observaciones || reporteAuditado.revisar) && (
                <div className="mt-3 space-y-1 border-t border-slate-200 pt-2.5 text-xs">
                  {reporteAuditado.observaciones && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-800">Observación:</span>{' '}
                      {reporteAuditado.observaciones}
                    </p>
                  )}
                  {reporteAuditado.revisar && (
                    <p className="text-amber-800">
                      <span className="font-semibold">Por revisar:</span>{' '}
                      {reporteAuditado.revisar}
                    </p>
                  )}
                </div>
              )}

              {reporteAuditado.foto && (
                <div className="mt-3 border-t border-slate-200 pt-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setFotoAmpliada({
                        src: resolverRutaFoto(reporteAuditado.foto!),
                        titulo: `${reporteAuditado.id} · ${reporteAuditado.cuadra}`,
                      })
                    }
                    className="block w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-left hover:border-blue-400"
                  >
                    <img
                      src={resolverRutaFoto(reporteAuditado.foto)}
                      alt={`Evidencia ${reporteAuditado.id}`}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="max-h-40 w-full object-contain"
                    />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
              Registra o importa al menos un reporte para auditar su desglose de criticidad aquí.
            </div>
          )}

          {/* Estado de almacenamiento local */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
            <div>
              <p className="font-medium text-slate-800">
                Almacenamiento del navegador (<code className="font-mono">localStorage</code>)
              </p>
              <p className="font-mono text-slate-500">
                {reportesLocales.length} reportes locales/importados · {usoStorageKB} KB / 5,120 KB
              </p>
            </div>

            {reportesLocales.length > 0 && !confirmandoLimpieza && (
              <button
                type="button"
                onClick={() => setConfirmandoLimpieza(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Borrar locales
              </button>
            )}

            {confirmandoLimpieza && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    alLimpiarLocales();
                    setConfirmandoLimpieza(false);
                  }}
                  className="min-h-[36px] rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                >
                  Confirmar borrado
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmandoLimpieza(false)}
                  className="min-h-[36px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Tabla auditable de todos los registros */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">
            Registro completo ({reportesFiltradosTabla.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2.5">
            {totalSinFoto > 0 && !confirmandoSinFoto && (
              <button
                type="button"
                onClick={() => setConfirmandoSinFoto(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar sin foto ({totalSinFoto})
              </button>
            )}

            {confirmandoSinFoto && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    alEliminarSinFoto();
                    setConfirmandoSinFoto(false);
                  }}
                  className="min-h-[40px] rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
                >
                  Confirmar ({totalSinFoto})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmandoSinFoto(false)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            )}

            {cantidadEliminadosPrecargados > 0 && (
              <button
                type="button"
                onClick={alRestaurarPrecargados}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Restaurar eliminados ({cantidadEliminadosPrecargados})
              </button>
            )}

            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={soloPorRevisar}
                onChange={(e) => setSoloPorRevisar(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Solo por revisar ({totalPorRevisar})</span>
            </label>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por ID, cuadra, observación..."
              className="min-h-[40px] w-full min-w-[230px] max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Foto</th>
                <th className="px-4 py-3">Origen</th>
                <th className="px-4 py-3">Fecha y hora</th>
                <th className="px-4 py-3">Cuadra</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Observaciones y revisión</th>
                <th className="px-4 py-3 text-right">Puntaje</th>
                <th className="px-4 py-3">Nivel</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reportesFiltradosTabla.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-6 text-center text-slate-500">
                    No hay reportes que coincidan con el criterio de búsqueda.
                  </td>
                </tr>
              ) : (
                reportesFiltradosTabla.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {r.id}
                    </td>
                    <td className="px-4 py-2">
                      {r.foto ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFotoAmpliada({
                              src: resolverRutaFoto(r.foto!),
                              titulo: `${r.id} · ${r.cuadra}`,
                            })
                          }
                          className="block h-11 w-14 overflow-hidden rounded border border-slate-200 bg-slate-100 hover:border-blue-500"
                          title="Ampliar fotografía"
                        >
                          <img
                            src={resolverRutaFoto(r.foto)}
                            alt={`Evidencia ${r.id}`}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ) : (
                        <span className="text-slate-400">Sin foto</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{r.origen}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                      {r.fecha_hora.replace('T', ' ')}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-800 whitespace-nowrap">
                      {r.cuadra}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">
                      {ETIQUETAS_CATEGORIA_CORTA[r.categoria]}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{ETIQUETAS_ACTOR[r.actor]}</td>
                    <td className="max-w-xs px-4 py-2.5 text-slate-700">
                      {r.observaciones ? (
                        <p>{r.observaciones}</p>
                      ) : (
                        <span className="text-slate-400">Sin observación</span>
                      )}
                      {r.revisar && r.revisar.trim().length > 0 && (
                        <p className="mt-1 font-medium text-amber-800">
                          Revisar: {r.revisar}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {r.criticidad.puntaje}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-semibold whitespace-nowrap ${
                        r.criticidad.nivel === 'Alto'
                          ? 'text-red-700'
                          : r.criticidad.nivel === 'Medio'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {r.criticidad.nivel}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {idConfirmandoEliminacion === r.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              alEliminarReporte(r.id);
                              setIdConfirmandoEliminacion(null);
                            }}
                            className="min-h-[32px] rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdConfirmandoEliminacion(null)}
                            className="min-h-[32px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setReporteMoviendo({
                                reporte: r,
                                lat: r.lat,
                                lng: r.lng,
                                cuadra: r.cuadra,
                              })
                            }
                            aria-label={`Mover reporte ${r.id}`}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            <span>Mover</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdConfirmandoEliminacion(r.id)}
                            aria-label={`Eliminar reporte ${r.id}`}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {reporteMoviendo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Mover ubicación de ${reporteMoviendo.reporte.id}`}
          onClick={() => setReporteMoviendo(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Mover reporte <span className="font-mono">{reporteMoviendo.reporte.id}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Toca o arrastra el punto en el mapa, o selecciona una cuadra del listado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReporteMoviendo(null)}
                aria-label="Cerrar selector de ubicación"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <SelectorMapaCaptura
                lat={reporteMoviendo.lat}
                lng={reporteMoviendo.lng}
                vias={vias}
                cuadraActiva={reporteMoviendo.cuadra}
                alCambiarUbicacion={(nuevaLat, nuevaLng) => {
                  const cercana = encontrarCuadraMasCercana(nuevaLat, nuevaLng, vias);
                  setReporteMoviendo((prev) =>
                    prev
                      ? {
                          ...prev,
                          lat: nuevaLat,
                          lng: nuevaLng,
                          cuadra: cercana ? cercana.via.id : prev.cuadra,
                        }
                      : null
                  );
                }}
              />

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Cuadra asignada</span>
                <select
                  value={reporteMoviendo.cuadra}
                  onChange={(e) => {
                    const via = vias.find((v) => v.id === e.target.value);
                    if (!via) return;
                    setReporteMoviendo((prev) =>
                      prev
                        ? {
                            ...prev,
                            cuadra: via.id,
                            lat: via.lat,
                            lng: via.lng,
                          }
                        : null
                    );
                  }}
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {vias.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} · {v.nombre}
                    </option>
                  ))}
                </select>
              </label>

              {(() => {
                const nuevaCrit = calcularCriticidad(
                  {
                    cuadra: reporteMoviendo.cuadra,
                    categoria: reporteMoviendo.reporte.categoria,
                    fecha_hora: reporteMoviendo.reporte.fecha_hora,
                  },
                  vias,
                  criterios
                );
                return (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    Criticidad en esta vía:{' '}
                    <strong className="font-mono text-slate-900">
                      {nuevaCrit.puntaje} pts · {nuevaCrit.nivel}
                    </strong>
                  </p>
                );
              })()}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReporteMoviendo(null)}
                className="min-h-[40px] rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  alMoverReporte(
                    reporteMoviendo.reporte.id,
                    reporteMoviendo.lat,
                    reporteMoviendo.lng,
                    reporteMoviendo.cuadra
                  );
                  setReporteMoviendo(null);
                }}
                className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Guardar posición
              </button>
            </div>
          </div>
        </div>
      )}

      {fotoAmpliada && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={fotoAmpliada.titulo}
          onClick={() => setFotoAmpliada(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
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
    </div>
  );
}
