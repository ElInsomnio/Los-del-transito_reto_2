import type {
  ActorObstruccion,
  CategoriaObstruccion,
  Criterios,
  FiltrosActivos,
  NivelCriticidad,
  Reporte,
  Via,
} from '../types';
import { determinarFranja, extraerHoraHHMM } from './criticidad';

export const FILTROS_INICIALES: FiltrosActivos = {
  sector: 'todos',
  cuadra: 'todas',
  franja: 'todas',
  horaInicio: '',
  horaFin: '',
  categoria: 'todas',
  actor: 'todos',
  nivel: 'todos',
  origen: 'todos',
  soloPorRevisar: false,
};

function aMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

/**
 * Función pura de filtrado (RF-04):
 * Para cada reporte en la lista, evalúa todas las condiciones activas;
 * si cumple todas, se incluye en el resultado.
 */
export function filtrarReportes(
  reportes: Reporte[],
  filtros: FiltrosActivos,
  vias: Via[],
  criterios: Criterios
): Reporte[] {
  const mapaVias = new Map(vias.map((v) => [v.id, v]));

  return reportes.filter((reporte) => {
    const via = mapaVias.get(reporte.cuadra);

    if (filtros.sector !== 'todos') {
      if (!via || via.sector !== filtros.sector) return false;
    }

    if (filtros.cuadra !== 'todas') {
      if (reporte.cuadra !== filtros.cuadra) return false;
    }

    if (filtros.franja !== 'todas') {
      const franjaReporte =
        reporte.criticidad.desglose?.franja ??
        determinarFranja(reporte.fecha_hora, criterios.horas_pico);
      if (franjaReporte !== filtros.franja) return false;
    }

    if (filtros.horaInicio || filtros.horaFin) {
      const horaMin = aMinutos(extraerHoraHHMM(reporte.fecha_hora));
      if (filtros.horaInicio) {
        const minInicio = aMinutos(filtros.horaInicio);
        if (minInicio >= 0 && horaMin < minInicio) return false;
      }
      if (filtros.horaFin) {
        const minFin = aMinutos(filtros.horaFin);
        if (minFin >= 0 && horaMin > minFin) return false;
      }
    }

    if (filtros.categoria !== 'todas') {
      if (reporte.categoria !== filtros.categoria) return false;
    }

    if (filtros.actor !== 'todos') {
      if (reporte.actor !== filtros.actor) return false;
    }

    if (filtros.nivel !== 'todos') {
      if (reporte.criticidad.nivel !== filtros.nivel) return false;
    }

    if (filtros.origen !== 'todos') {
      if (reporte.origen !== filtros.origen) return false;
    }

    if (filtros.soloPorRevisar) {
      if ((reporte.revisar ?? '').trim().length === 0) return false;
    }

    return true;
  });
}

export interface EstadisticasReportes {
  total: number;
  puntajeTotal: number;
  porNivel: Record<NivelCriticidad, number>;
  porCategoria: Array<{
    categoria: CategoriaObstruccion;
    cantidad: number;
    porcentaje: number;
  }>;
  porActor: Record<ActorObstruccion, number>;
}

export function calcularEstadisticas(reportes: Reporte[]): EstadisticasReportes {
  const total = reportes.length;
  let puntajeTotal = 0;

  const porNivel: Record<NivelCriticidad, number> = {
    Alto: 0,
    Medio: 0,
    Bajo: 0,
  };

  const conteoCat: Record<CategoriaObstruccion, number> = {
    doble_fila: 0,
    bloqueo_rampa_cebra_paradero: 0,
    invasion_anden: 0,
  };

  const porActor: Record<ActorObstruccion, number> = {
    vehiculo_particular: 0,
    motocicleta: 0,
    vehiculo_carga: 0,
    mobiliario_comercial: 0,
  };

  for (const r of reportes) {
    puntajeTotal += r.criticidad.puntaje;
    porNivel[r.criticidad.nivel] = (porNivel[r.criticidad.nivel] || 0) + 1;
    conteoCat[r.categoria] = (conteoCat[r.categoria] || 0) + 1;
    porActor[r.actor] = (porActor[r.actor] || 0) + 1;
  }

  const categoriasOrden: CategoriaObstruccion[] = [
    'doble_fila',
    'bloqueo_rampa_cebra_paradero',
    'invasion_anden',
  ];

  const porCategoria = categoriasOrden.map((categoria) => {
    const cantidad = conteoCat[categoria];
    const porcentaje = total > 0 ? Math.round((cantidad / total) * 100) : 0;
    return { categoria, cantidad, porcentaje };
  });

  return {
    total,
    puntajeTotal,
    porNivel,
    porCategoria,
    porActor,
  };
}
