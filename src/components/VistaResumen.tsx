import { useMemo } from 'react';
import { Printer } from 'lucide-react';
import type { Criterios, Reporte, Via } from '../types';
import { ETIQUETAS_ACTOR, ETIQUETAS_CATEGORIA_CORTA } from '../types';
import { CATALOGO_REGLAS_OPERATIVAS, generarResumenOperativo } from '../logic/resumen';

interface VistaResumenProps {
  reportes: Reporte[];
  vias: Via[];
  criterios: Criterios;
  alFiltrarPorCuadra: (cuadraId: string) => void;
}

export function VistaResumen({
  reportes,
  vias,
  criterios,
  alFiltrarPorCuadra,
}: VistaResumenProps) {
  const { topCuadras, todasCuadras } = useMemo(
    () => generarResumenOperativo(reportes, vias, criterios, 5),
    [reportes, vias, criterios]
  );

  const fechaEmision = new Date().toLocaleString('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Resumen operativo de priorización
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cinco cuadras con mayor puntaje acumulado y acción recomendada según reglas explícitas
            ({reportes.length} reportes evaluados · {fechaEmision}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
        >
          <Printer className="h-4 w-4" />
          Imprimir resumen
        </button>
      </div>

      {/* Top 5 Cuadras Críticas */}
      {topCuadras.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No hay reportes disponibles para generar el resumen operativo.
        </div>
      ) : (
        <section aria-labelledby="titulo-top-5" className="space-y-3">
          <h2 id="titulo-top-5" className="text-lg font-semibold text-slate-900">
            Top 5 cuadras prioritarias para intervención
          </h2>

          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {topCuadras.map((item, idx) => (
              <article
                key={item.cuadraId}
                className="print-break-inside-avoid flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">
                      #{idx + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-medium text-slate-800">{item.cuadraId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.sector}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Vía {item.tipoVia === 'arterial' ? 'arterial' : 'secundaria'}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900">{item.nombre}</h3>

                  <p className="text-sm font-medium text-blue-800">
                    Recomendación: {item.recomendacion}
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong className="font-medium text-slate-800">Regla aplicada:</strong>{' '}
                    {item.reglaAplicada}
                  </p>

                  <p className="text-xs text-slate-500">
                    Categoría predominante:{' '}
                    <span className="text-slate-700">
                      {ETIQUETAS_CATEGORIA_CORTA[item.categoriaPredominante]}
                    </span>{' '}
                    · Actor principal:{' '}
                    <span className="text-slate-700">
                      {ETIQUETAS_ACTOR[item.actorPredominante]}
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-500">Puntaje acumulado</p>
                    <p className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                      {item.puntajeAcumulado} pts
                    </p>
                    <p className="font-mono text-xs tabular-nums text-slate-600">
                      {item.totalReportes} reportes · {item.conteoNiveles.Alto} Alto (
                      {item.altosEnPico} en pico)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => alFiltrarPorCuadra(item.cuadraId)}
                    className="no-print min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    Ver en mapa
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Tabla comparativa de todas las cuadras */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Consolidado completo por cuadra
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Cuadra</th>
                <th className="px-4 py-3">Sector y vía</th>
                <th className="px-4 py-3 text-right">Reportes</th>
                <th className="px-4 py-3 text-right">Alto (pico)</th>
                <th className="px-4 py-3 text-right">Puntaje</th>
                <th className="px-4 py-3">Recomendación operativa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {todasCuadras.map((c) => (
                <tr key={c.cuadraId} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {c.cuadraId}
                    </div>
                    <div className="text-xs text-slate-600">{c.nombre}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {c.sector} · {c.tipoVia === 'arterial' ? 'Arterial' : 'Secundaria'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                    {c.totalReportes}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700">
                    {c.conteoNiveles.Alto} ({c.altosEnPico})
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {c.puntajeAcumulado}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-800">
                    <div className="font-medium text-slate-900">{c.recomendacion}</div>
                    <div className="text-slate-500">{c.reglaAplicada}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Catálogo de reglas escritas (transparencia operativa) */}
      <section className="print-break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Reglas de decisión del resumen operativo
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Evaluadas en orden de prioridad para cada cuadra con reportes activos:
        </p>
        <div className="mt-3 divide-y divide-slate-100">
          {CATALOGO_REGLAS_OPERATIVAS.map((regla) => (
            <div
              key={regla.id}
              className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row sm:items-center"
            >
              <div>
                <span className="font-mono font-semibold text-slate-900">{regla.id}</span>
                <span className="mx-2 text-slate-400">·</span>
                <span className="text-slate-700">{regla.condicion}</span>
              </div>
              <span className="font-medium text-blue-800">{regla.recomendacion}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
