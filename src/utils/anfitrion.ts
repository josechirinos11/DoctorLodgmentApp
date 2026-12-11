import type { AlojamientoPropio, DatosAlojamiento, Norma, Servicio, TipoAlojamiento } from '../types';

// «Mis alojamientos» (F2.11): formulario del anfitrión, validación por pasos, fotos y errores.
// Lógica pura (se prueba con `npm test`), con los mismos criterios que la página «Anfitrión» de la
// web (F2.07: src/logica/alojamiento.js y validarAlojamiento de validacion.js) y los límites de la
// API (listing.model.js, F2.01/F2.03). Aquí no se importan valores de otros utils (solo tipos).

export const MAX_FOTOS = 10;
export const MAX_NOCHES = 30;
export const MAX_HUESPEDES = 10;
export const MAX_IDIOMAS = 10;
export const LIMITES = { title: 80, description: 2000, city: 80, country: 80, zone: 80, nearby: 200, houseRules: 1000 } as const;
export const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const IDIOMA_VALIDO = /^[a-z]{2,3}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS: readonly string[] = ['habitacion_privada', 'habitacion_compartida', 'sofa', 'alojamiento_entero'];
const NORMAS: readonly string[] = ['no_fumar', 'no_mascotas', 'no_fiestas', 'no_visitas', 'silencio_nocturno'];

// ---- Pasos del formulario (cómodo en el móvil) ----

export type Paso = 'basico' | 'lugar' | 'normas' | 'estancias' | 'fotos';
export const PASOS: { id: Paso; titulo: string }[] = [
  { id: 'basico', titulo: 'Lo básico' },
  { id: 'lugar', titulo: 'Dónde' },
  { id: 'normas', titulo: 'Servicios y normas' },
  { id: 'estancias', titulo: 'Estancias' },
  { id: 'fotos', titulo: 'Fotos' },
];

// ---- Formulario ----

export type FormAlojamiento = {
  title: string;
  type: TipoAlojamiento;
  maxGuests: string;
  description: string;
  city: string;
  country: string;
  zone: string;
  nearby: string;
  amenities: Servicio[];
  quickRules: Norma[];
  houseRules: string;
  checkInTime: string;
  checkOutTime: string;
  languages: string[];
  minNights: string;
  maxNights: string;
  availableFrom: string; // 'AAAA-MM-DD' o ''
  availableTo: string;
};

export const FORM_NUEVO: FormAlojamiento = {
  title: '', type: 'habitacion_privada', maxGuests: '1', description: '',
  city: '', country: '', zone: '', nearby: '',
  amenities: [], quickRules: [], houseRules: '', checkInTime: '', checkOutTime: '', languages: [],
  minNights: '1', maxNights: String(MAX_NOCHES), availableFrom: '', availableTo: '',
};

const lista = <T>(v: unknown): T[] => (Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as T[]) : []);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const dia = (v: unknown): string => (typeof v === 'string' && DIA.test(v.slice(0, 10)) ? v.slice(0, 10) : '');
const numero = (v: unknown, porDefecto: number): string => String(Number.isInteger(v) ? v : porDefecto);

// Alojamiento de la API → estado del formulario (los anuncios antiguos no traen lo de F2.03).
export function aFormulario(a: Partial<AlojamientoPropio> | null | undefined): FormAlojamiento {
  if (!a) return { ...FORM_NUEVO };
  return {
    title: texto(a.title),
    type: TIPOS.includes(texto(a.type)) ? (a.type as TipoAlojamiento) : FORM_NUEVO.type,
    maxGuests: numero(a.maxGuests, 1),
    description: texto(a.description),
    city: texto(a.city),
    country: texto(a.country),
    zone: texto(a.zone),
    nearby: texto(a.nearby),
    amenities: lista<Servicio>(a.amenities),
    quickRules: lista<Norma>(a.quickRules),
    houseRules: texto(a.houseRules),
    checkInTime: texto(a.checkInTime),
    checkOutTime: texto(a.checkOutTime),
    languages: lista<string>(a.languages),
    minNights: numero(a.minNights, 1),
    maxNights: numero(a.maxNights, MAX_NOCHES),
    availableFrom: dia(a.availableFrom),
    availableTo: dia(a.availableTo),
  };
}

// Estado del formulario → cuerpo de POST/PUT /listings. Las fechas vacías se quitan con null.
// No lleva `exactLocation`: la posición se marca en F2.12 (o en la web) y así no se pierde.
export function datosAlojamiento(f: FormAlojamiento): DatosAlojamiento {
  return {
    title: f.title.trim(),
    type: f.type,
    maxGuests: Number(f.maxGuests),
    description: f.description.trim(),
    city: f.city.trim(),
    country: f.country.trim(),
    zone: f.zone.trim(),
    nearby: f.nearby.trim(),
    amenities: [...f.amenities],
    quickRules: [...f.quickRules],
    houseRules: f.houseRules.trim(),
    checkInTime: f.checkInTime.trim(),
    checkOutTime: f.checkOutTime.trim(),
    languages: [...f.languages],
    minNights: Number(f.minNights),
    maxNights: Number(f.maxNights),
    availableFrom: f.availableFrom || null,
    availableTo: f.availableTo || null,
  };
}

