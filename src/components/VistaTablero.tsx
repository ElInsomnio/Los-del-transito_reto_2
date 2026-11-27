import { useMemo, useRef, useState } from 'react';
import { Download, FilterX, Upload } from 'lucide-react';
import type {
  ActorObstruccion,
  CategoriaObstruccion,
  Criterios,
  FiltrosActivos,
  NivelCriticidad,
  Reporte,
  Via,
} from '../types';
import { ETIQUETAS_ACTOR, ETIQUETAS_CATEGORIA_CORTA } from '../types';
import { calcularEstadisticas, FILTROS_INICIALES } from '../logic/filtros';
import { MapaSantaMarta, type ModoCapaMapa } from './MapaSantaMarta';

interface VistaTableroProps {
  vias: Via[];
  criterios: Criterios;
  todosReportes: Reporte[];
  reportesFiltrados: Reporte[];
  reportesLocales: Reporte[];
  filtros: FiltrosActivos;
  alCambiarFiltros: (nuevos: FiltrosActivos) => void;
  alImportarJson: (contenido: string) => {
    ok: boolean;
    mensaje: string;
  };
  alExportarJson: (soloLocales: boolean) => void;
  alEliminarReporte: (id: string) => void;
  alMoverReporte: (id: string, lat: number, lng: number, cuadra: string) => void;
  alIrACaptura: () => void;
}

