import { normalizarActor } from '../types';
import type {
  CategoriaObstruccion,
  Criterios,
  CriticidadResultado,
  FranjaHoraria,
  NivelCriticidad,
  Reporte,
  TipoVia,
  Via,
} from '../types';

function minutosDesdeMedianoche(horaHHMM: string): number {
  const [horas, minutos] = horaHHMM.split(':').map(Number);
  if (Number.isNaN(horas) || Number.isNaN(minutos)) return 0;
  return horas * 60 + minutos;
}

export function extraerHoraHHMM(fechaHora: string): string {
  const parteHora = fechaHora.includes('T') ? fechaHora.split('T')[1] : fechaHora;
  return parteHora.slice(0, 5);
}

export function determinarFranja(fechaHora: string, horasPico: string[]): FranjaHoraria {
  const hhmm = extraerHoraHHMM(fechaHora);
  const actual = minutosDesdeMedianoche(hhmm);

  for (const rango of horasPico) {
    const [inicioStr, finStr] = rango.split('-');
    if (!inicioStr || !finStr) continue;
    const inicio = minutosDesdeMedianoche(inicioStr.trim());
    const fin = minutosDesdeMedianoche(finStr.trim());
    if (actual >= inicio && actual <= fin) {
      return 'pico';
    }
  }
  return 'valle';
}

export function determinarNivel(
  puntaje: number,
  niveles: Record<NivelCriticidad, [number, number]>
): NivelCriticidad {
  const entradas: Array<[NivelCriticidad, [number, number]]> = [
    ['Bajo', niveles.Bajo],
    ['Medio', niveles.Medio],
    ['Alto', niveles.Alto],
  ];

  for (const [nivel, [min, max]] of entradas) {
    if (puntaje >= min && puntaje <= max) {
      return nivel;
    }
  }

  if (puntaje >= niveles.Alto[0]) return 'Alto';
  if (puntaje >= niveles.Medio[0]) return 'Medio';
  return 'Bajo';
}

/**
 * Función pura de cálculo de criticidad (RF-02).
 * No toca el mapa ni el DOM: recibe un reporte (o sus atributos),
 * el catálogo de vías (vias.json) y las reglas (criterios.json).
 */
export function calcularCriticidad(
  reporte: Pick<Reporte, 'cuadra' | 'categoria' | 'fecha_hora'>,
  vias: Via[],
  criterios: Criterios
): CriticidadResultado {
  const viaEncontrada = vias.find((v) => v.id === reporte.cuadra);
  const tipoVia: TipoVia = viaEncontrada ? viaEncontrada.tipo_via : 'secundaria';
  const franja: FranjaHoraria = determinarFranja(reporte.fecha_hora, criterios.horas_pico);

  const pesoCategoria = criterios.categoria[reporte.categoria as CategoriaObstruccion] ?? 0;
  const pesoVia = criterios.via[tipoVia] ?? 0;
  const pesoFranja = criterios.franja[franja] ?? 0;

  const puntaje = pesoCategoria + pesoVia + pesoFranja;
  const nivel = determinarNivel(puntaje, criterios.niveles);

  return {
    puntaje,
    nivel,
    desglose: {
      pesoCategoria,
      pesoVia,
      pesoFranja,
      tipoVia,
      franja,
    },
  };
}

export function recalcularReportes(
  reportes: Reporte[],
  vias: Via[],
  criterios: Criterios
): Reporte[] {
  return reportes.map((r) => ({
    ...r,
    actor: normalizarActor(String(r.actor)),
    observaciones: typeof r.observaciones === 'string' ? r.observaciones : undefined,
    revisar: typeof r.revisar === 'string' ? r.revisar : undefined,
    criticidad: calcularCriticidad(r, vias, criterios),
  }));
}
