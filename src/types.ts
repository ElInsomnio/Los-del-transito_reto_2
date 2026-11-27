export type CategoriaObstruccion =
  | 'doble_fila'
  | 'bloqueo_rampa_cebra_paradero'
  | 'invasion_anden';

export type ActorObstruccion =
  | 'vehiculo_particular'
  | 'motocicleta'
  | 'vehiculo_carga'
  | 'mobiliario_comercial';

export type TipoVia = 'arterial' | 'secundaria';

export type FranjaHoraria = 'pico' | 'valle';

export type NivelCriticidad = 'Bajo' | 'Medio' | 'Alto';

export type OrigenReporte = 'campo' | 'ciudadano';

export interface Via {
  id: string;
  nombre: string;
  sector: string;
  tipo_via: TipoVia;
  lat: number;
  lng: number;
}

export interface Criterios {
  categoria: Record<CategoriaObstruccion, number>;
  via: Record<TipoVia, number>;
  franja: Record<FranjaHoraria, number>;
  horas_pico: string[];
  niveles: Record<NivelCriticidad, [number, number]>;
}

export interface DesgloseCriticidad {
  pesoCategoria: number;
  pesoVia: number;
  pesoFranja: number;
  tipoVia: TipoVia;
  franja: FranjaHoraria;
}

export interface CriticidadResultado {
  puntaje: number;
  nivel: NivelCriticidad;
  desglose?: DesgloseCriticidad;
}

export interface Reporte {
  id: string;
  origen: OrigenReporte;
  fecha_hora: string;
  lat: number;
  lng: number;
  cuadra: string;
  categoria: CategoriaObstruccion;
  actor: ActorObstruccion;
  foto: string | null;
  observaciones?: string;
  revisar?: string;
  criticidad: CriticidadResultado;
}

export interface FiltrosActivos {
  sector: string;
  cuadra: string;
  franja: 'todas' | FranjaHoraria;
  horaInicio: string;
  horaFin: string;
  categoria: 'todas' | CategoriaObstruccion;
  actor: 'todos' | ActorObstruccion;
  nivel: 'todos' | NivelCriticidad;
  origen: 'todos' | OrigenReporte;
  soloPorRevisar: boolean;
}

const ACTORES_VALIDOS = new Set<ActorObstruccion>([
  'vehiculo_particular',
  'motocicleta',
  'vehiculo_carga',
  'mobiliario_comercial',
]);

export function normalizarActor(actor: string): ActorObstruccion {
  const limpio = actor.trim().toLowerCase();
  if (limpio === 'particular') return 'vehiculo_particular';
  if (ACTORES_VALIDOS.has(limpio as ActorObstruccion)) {
    return limpio as ActorObstruccion;
  }
  return 'vehiculo_particular';
}

export interface ResumenCuadra {
  cuadraId: string;
  nombre: string;
  sector: string;
  tipoVia: TipoVia;
  totalReportes: number;
  puntajeAcumulado: number;
  conteoNiveles: Record<NivelCriticidad, number>;
  altosEnPico: number;
  categoriaPredominante: CategoriaObstruccion;
  actorPredominante: ActorObstruccion;
  recomendacion: string;
  reglaAplicada: string;
}

export const ETIQUETAS_CATEGORIA: Record<CategoriaObstruccion, string> = {
  doble_fila: 'Estacionamiento en vía prohibida o doble fila',
  bloqueo_rampa_cebra_paradero: 'Bloqueo de rampa peatonal, cebra o paradero',
  invasion_anden: 'Invasión de andén por comercio o mercancía',
};

export const ETIQUETAS_CATEGORIA_CORTA: Record<CategoriaObstruccion, string> = {
  doble_fila: 'Doble fila / vía prohibida',
  bloqueo_rampa_cebra_paradero: 'Rampa, cebra o paradero',
  invasion_anden: 'Invasión de andén',
};

export const ETIQUETAS_ACTOR: Record<ActorObstruccion, string> = {
  vehiculo_particular: 'Vehículo particular',
  motocicleta: 'Motocicleta',
  vehiculo_carga: 'Vehículo de carga descargando',
  mobiliario_comercial: 'Mobiliario comercial',
};

export const CENTRO_UNIMAG: [number, number] = [11.2230, -74.1879];

export const LIMITES_ZONA_UNIMAG: [[number, number], [number, number]] = [
  [11.2175, -74.1940],
  [11.2305, -74.1810],
];

export function estaEnZonaUnimag(lat: number, lng: number): boolean {
  const [[sur, oeste], [norte, este]] = LIMITES_ZONA_UNIMAG;
  return lat >= sur && lat <= norte && lng >= oeste && lng <= este;
}