export function VistaTablero({
  vias,
  criterios,
  todosReportes,
  reportesFiltrados,
  reportesLocales,
  filtros,
  alCambiarFiltros,
  alImportarJson,
  alExportarJson,
  alEliminarReporte,
  alMoverReporte,
  alIrACaptura,
}: VistaTableroProps) {
  const [capaActiva, setCapaActiva] = useState<ModoCapaMapa>('ambos');
  const [mensajeImport, setMensajeImport] = useState<{
    ok: boolean;
    texto: string;
  } | null>(null);
  const inputImportRef = useRef<HTMLInputElement | null>(null);

  const sectores = useMemo(
    () => Array.from(new Set(vias.map((v) => v.sector))),
    [vias]
  );

  const cuadrasDisponibles = useMemo(() => {
    if (filtros.sector === 'todos') return vias;
    return vias.filter((v) => v.sector === filtros.sector);
  }, [vias, filtros.sector]);

  const stats = useMemo(
    () => calcularEstadisticas(reportesFiltrados),
    [reportesFiltrados]
  );

  const totalPorRevisar = useMemo(
    () => todosReportes.filter((r) => (r.revisar ?? '').trim().length > 0).length,
    [todosReportes]
  );

  const hayFiltrosActivos =
    filtros.sector !== 'todos' ||
    filtros.cuadra !== 'todas' ||
    filtros.franja !== 'todas' ||
    filtros.horaInicio !== '' ||
    filtros.horaFin !== '' ||
    filtros.categoria !== 'todas' ||
    filtros.actor !== 'todos' ||
    filtros.nivel !== 'todos' ||
    filtros.origen !== 'todos' ||
    filtros.soloPorRevisar;

  const manejarImportacionArchivos = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const archivos = e.target.files;
    if (!archivos || archivos.length === 0) return;

    let totalAgregados = 0;
    let totalDuplicados = 0;
    let errores = 0;

    for (const archivo of Array.from(archivos)) {
      try {
        const texto = await archivo.text();
        const res = alImportarJson(texto);
        if (res.ok) {
          const matchAgr = res.mensaje.match(/(\d+)\s+agregado/);
          const matchDup = res.mensaje.match(/(\d+)\s+duplicado/);
          totalAgregados += matchAgr ? Number(matchAgr[1]) : 0;
          totalDuplicados += matchDup ? Number(matchDup[1]) : 0;
        } else {
          errores += 1;
        }
      } catch {
        errores += 1;
      }
    }

    if (errores > 0 && totalAgregados === 0 && totalDuplicados === 0) {
      setMensajeImport({
        ok: false,
        texto: 'El archivo seleccionado no tiene un formato JSON válido de reportes.',
      });
    } else {
      setMensajeImport({
        ok: true,
        texto: `Importación completada: ${totalAgregados} reportes nuevos agregados, ${totalDuplicados} duplicados omitidos por ID.`,
      });
    }

    if (inputImportRef.current) {
      inputImportRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Encabezado y acciones de datos (RF-06) */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Tablero de mapa de calor y reincidencia
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Corredor Carrera 22 (Cootransmag – Unimag) y Calle 29H3 (Portal Universitario) · Horas pico:{' '}
            <span className="font-mono text-xs text-slate-800">
              {criterios.horas_pico.join(' / ')}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" />
            <span>Importar JSON</span>
            <input
              ref={inputImportRef}
              type="file"
              accept=".json,application/json"
              multiple
              onChange={manejarImportacionArchivos}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={() => alExportarJson(true)}
            disabled={reportesLocales.length === 0}
            title="Descargar únicamente los reportes registrados o importados en este navegador"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar locales ({reportesLocales.length})</span>
          </button>

          <button
            type="button"
            onClick={() => alExportarJson(false)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar todos ({todosReportes.length})</span>
          </button>
        </div>
      </div>

      {mensajeImport && (
        <div
          role="status"
          className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-2.5 text-sm ${
            mensajeImport.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{mensajeImport.texto}</span>
          <button
            type="button"
            onClick={() => setMensajeImport(null)}
            className="text-xs font-medium underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Métricas de conteo inmediato (RF-04 / CU-02) */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3">
          <p className="text-xs text-slate-500">Reportes filtrados</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {stats.total} <span className="text-xs font-normal text-slate-500">/ {todosReportes.length}</span>
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-slate-500">Puntaje acumulado</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {stats.puntajeTotal} <span className="text-xs font-normal text-slate-500">pts</span>
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-red-700">Criticidad Alto</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-red-700">
            {stats.porNivel.Alto}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-amber-700">Criticidad Medio</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-700">
            {stats.porNivel.Medio}
          </p>
        </div>
        <div className="col-span-2 px-4 py-3 sm:col-span-1">
          <p className="text-xs text-emerald-700">Criticidad Bajo</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700">
            {stats.porNivel.Bajo}
          </p>
        </div>
      </div>

      {/* Área principal: Filtros a la izquierda + Mapa dominante a la derecha */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="space-y-5 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Filtros activos</h2>
              {hayFiltrosActivos && (
                <button
                  type="button"
                  onClick={() => alCambiarFiltros(FILTROS_INICIALES)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  <FilterX className="h-3.5 w-3.5" />
                  Limpiar filtros
                </button>
              )}
            </div>

            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Sector</span>
                  <select
                    value={filtros.sector}
                    onChange={(e) =>
                      alCambiarFiltros({
                        ...filtros,
                        sector: e.target.value,
                        cuadra: 'todas',
                      })
                    }
                    className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="todos">Todos los sectores</option>
                    {sectores.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Cuadra</span>
                  <select
                    value={filtros.cuadra}
                    onChange={(e) =>
                      alCambiarFiltros({ ...filtros, cuadra: e.target.value })
                    }
                    className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="todas">Todas las cuadras ({cuadrasDisponibles.length})</option>
                    {cuadrasDisponibles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} · {v.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <span className="text-xs font-medium text-slate-600">Franja horaria</span>
                <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['todas', 'Todas'],
                      ['pico', 'Hora pico'],
                      ['valle', 'Hora valle'],
                    ] as const
                  ).map(([valor, etiqueta]) => (
                    <button
                      key={valor}
                      type="button"
                      onClick={() => alCambiarFiltros({ ...filtros, franja: valor })}
                      className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        filtros.franja === valor
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {etiqueta}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">
                    Rango de hora específico
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      alCambiarFiltros({
                        ...filtros,
                        horaInicio: '11:00',
                        horaFin: '14:00',
                      })
                    }
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    11:00 – 14:00
                  </button>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    aria-label="Hora inicio"
                    value={filtros.horaInicio}
                    onChange={(e) =>
                      alCambiarFiltros({ ...filtros, horaInicio: e.target.value })
                    }
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <input
                    type="time"
                    aria-label="Hora fin"
                    value={filtros.horaFin}
                    onChange={(e) =>
                      alCambiarFiltros({ ...filtros, horaFin: e.target.value })
                    }
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Categoría</span>
                <select
                  value={filtros.categoria}
                  onChange={(e) =>
                    alCambiarFiltros({
                      ...filtros,
                      categoria: e.target.value as 'todas' | CategoriaObstruccion,
                    })
                  }
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="todas">Todas las categorías</option>
                  {Object.entries(ETIQUETAS_CATEGORIA_CORTA).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Tipo de actor</span>
                <select
                  value={filtros.actor}
                  onChange={(e) =>
                    alCambiarFiltros({
                      ...filtros,
                      actor: e.target.value as 'todos' | ActorObstruccion,
                    })
                  }
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="todos">Todos los actores</option>
                  {Object.entries(ETIQUETAS_ACTOR).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Nivel</span>
                  <select
                    value={filtros.nivel}
                    onChange={(e) =>
                      alCambiarFiltros({
                        ...filtros,
                        nivel: e.target.value as 'todos' | NivelCriticidad,
                      })
                    }
                    className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="todos">Todos</option>
                    <option value="Alto">Alto</option>
                    <option value="Medio">Medio</option>
                    <option value="Bajo">Bajo</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Origen</span>
                  <select
                    value={filtros.origen}
                    onChange={(e) =>
                      alCambiarFiltros({
                        ...filtros,
                        origen: e.target.value as 'todos' | 'campo' | 'ciudadano',
                      })
                    }
                    className="mt-1 block min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="todos">Todos</option>
                    <option value="campo">Campo (JSON)</option>
                    <option value="ciudadano">Local / Importado</option>
                  </select>
                </label>
              </div>

              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filtros.soloPorRevisar}
                    onChange={(e) =>
                      alCambiarFiltros({
                        ...filtros,
                        soloPorRevisar: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>Solo con nota de revisión</span>
                </span>
                <span className="font-mono font-medium tabular-nums text-amber-800">
                  {totalPorRevisar}
                </span>
              </label>
            </div>

            {/* Porcentaje por categoría (CU-02) */}
            <div className="mt-6 border-t border-slate-200 pt-4">
              <h3 className="text-xs font-semibold text-slate-700">
                Distribución por categoría ({stats.total} reportes)
              </h3>
              <div className="mt-3 space-y-3">
                {stats.porCategoria.map((item) => (
                  <div key={item.categoria}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700">
                        {ETIQUETAS_CATEGORIA_CORTA[item.categoria]}
                      </span>
                      <span className="font-mono font-medium tabular-nums text-slate-900">
                        {item.cantidad} ({item.porcentaje}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-700 transition-all"
                        style={{ width: `${item.porcentaje}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Mapa dominante */}
        <div className="space-y-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['ambos', 'Mapa de calor + puntos'],
                  ['calor', 'Solo mapa de calor'],
                  ['puntos', 'Solo puntos'],
                ] as const
              ).map(([modo, etiqueta]) => (
                <button
                  key={modo}
                  type="button"
                  onClick={() => setCapaActiva(modo)}
                  className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    capaActiva === modo
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {etiqueta}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="font-medium text-red-700">Alto (7–9)</span>
              <span className="font-medium text-amber-700">Medio (5–6)</span>
              <span className="font-medium text-emerald-700">Bajo (0–4)</span>
            </div>
          </div>

          {todosReportes.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <p className="text-slate-600">
                El mapa está limpio. Registra un incidente nuevo o importa un archivo JSON para
                visualizar puntos y mapa de calor.
              </p>
              <button
                type="button"
                onClick={alIrACaptura}
                className="min-h-[38px] rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Registrar primer reporte
              </button>
            </div>
          ) : (
            reportesFiltrados.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
                <p className="text-slate-600">
                  Ningún reporte coincide con los filtros actuales.
                </p>
                <button
                  type="button"
                  onClick={() => alCambiarFiltros(FILTROS_INICIALES)}
                  className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Restablecer filtros
                </button>
              </div>
            )
          )}

          <MapaSantaMarta
            reportes={reportesFiltrados}
            vias={vias}
            capaActiva={capaActiva}
            cuadraSeleccionada={filtros.cuadra !== 'todas' ? filtros.cuadra : undefined}
            alEliminarReporte={alEliminarReporte}
            alMoverReporte={alMoverReporte}
          />
        </div>
      </div>
    </div>
  );
}
