import { normalizarActor } from '../types';
import type {
  ActorObstruccion,
  CategoriaObstruccion,
  Criterios,
  Reporte,
  Via,
} from '../types';
import { calcularCriticidad } from './criticidad';

export const STORAGE_KEY_REPORTES = 'control_vial_sm_reportes_locales_v1';
export const STORAGE_KEY_ELIMINADOS = 'control_vial_sm_eliminados_v1';
export const STORAGE_KEY_BUILD = 'control_vial_sm_build_id_v1';

export function distanciaHaversineMetros(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function encontrarCuadraMasCercana(
  lat: number,
  lng: number,
  vias: Via[]
): { via: Via; distanciaMetros: number } | null {
  if (vias.length === 0) return null;
  let mejor = vias[0];
  let menorDistancia = distanciaHaversineMetros(lat, lng, mejor.lat, mejor.lng);

  for (let i = 1; i < vias.length; i += 1) {
    const dist = distanciaHaversineMetros(lat, lng, vias[i].lat, vias[i].lng);
    if (dist < menorDistancia) {
      menorDistancia = dist;
      mejor = vias[i];
    }
  }
  return { via: mejor, distanciaMetros: Math.round(menorDistancia) };
}

export function obtenerFechaHoraLocalISO(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const anio = date.getFullYear();
  const mes = pad(date.getMonth() + 1);
  const dia = pad(date.getDate());
  const horas = pad(date.getHours());
  const minutos = pad(date.getMinutes());
  return `${anio}-${mes}-${dia}T${horas}:${minutos}`;
}

export function resolverRutaFoto(foto: string): string {
  if (
    foto.startsWith('data:') ||
    foto.startsWith('http://') ||
    foto.startsWith('https://') ||
    foto.startsWith('/')
  ) {
    return foto;
  }
  const base = import.meta.env.BASE_URL || './';
  const baseConSlash = base.endsWith('/') ? base : `${base}/`;
  const limpio = foto.replace(/^\.\//, '');
  return `${baseConSlash}${limpio}`;
}

/**
 * Optimiza la foto para web manteniendo nitidez y visibilidad completa
 * (redimensionado proporcional hasta 1024 px y recodificación JPEG limpia sin metadatos EXIF).
 */
export async function procesarFotoParaWeb(
  file: File,
  maxLado = 1024
): Promise<{ dataUrl: string; ancho: number; alto: number; tamanoKB: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        const ladoMayor = Math.max(img.width, img.height);
        const escala = ladoMayor > maxLado ? maxLado / ladoMayor : 1;
        const anchoFinal = Math.max(1, Math.round(img.width * escala));
        const altoFinal = Math.max(1, Math.round(img.height * escala));

        const canvas = document.createElement('canvas');
        canvas.width = anchoFinal;
        canvas.height = altoFinal;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexto de canvas no disponible.'));
          return;
        }

        // Fondo blanco por si la imagen original tiene transparencia (PNG/WebP)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, anchoFinal, altoFinal);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, anchoFinal, altoFinal);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const tamanoKB = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));

        resolve({
          dataUrl,
          ancho: anchoFinal,
          alto: altoFinal,
          tamanoKB,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Aplica difuminado suave únicamente en la zona tocada (xNorm, yNorm en 0..1)
 * para ocultar placas o rostros sin dañar el resto de la fotografía.
 */
export async function aplicarDifuminadoEnPunto(
  dataUrl: string,
  xNorm: number,
  yNorm: number
): Promise<{ dataUrl: string; tamanoKB: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('No se pudo cargar la imagen para difuminar.'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Contexto de canvas no disponible.'));
        return;
      }

      ctx.drawImage(img, 0, 0);

      const cx = Math.max(0, Math.min(1, xNorm)) * img.width;
      const cy = Math.max(0, Math.min(1, yNorm)) * img.height;
      const radioX = Math.max(26, Math.round(Math.min(img.width, img.height) * 0.095));
      const radioY = Math.max(18, Math.round(radioX * 0.68));

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, radioX, radioY, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.filter = 'blur(14px)';
      ctx.drawImage(img, 0, 0);
      ctx.restore();

      const nuevoDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const tamanoKB = Math.max(1, Math.round((nuevoDataUrl.length * 0.75) / 1024));
      resolve({ dataUrl: nuevoDataUrl, tamanoKB });
    };
    img.src = dataUrl;
  });
}

export function generarIdReporte(existentes: Reporte[]): string {
  const ids = new Set(existentes.map((r) => r.id));
  let consecutivo = existentes.length + 1;
  while (ids.has(`MP-${String(consecutivo).padStart(3, '0')}`)) {
    consecutivo += 1;
  }
  const aleatorio = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `MP-${String(consecutivo).padStart(3, '0')}-${aleatorio}`;
}

export function construirNuevoReporte(
  datos: {
    lat: number;
    lng: number;
    cuadra: string;
    categoria: CategoriaObstruccion;
    actor: ActorObstruccion;
    foto: string | null;
    fechaHora?: string;
    observaciones?: string;
    revisar?: string;
  },
  existentes: Reporte[],
  vias: Via[],
  criterios: Criterios
): Reporte {
  const fecha_hora = datos.fechaHora || obtenerFechaHoraLocalISO();
  const id = generarIdReporte(existentes);
  const criticidad = calcularCriticidad(
    { cuadra: datos.cuadra, categoria: datos.categoria, fecha_hora },
    vias,
    criterios
  );

  const observaciones = datos.observaciones?.trim() ?? '';
  const revisar = datos.revisar?.trim() ?? '';

  return {
    id,
    origen: 'ciudadano',
    fecha_hora,
    lat: Number(datos.lat.toFixed(6)),
    lng: Number(datos.lng.toFixed(6)),
    cuadra: datos.cuadra,
    categoria: datos.categoria,
    actor: datos.actor,
    foto: datos.foto,
    ...(observaciones ? { observaciones } : {}),
    ...(revisar ? { revisar } : {}),
    criticidad,
  };
}

function sincronizarBuildLocalStorage(): boolean {
  try {
    const buildActual = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
    if (buildActual !== 'dev') {
      const buildGuardado = localStorage.getItem(STORAGE_KEY_BUILD);
      if (buildGuardado !== buildActual) {
        localStorage.removeItem(STORAGE_KEY_REPORTES);
        localStorage.removeItem(STORAGE_KEY_ELIMINADOS);
        localStorage.setItem(STORAGE_KEY_BUILD, buildActual);
        return true;
      }
    }
  } catch {
    // Ignorar errores de acceso a localStorage
  }
  return false;
}

export function cargarReportesLocales(): Reporte[] {
  try {
    if (sincronizarBuildLocalStorage()) return [];
    const raw = localStorage.getItem(STORAGE_KEY_REPORTES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function cargarIdsEliminados(): string[] {
  try {
    if (sincronizarBuildLocalStorage()) return [];
    const raw = localStorage.getItem(STORAGE_KEY_ELIMINADOS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function guardarIdsEliminados(ids: string[]): void {
  try {
    const buildActual = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
    if (buildActual !== 'dev') {
      localStorage.setItem(STORAGE_KEY_BUILD, buildActual);
    }
    localStorage.setItem(STORAGE_KEY_ELIMINADOS, JSON.stringify(ids));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function guardarListaReportesLocales(reportesLocales: Reporte[]): {
  ok: boolean;
  error?: string;
} {
  try {
    const buildActual = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
    if (buildActual !== 'dev') {
      localStorage.setItem(STORAGE_KEY_BUILD, buildActual);
    }
    localStorage.setItem(STORAGE_KEY_REPORTES, JSON.stringify(reportesLocales));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Se alcanzó el límite de almacenamiento del navegador (~5 MB). Exporte sus reportes en JSON y libere espacio.',
    };
  }
}

export function calcularUsoLocalStorageKB(): number {
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const clave = localStorage.key(i);
      if (!clave) continue;
      const valor = localStorage.getItem(clave) ?? '';
      totalBytes += (clave.length + valor.length) * 2;
    }
    return Math.round(totalBytes / 1024);
  } catch {
    return 0;
  }
}

export function fusionarSinDuplicados(
  basePrecargada: Reporte[],
  locales: Reporte[],
  idsEliminados: string[] = []
): Reporte[] {
  const excluidos = new Set(idsEliminados);
  const porId = new Map<string, Reporte>();
  for (const r of basePrecargada) {
    if (!excluidos.has(r.id)) {
      porId.set(r.id, r);
    }
  }
  for (const r of locales) {
    if (!excluidos.has(r.id)) {
      porId.set(r.id, r);
    }
  }
  return Array.from(porId.values());
}

export function importarReportesDesdeJson(
  contenidoJson: string,
  todosExistentes: Reporte[],
  localesActuales: Reporte[],
  vias: Via[],
  criterios: Criterios
): {
  nuevosLocales: Reporte[];
  agregados: number;
  duplicados: number;
  invalidos: number;
} {
  const parsed = JSON.parse(contenidoJson);
  const lista: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.reportes)
      ? parsed.reportes
      : [];

  const idsExistentes = new Set(todosExistentes.map((r) => r.id));
  const agregadosLista: Reporte[] = [];
  let duplicados = 0;
  let invalidos = 0;

  for (const item of lista) {
    if (!item || typeof item !== 'object') {
      invalidos += 1;
      continue;
    }
    const r = item as Partial<Reporte>;
    if (
      typeof r.id !== 'string' ||
      typeof r.lat !== 'number' ||
      typeof r.lng !== 'number' ||
      typeof r.cuadra !== 'string' ||
      typeof r.categoria !== 'string' ||
      typeof r.actor !== 'string' ||
      typeof r.fecha_hora !== 'string'
    ) {
      invalidos += 1;
      continue;
    }

    if (idsExistentes.has(r.id)) {
      duplicados += 1;
      continue;
    }

    idsExistentes.add(r.id);
    const criticidad = calcularCriticidad(
      { cuadra: r.cuadra, categoria: r.categoria, fecha_hora: r.fecha_hora },
      vias,
      criterios
    );

    const observaciones =
      typeof r.observaciones === 'string' ? r.observaciones.trim() : '';
    const revisar = typeof r.revisar === 'string' ? r.revisar.trim() : '';

    agregadosLista.push({
      id: r.id,
      origen: r.origen === 'campo' ? 'campo' : 'ciudadano',
      fecha_hora: r.fecha_hora,
      lat: r.lat,
      lng: r.lng,
      cuadra: r.cuadra,
      categoria: r.categoria,
      actor: normalizarActor(r.actor),
      foto: typeof r.foto === 'string' ? r.foto : null,
      ...(observaciones ? { observaciones } : {}),
      ...(revisar ? { revisar } : {}),
      criticidad,
    });
  }

  return {
    nuevosLocales: [...localesActuales, ...agregadosLista],
    agregados: agregadosLista.length,
    duplicados,
    invalidos,
  };
}

export function descargarReportesJson(reportes: Reporte[], nombreArchivo: string): void {
  const limpio = reportes.map(({ criticidad, ...resto }) => ({
    ...resto,
    criticidad: {
      puntaje: criticidad.puntaje,
      nivel: criticidad.nivel,
    },
  }));
  const blob = new Blob([JSON.stringify(limpio, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
