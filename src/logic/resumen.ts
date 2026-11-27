import type {
  ActorObstruccion,
  CategoriaObstruccion,
  Criterios,
  NivelCriticidad,
  Reporte,
  ResumenCuadra,
  Via,
} from '../types';
import { determinarFranja } from './criticidad';

function obtenerPredominante<T extends string>(conteo: Record<T, number>, ordenDefault: T[]): T {
  let mejor = ordenDefault[0];
  let max = -1;
  for (const clave of ordenDefault) {
    const valor = conteo[clave] ?? 0;
    if (valor > max) {
      max = valor;
      mejor = clave;
    }
  }
  return mejor;
}

export interface ReglaRecomendacion {
  recomendacion: string;
  reglaAplicada: string;
}

export const CATALOGO_REGLAS_OPERATIVAS = [
  {
    id: 'R1',
    condicion: '3 o más reportes de nivel Alto en franja pico',
    recomendacion: 'Patrullaje prioritario en hora pico',
  },
  {
    id: 'R2',
    condicion: 'Predomina la categoría Invasión de andén por comercio o mercancía',
    recomendacion: 'Operativo de espacio público',
  },
  {
    id: 'R3',
    condicion: 'Predomina el actor Vehículo de carga descargando',
    recomendacion: 'Revisar horario de cargue y descargue',
  },
  {
    id: 'R4',
    condicion: 'Predomina el bloqueo de rampa peatonal, cebra o paradero',
    recomendacion: 'Control prioritario en cruces y rampas',
  },
  {
    id: 'R5',
    condicion: 'Acumulado por estacionamiento en vía prohibida o doble fila',
    recomendacion: 'Vigilancia rotativa y despeje de carril',
  },
];

export function evaluarReglaOperativa(params: {
  altosEnPico: number;
  categoriaPredominante: CategoriaObstruccion;
  actorPredominante: ActorObstruccion;
  conteoCategorias: Record<CategoriaObstruccion, number>;
  conteoActores: Record<ActorObstruccion, number>;
  totalReportes: number;
}): ReglaRecomendacion {
  const {
    altosEnPico,
    categoriaPredominante,
    actorPredominante,
    conteoCategorias,
    conteoActores,
    totalReportes,
  } = params;

  if (altosEnPico >= 3) {
    return {
      recomendacion: 'Patrullaje prioritario en hora pico',
      reglaAplicada: `Regla R1: ${altosEnPico} reportes nivel Alto en hora pico (umbral ≥ 3).`,
    };
  }

  if (categoriaPredominante === 'invasion_anden') {
    return {
      recomendacion: 'Operativo de espacio público',
      reglaAplicada: `Regla R2: Predomina invasión de andén (${conteoCategorias.invasion_anden} de ${totalReportes} reportes).`,
    };
  }

  if (actorPredominante === 'vehiculo_carga') {
    return {
      recomendacion: 'Revisar horario de cargue y descargue',
      reglaAplicada: `Regla R3: Predomina vehículo de carga descargando (${conteoActores.vehiculo_carga} de ${totalReportes} reportes).`,
    };
  }

  if (categoriaPredominante === 'bloqueo_rampa_cebra_paradero') {
    return {
      recomendacion: 'Control prioritario en cruces y rampas',
      reglaAplicada: `Regla R4: Predomina bloqueo de rampa, cebra o paradero (${conteoCategorias.bloqueo_rampa_cebra_paradero} de ${totalReportes} reportes).`,
    };
  }

  return {
    recomendacion: 'Vigilancia rotativa y despeje de carril',
    reglaAplicada: `Regla R5: Predomina doble fila o vía prohibida (${conteoCategorias.doble_fila} de ${totalReportes} reportes).`,
  };
}

/**
 * Función pura de resumen operativo (RF-05):
 * Agrupa reportes por cuadra, suma puntajes de criticidad,
 * ordena descendentemente y aplica reglas explícitas de recomendación.
 */
export function generarResumenOperativo(
  reportes: Reporte[],
  vias: Via[],
  criterios: Criterios,
  topN = 5
): { topCuadras: ResumenCuadra[]; todasCuadras: ResumenCuadra[] } {
  const mapaVias = new Map(vias.map((v) => [v.id, v]));
  const grupos = new Map<string, Reporte[]>();

  for (const r of reportes) {
    const lista = grupos.get(r.cuadra) ?? [];
    lista.push(r);
    grupos.set(r.cuadra, lista);
  }

  const resumenes: ResumenCuadra[] = [];

  for (const [cuadraId, lista] of grupos.entries()) {
    const infoVia = mapaVias.get(cuadraId);
    const conteoNiveles: Record<NivelCriticidad, number> = {
      Alto: 0,
      Medio: 0,
      Bajo: 0,
    };
    const conteoCategorias: Record<CategoriaObstruccion, number> = {
      doble_fila: 0,
      bloqueo_rampa_cebra_paradero: 0,
      invasion_anden: 0,
    };
    const conteoActores: Record<ActorObstruccion, number> = {
      vehiculo_particular: 0,
      motocicleta: 0,
      vehiculo_carga: 0,
      mobiliario_comercial: 0,
    };

    let puntajeAcumulado = 0;
    let altosEnPico = 0;

    for (const r of lista) {
      puntajeAcumulado += r.criticidad.puntaje;
      conteoNiveles[r.criticidad.nivel] += 1;
      conteoCategorias[r.categoria] += 1;
      conteoActores[r.actor] += 1;

      const franja =
        r.criticidad.desglose?.franja ??
        determinarFranja(r.fecha_hora, criterios.horas_pico);

      if (r.criticidad.nivel === 'Alto' && franja === 'pico') {
        altosEnPico += 1;
      }
    }

    const categoriaPredominante = obtenerPredominante<CategoriaObstruccion>(
      conteoCategorias,
      ['invasion_anden', 'bloqueo_rampa_cebra_paradero', 'doble_fila']
    );

    const actorPredominante = obtenerPredominante<ActorObstruccion>(conteoActores, [
      'vehiculo_carga',
      'mobiliario_comercial',
      'vehiculo_particular',
      'motocicleta',
    ]);

    const { recomendacion, reglaAplicada } = evaluarReglaOperativa({
      altosEnPico,
      categoriaPredominante,
      actorPredominante,
      conteoCategorias,
      conteoActores,
      totalReportes: lista.length,
    });

    resumenes.push({
      cuadraId,
      nombre: infoVia?.nombre ?? cuadraId,
      sector: infoVia?.sector ?? 'Zona registrada',
      tipoVia: infoVia?.tipo_via ?? 'secundaria',
      totalReportes: lista.length,
      puntajeAcumulado,
      conteoNiveles,
      altosEnPico,
      categoriaPredominante,
      actorPredominante,
      recomendacion,
      reglaAplicada,
    });
  }

  resumenes.sort((a, b) => {
    if (b.puntajeAcumulado !== a.puntajeAcumulado) {
      return b.puntajeAcumulado - a.puntajeAcumulado;
    }
    return b.totalReportes - a.totalReportes;
  });

  return {
    topCuadras: resumenes.slice(0, topN),
    todasCuadras: resumenes,
  };
}