// ¿Hay algo que guardar respecto al alojamiento guardado (o al formulario vacío si es nuevo)?
export function hayCambios(f: FormAlojamiento, a: Partial<AlojamientoPropio> | null | undefined): boolean {
  return JSON.stringify(datosAlojamiento(f)) !== JSON.stringify(datosAlojamiento(aFormulario(a)));
}

// Alterna un valor de una lista (servicios, normas).
export const alternar = <T>(valores: readonly T[], valor: T): T[] =>
  (valores.includes(valor) ? valores.filter((v) => v !== valor) : [...valores, valor]);

// Hora escrita a mano → 'HH:MM' si se puede entender («9» → «09:00», «930» → «09:30»,
// «9.30» o «9h30» → «09:30»); si no, el texto tal cual (la validación avisará). '' = sin hora.
export function normalizarHora(valor: string): string {
  const t = (valor ?? '').trim();
  if (!t) return '';
  const m = /^(\d{1,2})(?:\s*[:.h,]\s*(\d{2}))?$/i.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t);
  if (!m) return t;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h > 23 || min > 59) return t;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

// ---- Validación (mismos límites que la API) ----

export type FalloFormulario = { paso: Paso; mensaje: string };

const largo = (v: string, max: number) => v.trim().length > max;

function validarBasico(f: FormAlojamiento): string | null {
  if (!f.title.trim()) return 'Pon un título al alojamiento.';
  if (largo(f.title, LIMITES.title)) return `El título admite como máximo ${LIMITES.title} caracteres.`;
  if (!TIPOS.includes(f.type)) return 'Elige el tipo de alojamiento.';
  const max = Number(f.maxGuests);
  if (!/^\d+$/.test(f.maxGuests.trim()) || max < 1 || max > MAX_HUESPEDES) return `Los huéspedes deben ser entre 1 y ${MAX_HUESPEDES}.`;
  if (largo(f.description, LIMITES.description)) return `La descripción admite como máximo ${LIMITES.description} caracteres.`;
  return null;
}

function validarLugar(f: FormAlojamiento): string | null {
  if (!f.city.trim() || !f.country.trim()) return 'Indica la ciudad y el país.';
  if (largo(f.city, LIMITES.city)) return `La ciudad admite como máximo ${LIMITES.city} caracteres.`;
  if (largo(f.country, LIMITES.country)) return `El país admite como máximo ${LIMITES.country} caracteres.`;
  if (largo(f.zone, LIMITES.zone)) return `La zona admite como máximo ${LIMITES.zone} caracteres.`;
  if (largo(f.nearby, LIMITES.nearby)) return `«Cerca de» admite como máximo ${LIMITES.nearby} caracteres.`;
  return null;
}

function validarNormas(f: FormAlojamiento): string | null {
  if (f.quickRules.some((n) => !NORMAS.includes(n))) return 'Hay una norma no válida.';
  if (f.quickRules.includes('no_mascotas') && f.amenities.includes('admite_mascotas')) {
    return 'No puedes marcar «Admite mascotas» y la norma «Sin mascotas» a la vez.';
  }
  if (largo(f.houseRules, LIMITES.houseRules)) return `Las normas de la casa admiten como máximo ${LIMITES.houseRules} caracteres.`;
  if (f.checkInTime.trim() && !HORA.test(f.checkInTime.trim())) return 'La hora de llegada debe tener el formato HH:MM (por ejemplo, 15:00).';
  if (f.checkOutTime.trim() && !HORA.test(f.checkOutTime.trim())) return 'La hora de salida debe tener el formato HH:MM (por ejemplo, 11:00).';
  if (f.languages.length > MAX_IDIOMAS) return `Elige como mucho ${MAX_IDIOMAS} idiomas.`;
  if (f.languages.some((c) => !IDIOMA_VALIDO.test(c))) return 'Hay un idioma no válido.';
  return null;
}

function validarEstancias(f: FormAlojamiento): string | null {
  const min = Number(f.minNights);
  const max = Number(f.maxNights);
  for (const [v, n, nombre] of [[f.minNights, min, 'mínimas'], [f.maxNights, max, 'máximas']] as const) {
    if (!/^\d+$/.test(v.trim()) || n < 1 || n > MAX_NOCHES) return `Las noches ${nombre} deben ser un número entre 1 y ${MAX_NOCHES}.`;
  }
  if (min > max) return 'Las noches máximas no pueden ser menos que las mínimas.';
  if (f.availableFrom && f.availableTo && f.availableFrom > f.availableTo) return 'La disponibilidad termina antes de empezar.';
  return null;
}

