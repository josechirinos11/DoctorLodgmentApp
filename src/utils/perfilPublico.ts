import { mesCorto, porIdioma, t, tn } from '../i18n';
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

// Textos en español (claves); en pantalla usar `textoPerfilNoDisponible()` / `textoNoDisponible()`,
// ya traducidos (F9.11).
export const PERFIL_NO_DISPONIBLE = 'Perfil no disponible'; // i18n-ignorar
export const TEXTO_NO_DISPONIBLE = 'Este perfil no existe o no está disponible para ti.'; // i18n-ignorar
export const textoPerfilNoDisponible = (): string => t('Perfil no disponible');
export const textoNoDisponible = (): string => t('Este perfil no existe o no está disponible para ti.');

// «3 referencias · 2 positivas» (como textoReferencias de la web).
export function textoReferencias(resumen: Partial<ResumenReferencias> | null | undefined): string {
  const total = resumen?.total ?? 0;
  if (!total) return t('Sin referencias todavía');
  const positivas = resumen?.positiva ?? 0;
  return `${tn(total, '1 referencia', '{n} referencias')} · ${tn(positivas, '{n} positiva', '{n} positivas')}`;
}

type ConLugar = { zone?: string; city?: string; country?: string } | null | undefined;

// «Zona, Ciudad, País» con lo que haya (los campos vacíos de la API son '').
export const lugarDe = (o: ConLugar): string =>
  [o?.zone, o?.city, o?.country].map((parte) => (typeof parte === 'string' ? parte.trim() : '')).filter(Boolean).join(', ');

// Galería pública: solo URLs http(s), sin repetir.
export const galeriaPublica = (usuario: { gallery?: unknown } | null | undefined): string[] =>
  Array.isArray(usuario?.gallery)
    ? [...new Set(usuario.gallery.filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u)))]
    : [];

// Hermes no tiene Intl completo: meses fijos. Las fechas se muestran en UTC (como la web).

// '2026-12-05T10:00:00.000Z' → «5 dic 2026».
export function fechaCorta(iso?: string | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  return `${f.getUTCDate()} ${mesCorto(f.getUTCMonth())} ${f.getUTCFullYear()}`;
}

export const TEXTO_TIPO_ALOJAMIENTO: Record<TipoAlojamiento, string> = porIdioma(() => ({
  habitacion_privada: t('Habitación privada'),
  habitacion_compartida: t('Habitación compartida'),
  sofa: t('Sofá'),
  alojamiento_entero: t('Alojamiento entero'),
}));

export const textoTipoAlojamiento = (tipo: string): string =>
  TEXTO_TIPO_ALOJAMIENTO[tipo as TipoAlojamiento] ?? '';

export const textoHuespedes = (n: number | undefined): string =>
  n && n > 0 ? tn(n, '1 huésped', '{n} huéspedes') : '';

export const TEXTO_EXPERIENCIA: Record<Experiencia, string> = porIdioma(() => ({
  positiva: t('Positiva'),
  neutral: t('Neutral'),
  negativa: t('Negativa'),
}));

// Papel del autor de una referencia en la estancia.
export const textoRolAutor = (rol: string): string => (rol === 'anfitrion' ? t('como anfitrión') : t('como huésped'));
