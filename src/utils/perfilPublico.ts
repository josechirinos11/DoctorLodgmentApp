import type { Experiencia, ResumenReferencias, TipoAlojamiento } from '../types';

// Perfil público de otro médico (F1.17): textos y comprobaciones sin dependencias de React Native,
// con los mismos criterios que la web (DoctorLodgmentFrontend: Medico.jsx y logica/formato.js).
// Se prueba con `npm test`. Aquí no se importan valores de otros utils (solo tipos).

// El id de la ruta /medico/[id]: un ObjectId de MongoDB (24 hexadecimales). Si no lo es, no se
// llama a la API (respondería 400) y se muestra «Perfil no disponible».
export function idDeRuta(valor: string | string[] | undefined | null): string | null {
  const id = (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? '';
  return /^[a-f0-9]{24}$/i.test(id) ? id : null;
}

// 404 (no existe o está fuera del ámbito demo del visor) o 400 (id inválido): no se puede ver.
export function esPerfilNoDisponible(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return status === 404 || status === 400;
}

export const PERFIL_NO_DISPONIBLE = 'Perfil no disponible';
export const TEXTO_NO_DISPONIBLE = 'Este perfil no existe o no está disponible para ti.';

// «3 referencias · 2 positivas» (como textoReferencias de la web).
export function textoReferencias(resumen: Partial<ResumenReferencias> | null | undefined): string {
  const total = resumen?.total ?? 0;
  if (!total) return 'Sin referencias todavía';
  const positivas = resumen?.positiva ?? 0;
  const n = total === 1 ? '1 referencia' : `${total} referencias`;
  return `${n} · ${positivas} positiva${positivas === 1 ? '' : 's'}`;
}

type ConLugar = { zone?: string; city?: string; country?: string } | null | undefined;

// «Zona, Ciudad, País» con lo que haya (los campos vacíos de la API son '').
export const lugarDe = (o: ConLugar): string =>
  [o?.zone, o?.city, o?.country].map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean).join(', ');

// Galería pública: solo URLs http(s), sin repetir.
export const galeriaPublica = (usuario: { gallery?: unknown } | null | undefined): string[] =>
  Array.isArray(usuario?.gallery)
    ? [...new Set(usuario.gallery.filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u)))]
    : [];

// Hermes no tiene Intl completo: meses fijos. Las fechas se muestran en UTC (como la web).
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

// '2026-12-05T10:00:00.000Z' → «5 dic 2026».
export function fechaCorta(iso?: string | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  return `${f.getUTCDate()} ${MESES[f.getUTCMonth()]} ${f.getUTCFullYear()}`;
}

export const TEXTO_TIPO_ALOJAMIENTO: Record<TipoAlojamiento, string> = {
  habitacion_privada: 'Habitación privada',
  habitacion_compartida: 'Habitación compartida',
  sofa: 'Sofá',
  alojamiento_entero: 'Alojamiento entero',
};

export const textoTipoAlojamiento = (tipo: string): string =>
  TEXTO_TIPO_ALOJAMIENTO[tipo as TipoAlojamiento] ?? '';

export const textoHuespedes = (n: number | undefined): string =>
  n && n > 0 ? `${n} huésped${n === 1 ? '' : 'es'}` : '';

export const TEXTO_EXPERIENCIA: Record<Experiencia, string> = {
  positiva: 'Positiva',
  neutral: 'Neutral',
  negativa: 'Negativa',
};

// Papel del autor de una referencia en la estancia.
export const textoRolAutor = (rol: string): string => (rol === 'anfitrion' ? 'como anfitrión' : 'como huésped');