const VALIDADORES: Record<Exclude<Paso, 'fotos'>, (f: FormAlojamiento) => string | null> = {
  basico: validarBasico,
  lugar: validarLugar,
  normas: validarNormas,
  estancias: validarEstancias,
};

// Error del paso indicado (para «Siguiente»), o null.
export const validarPaso = (f: FormAlojamiento, paso: Paso): string | null =>
  (paso === 'fotos' ? null : VALIDADORES[paso](f));

// Todo el formulario (para publicar o guardar): el primer error y su paso, para ir a él.
export function validarAlojamiento(f: FormAlojamiento): FalloFormulario | null {
  for (const { id } of PASOS) {
    const mensaje = validarPaso(f, id);
    if (mensaje) return { paso: id, mensaje };
  }
  return null;
}

// ---- Fotos: la primera es la portada (PUT /listings/:id/photos/order) ----

export const fotosValidas = (a: { photos?: unknown } | null | undefined): string[] =>
  lista<string>(a?.photos).filter((u) => /^https?:\/\//.test(u));

export const huecosFotos = (a: { photos?: unknown } | null | undefined): number =>
  Math.max(0, MAX_FOTOS - lista<string>(a?.photos).length);

export function moverFoto(fotos: string[], i: number, paso: number): string[] {
  const j = i + paso;
  if (i < 0 || i >= fotos.length || j < 0 || j >= fotos.length) return fotos;
  const nuevas = [...fotos];
  [nuevas[i], nuevas[j]] = [nuevas[j], nuevas[i]];
  return nuevas;
}

export function hacerPortada(fotos: string[], i: number): string[] {
  if (i <= 0 || i >= fotos.length) return fotos;
  return [fotos[i], ...fotos.slice(0, i), ...fotos.slice(i + 1)];
}

// Aviso de las fotos que no cupieron al elegir varias.
export function avisoSobranFotos(sobran: number): string {
  if (!sobran) return '';
  return sobran === 1
    ? `Una foto no se ha añadido: el alojamiento admite ${MAX_FOTOS} como máximo.`
    : `${sobran} fotos no se han añadido: el alojamiento admite ${MAX_FOTOS} como máximo.`;
}

export function avisoLoteFotos(subidas: number, total: number, sobran: number): string {
  const partes: string[] = [];
  if (total > 1 && subidas < total) partes.push(`Se han añadido ${subidas} de ${total} fotos.`);
  if (sobran) partes.push(avisoSobranFotos(sobran));
  return partes.join(' ');
}

// ---- Errores de la API ----

type ErrorConEstado = { status?: number; code?: string; message?: string };
const comoError = (e: unknown): ErrorConEstado => (e ?? {}) as ErrorConEstado;

// Ya hay 10 fotos (p. ej. se añadieron desde la web): 400 «Máximo 10 fotos», sin code.
export const esFotosLlenas = (e: unknown): boolean =>
  comoError(e).status === 400 && /^Máximo \d+ fotos/.test(comoError(e).message ?? '');
export const MENSAJE_FOTOS_LLENAS = `El alojamiento ya tiene ${MAX_FOTOS} fotos: borra alguna para añadir otras.`;

// Las fotos cambiaron en otro sitio mientras se ordenaban.
export const esOrdenInvalido = (e: unknown): boolean => comoError(e).code === 'ORDEN_INVALIDO';
export const MENSAJE_ORDEN_INVALIDO = 'Las fotos han cambiado desde otro dispositivo. Revisa el orden y vuelve a intentarlo.';

// Texto del error al subir una foto: el del máximo o `motivo` (el de mensajeSubida de utils/imagenes.ts).
export const mensajeErrorFoto = (e: unknown, motivo: string): string =>
  (esFotosLlenas(e) ? MENSAJE_FOTOS_LLENAS : motivo || 'No se pudo añadir la foto.');

// Borrar con estancias aceptadas pendientes: 409 (la API sugiere desactivarlo).
export const esBorradoBloqueado = (e: unknown): boolean => comoError(e).status === 409;

// 403 al publicar sin la colegiación verificada (el perfil cargado estaba desfasado).
export const esNoVerificado = (e: unknown): boolean => comoError(e).code === 'NO_VERIFICADO';

// ---- Textos de la lista ----

export const textoEstado = (a: { isActive?: boolean }): string => (a.isActive ? 'Publicado' : 'Desactivado');

export function textoFotos(n: number): string {
  if (!n) return 'Sin fotos';
  return n === 1 ? '1 foto' : `${n} fotos`;
}
