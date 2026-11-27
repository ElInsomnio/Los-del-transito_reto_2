import type { Criterios, Reporte, Via } from '../types';
import viasRespaldo from '../datos/vias.json';
import criteriosRespaldo from '../datos/criterios.json';
import reportesRespaldo from '../datos/reportes.json';

function construirRutasCandidatas(rutaRelativa: string): string[] {
  const limpia = rutaRelativa.replace(/^\.?\//, '');
  const candidatos: string[] = [];

  try {
    if (import.meta.url.includes('/assets/')) {
      candidatos.push(new URL(`../${limpia}`, import.meta.url).href);
    }
  } catch {
    // Ignorar si import.meta.url no es una URL estándar
  }

  const base = import.meta.env.BASE_URL || './';
  const baseConSlash = base.endsWith('/') ? base : `${base}/`;
  candidatos.push(`${baseConSlash}${limpia}`);
  candidatos.push(`./${limpia}`);
  candidatos.push(`/${limpia}`);

  return Array.from(new Set(candidatos));
}

async function fetchJsonSeguro<T>(rutaRelativa: string, respaldo: T): Promise<T> {
  const cacheBust = `?t=${Date.now()}`;
  const rutas = construirRutasCandidatas(rutaRelativa);

  for (const url of rutas) {
    try {
      const res = await fetch(`${url}${cacheBust}`, { cache: 'no-store' });
      if (!res.ok) continue;

      const texto = (await res.text()).trim();
      if (!texto || texto.startsWith('<')) {
        // Evitar fallar cuando el servidor devuelve index.html / 404.html (SPA fallback)
        continue;
      }

      return JSON.parse(texto) as T;
    } catch {
      // Continuar con el siguiente candidato o usar respaldo integrado
    }
  }

  return respaldo;
}

export async function cargarDatosIniciales(): Promise<{
  vias: Via[];
  criterios: Criterios;
  reportes: Reporte[];
}> {
  const [vias, criterios, reportes] = await Promise.all([
    fetchJsonSeguro<Via[]>('datos/vias.json', viasRespaldo as Via[]),
    fetchJsonSeguro<Criterios>(
      'datos/criterios.json',
      criteriosRespaldo as Criterios
    ),
    fetchJsonSeguro<Reporte[]>(
      'datos/reportes.json',
      reportesRespaldo as Reporte[]
    ),
  ]);

  return { vias, criterios, reportes };
}
