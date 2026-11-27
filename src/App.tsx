import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Database, Map as MapIcon, PlusCircle } from 'lucide-react';
import type { Criterios, FiltrosActivos, Reporte, Via } from './types';
import { calcularCriticidad, recalcularReportes } from './logic/criticidad';
import { FILTROS_INICIALES, filtrarReportes } from './logic/filtros';
import {
  cargarIdsEliminados,
  cargarReportesLocales,
  descargarReportesJson,
  fusionarSinDuplicados,
  guardarIdsEliminados,
  guardarListaReportesLocales,
  importarReportesDesdeJson,
} from './logic/captura';
import { VistaCaptura } from './components/VistaCaptura';
import { VistaTablero } from './components/VistaTablero';
import { VistaResumen } from './components/VistaResumen';
import { VistaDatosYReglas } from './components/VistaDatosYReglas';

type VistaActiva = 'tablero' | 'captura' | 'resumen' | 'datos';

export default function App() {
  const [vista, setVista] = useState<VistaActiva>('tablero');
  const [vias, setVias] = useState<Via[]>([]);
  const [criterios, setCriterios] = useState<Criterios | null>(null);
  const [reportesPrecargados, setReportesPrecargados] = useState<Reporte[]>([]);
  const [reportesLocales, setReportesLocales] = useState<Reporte[]>(() =>
    cargarReportesLocales()
  );
  const [idsEliminados, setIdsEliminados] = useState<string[]>(() =>
    cargarIdsEliminados()
  );
  const [filtros, setFiltros] = useState<FiltrosActivos>(FILTROS_INICIALES);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const cargarArchivosDatos = useCallback(async () => {
    setErrorCarga(null);
    try {
      const base = import.meta.env.BASE_URL;
      const cacheBust = `?t=${Date.now()}`;
      const [resVias, resCriterios, resReportes] = await Promise.all([
        fetch(`${base}datos/vias.json${cacheBust}`, { cache: 'no-store' }),
        fetch(`${base}datos/criterios.json${cacheBust}`, { cache: 'no-store' }),
        fetch(`${base}datos/reportes.json${cacheBust}`, { cache: 'no-store' }),
      ]);

      if (!resVias.ok || !resCriterios.ok || !resReportes.ok) {
        throw new Error('No fue posible leer los archivos JSON en /datos/.');
      }

      const [datosVias, datosCriterios, datosReportes] = (await Promise.all([
        resVias.json(),
        resCriterios.json(),
        resReportes.json(),
      ])) as [Via[], Criterios, Reporte[]];

      setVias(datosVias);
      setCriterios(datosCriterios);
      setReportesPrecargados(datosReportes);
    } catch (err) {
      setErrorCarga(
        err instanceof Error
          ? err.message
          : 'Error inesperado cargando datos de configuración.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarArchivosDatos();
  }, [cargarArchivosDatos]);

  // Fusionar precargados + locales sin duplicados ni eliminados y recalcular según criterios.json vigente
  const todosReportes = useMemo(() => {
    if (!criterios || vias.length === 0) return [];
    const combinados = fusionarSinDuplicados(
      reportesPrecargados,
      reportesLocales,
      idsEliminados
    );
    return recalcularReportes(combinados, vias, criterios);
  }, [reportesPrecargados, reportesLocales, idsEliminados, vias, criterios]);

  const reportesFiltrados = useMemo(() => {
    if (!criterios) return [];
    return filtrarReportes(todosReportes, filtros, vias, criterios);
  }, [todosReportes, filtros, vias, criterios]);

  const manejarGuardarReporte = useCallback(
    (nuevo: Reporte): { ok: boolean; error?: string } => {
      const siguienteLista = [...reportesLocales, nuevo];
      const resultado = guardarListaReportesLocales(siguienteLista);
      if (resultado.ok) {
        setReportesLocales(siguienteLista);
      }
      return resultado;
    },
    [reportesLocales]
  );

  const manejarImportarJson = useCallback(
    (contenido: string): { ok: boolean; mensaje: string } => {
      if (!criterios) {
        return { ok: false, mensaje: 'Aún no se cargan los criterios.' };
      }
      try {
        const res = importarReportesDesdeJson(
          contenido,
          todosReportes,
          reportesLocales,
          vias,
          criterios
        );
        const guardado = guardarListaReportesLocales(res.nuevosLocales);
        if (!guardado.ok) {
          return {
            ok: false,
            mensaje: guardado.error ?? 'Error de almacenamiento.',
          };
        }
        setReportesLocales(res.nuevosLocales);
        return {
          ok: true,
          mensaje: `${res.agregados} agregados, ${res.duplicados} duplicados omitidos`,
        };
      } catch {
        return { ok: false, mensaje: 'JSON inválido.' };
      }
    },
    [criterios, todosReportes, reportesLocales, vias]
  );

  const manejarExportarJson = useCallback(
    (soloLocales: boolean) => {
      const lista = soloLocales ? reportesLocales : todosReportes;
      const fecha = new Date().toISOString().slice(0, 10);
      const nombre = soloLocales
        ? `reportes-locales-santa-marta-${fecha}.json`
        : `reportes-consolidados-santa-marta-${fecha}.json`;
      descargarReportesJson(lista, nombre);
    },
    [reportesLocales, todosReportes]
  );

  const manejarLimpiarLocales = useCallback(() => {
    guardarListaReportesLocales([]);
    setReportesLocales([]);
  }, []);

  const manejarEliminarReporte = useCallback(
    (id: string) => {
      const localesRestantes = reportesLocales.filter((r) => r.id !== id);
      if (localesRestantes.length !== reportesLocales.length) {
        guardarListaReportesLocales(localesRestantes);
        setReportesLocales(localesRestantes);
      }

      const estaEnPrecargados = reportesPrecargados.some((r) => r.id === id);
      if (estaEnPrecargados && !idsEliminados.includes(id)) {
        const siguientesEliminados = [...idsEliminados, id];
        guardarIdsEliminados(siguientesEliminados);
        setIdsEliminados(siguientesEliminados);
      }
    },
    [reportesLocales, reportesPrecargados, idsEliminados]
  );

  const manejarEliminarSinFoto = useCallback(() => {
    const idsSinFoto = new Set(
      todosReportes
        .filter((r) => !r.foto || r.foto.trim().length === 0)
        .map((r) => r.id)
    );
    if (idsSinFoto.size === 0) return;

    const localesRestantes = reportesLocales.filter((r) => !idsSinFoto.has(r.id));
    if (localesRestantes.length !== reportesLocales.length) {
      guardarListaReportesLocales(localesRestantes);
      setReportesLocales(localesRestantes);
    }

    const nuevosEliminados = new Set(idsEliminados);
    for (const r of reportesPrecargados) {
      if (idsSinFoto.has(r.id)) {
        nuevosEliminados.add(r.id);
      }
    }
    const listaEliminados = Array.from(nuevosEliminados);
    guardarIdsEliminados(listaEliminados);
    setIdsEliminados(listaEliminados);
  }, [todosReportes, reportesLocales, reportesPrecargados, idsEliminados]);

  const manejarRestaurarEliminados = useCallback(() => {
    guardarIdsEliminados([]);
    setIdsEliminados([]);
  }, []);

  const manejarMoverReporte = useCallback(
    (id: string, nuevaLat: number, nuevaLng: number, nuevaCuadra: string) => {
      if (!criterios) return;
      const existente = todosReportes.find((r) => r.id === id);
      if (!existente) return;

      const criticidadActualizada = calcularCriticidad(
        {
          cuadra: nuevaCuadra,
          categoria: existente.categoria,
          fecha_hora: existente.fecha_hora,
        },
        vias,
        criterios
      );

      const actualizado: Reporte = {
        ...existente,
        lat: Number(nuevaLat.toFixed(6)),
        lng: Number(nuevaLng.toFixed(6)),
        cuadra: nuevaCuadra,
        criticidad: criticidadActualizada,
      };

      const yaEnLocales = reportesLocales.some((r) => r.id === id);
      const siguienteLista = yaEnLocales
        ? reportesLocales.map((r) => (r.id === id ? actualizado : r))
        : [...reportesLocales, actualizado];

      const guardado = guardarListaReportesLocales(siguienteLista);
      if (guardado.ok) {
        setReportesLocales(siguienteLista);
      }
    },
    [criterios, todosReportes, vias, reportesLocales]
  );

  const irAMapaConCuadra = useCallback((cuadraId: string) => {
    setFiltros({ ...FILTROS_INICIALES, cuadra: cuadraId });
    setVista('tablero');
  }, []);

  if (cargando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (errorCarga || !criterios) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center">
          <h1 className="text-lg font-semibold text-slate-900">
            Error cargando configuración inicial
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {errorCarga ?? 'No se pudieron cargar los criterios de evaluación.'}
          </p>
          <button
            type="button"
            onClick={() => void cargarArchivosDatos()}
            className="mt-4 min-h-[44px] rounded-xl bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            Reintentar carga
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-10">
      {/* Barra superior: Contrato de 3 zonas */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setVista('tablero')}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-lg"
          >
            Control Vial Santa Marta
          </button>

          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-6 md:flex"
          >
            {(
              [
                ['tablero', 'Tablero'],
                ['captura', 'Captura rápida'],
                ['resumen', 'Resumen operativo'],
                ['datos', 'Reglas y datos'],
              ] as const
            ).map(([clave, etiqueta]) => {
              const activa = vista === clave;
              return (
                <button
                  key={clave}
                  type="button"
                  onClick={() => setVista(clave)}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activa
                      ? 'text-blue-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {etiqueta}
                  {activa && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setVista('captura')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Nuevo reporte</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {vista === 'tablero' && (
          <VistaTablero
            vias={vias}
            criterios={criterios}
            todosReportes={todosReportes}
            reportesFiltrados={reportesFiltrados}
            reportesLocales={reportesLocales}
            filtros={filtros}
            alCambiarFiltros={setFiltros}
            alImportarJson={manejarImportarJson}
            alExportarJson={manejarExportarJson}
            alEliminarReporte={manejarEliminarReporte}
            alMoverReporte={manejarMoverReporte}
            alIrACaptura={() => setVista('captura')}
          />
        )}

        {vista === 'captura' && (
          <VistaCaptura
            vias={vias}
            criterios={criterios}
            reportesExistentes={todosReportes}
            alGuardarReporte={manejarGuardarReporte}
            alIrATablero={() => setVista('tablero')}
          />
        )}

        {vista === 'resumen' && (
          <VistaResumen
            reportes={reportesFiltrados}
            vias={vias}
            criterios={criterios}
            alFiltrarPorCuadra={irAMapaConCuadra}
          />
        )}

        {vista === 'datos' && (
          <VistaDatosYReglas
            vias={vias}
            criterios={criterios}
            todosReportes={todosReportes}
            reportesLocales={reportesLocales}
            cantidadEliminadosPrecargados={idsEliminados.length}
            alRecargarJson={cargarArchivosDatos}
            alLimpiarLocales={manejarLimpiarLocales}
            alEliminarReporte={manejarEliminarReporte}
            alMoverReporte={manejarMoverReporte}
            alEliminarSinFoto={manejarEliminarSinFoto}
            alRestaurarPrecargados={manejarRestaurarEliminados}
          />
        )}
      </main>

      {/* Navegación inferior ergonómica solo en móvil (<15% alto de pantalla) */}
      <nav
        aria-label="Navegación móvil"
        className="no-print fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        {(
          [
            ['tablero', 'Tablero', MapIcon],
            ['captura', 'Reportar', PlusCircle],
            ['resumen', 'Resumen', ClipboardList],
            ['datos', 'Datos', Database],
          ] as const
        ).map(([clave, etiqueta, Icono]) => {
          const activa = vista === clave;
          return (
            <button
              key={clave}
              type="button"
              onClick={() => setVista(clave)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                activa ? 'text-blue-700' : 'text-slate-600'
              }`}
            >
              <Icono className="h-4 w-4" />
              <span>{etiqueta}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
