// Lo legal en la app (F8.07), con los mismos textos que `src/logica/legal.js` de la web (F8.06):
// aceptación de los términos y la privacidad (API F8.03), enlaces a las páginas legales de la portada
// (F8.01), borrado de la cuenta (F8.04) y descarga de los datos (F8.05). Lógica pura, sin React Native
// ni dependencias de React Native: se prueba con `npm test` en Node. Si cambian los textos de la web,
// copiarlos. Idiomas (F9.11): los textos salen de funciones o de `porIdioma` (nunca t() al cargar).
import { idiomaActual, porIdioma, t } from '../i18n';
import type { EstadoLegal, InfoLegal, VersionesLegales } from '../types';

// Las páginas se publican en la portada. Las URL buenas las da GET /legal (respetan LEGAL_URL_BASE
// de la API); estas solo se usan mientras carga o si la API no responde.
export const URL_LEGAL_POR_DEFECTO = 'https://doctorlodgment.com';

// Ayuda y soporte (F10.05): página pública de la portada con preguntas frecuentes y contacto (es
// también la URL de soporte de las fichas de Google Play y App Store). doctorlodgment.com no es un
// dominio asociado a la app (F10.03): se abre en el navegador integrado sin riesgo de bucle.
export const URL_SOPORTE = `${URL_LEGAL_POR_DEFECTO}/soporte`;

export function infoLegalPorDefecto(base = URL_LEGAL_POR_DEFECTO): InfoLegal {
  const url = (pagina: string) => `${base.replace(/\/+$/, '')}/${pagina}`;
  return {
    documents: {
      terms: { title: t('Términos de uso'), version: null, url: url('terminos') },
      privacy: { title: t('Política de privacidad'), version: null, url: url('privacidad') },
    },
    links: { legalNotice: url('aviso-legal'), cookies: url('cookies'), communityRules: url('normas') },
  };
}

// Une la respuesta de GET /legal con los valores por defecto (por si a una API antigua le falta algo).
export function infoLegal(datos: unknown): InfoLegal {
  const base = infoLegalPorDefecto();
  if (!datos || typeof datos !== 'object') return base;
  const d = datos as Partial<InfoLegal>;
  // La API da los títulos en español: en otro idioma se queda el título traducido de la app (F9.11).
  const titulo = (k: 'terms' | 'privacy') => (idiomaActual() === 'es' ? {} : { title: base.documents[k].title });
  return {
    documents: {
      terms: { ...base.documents.terms, ...d.documents?.terms, ...titulo('terms') },
      privacy: { ...base.documents.privacy, ...d.documents?.privacy, ...titulo('privacy') },
    },
    links: { ...base.links, ...d.links },
  };
}

export type ClaveEnlaceLegal = 'terms' | 'privacy' | 'legalNotice' | 'cookies' | 'communityRules';
export type EnlaceLegal = { clave: ClaveEnlaceLegal; texto: string; url: string };

// Páginas legales (pie de la web; Ajustes y Privacidad en la app), en este orden.
const paginas = (): readonly [ClaveEnlaceLegal, string][] => [
  ['terms', t('Términos de uso')], ['privacy', t('Privacidad')], ['legalNotice', t('Aviso legal')],
  ['cookies', t('Cookies')], ['communityRules', t('Normas de la comunidad')],
];
export function enlacesLegales(info: unknown): EnlaceLegal[] {
  const i = infoLegal(info);
  return paginas().map(([clave, texto]) => ({
    clave,
    texto,
    url: clave === 'terms' || clave === 'privacy' ? i.documents[clave].url : i.links[clave],
  }));
}

// Lo que se envía al aceptar: las versiones que se han mostrado ({ terms: '0.1', privacy: '0.2' }).
// null si aún no se conocen (GET /legal no ha respondido): no se puede aceptar a ciegas.
export function versionesAceptadas(info: InfoLegal | null | undefined): VersionesLegales | null {
  const terms = info?.documents?.terms?.version;
  const privacy = info?.documents?.privacy?.version;
  return terms && privacy ? { terms, privacy } : null;
}

// Textos en español (claves del diccionario, para las pruebas); en pantalla salen traducidos.
export const FALTA_ACEPTAR = 'Para crear tu cuenta debes aceptar los términos de uso y la política de privacidad.'; // i18n-ignorar
export const FALTA_ACEPTAR_NUEVOS = 'Marca la casilla para aceptar los textos y seguir usando DoctorLodgment.'; // i18n-ignorar
export const SIN_TEXTOS_LEGALES = 'No se pudieron cargar los términos de uso y la política de privacidad. Inténtalo de nuevo en un momento.'; // i18n-ignorar

// Comprobación antes de enviar (registro o pantalla de aceptación).
export function validarAceptacionLegal(aceptado: boolean, info: InfoLegal | null | undefined, { registro = true } = {}): string | null {
  if (!aceptado) {
    return registro
      ? t('Para crear tu cuenta debes aceptar los términos de uso y la política de privacidad.')
      : t('Marca la casilla para aceptar los textos y seguir usando DoctorLodgment.');
  }
  if (!versionesAceptadas(info)) return t('No se pudieron cargar los términos de uso y la política de privacidad. Inténtalo de nuevo en un momento.');
  return null;
}

// ¿Hay que pedirle que acepte antes de usar la app? (perfil de GET /auth/profile, F8.03). Una API
// anterior a F8.03 no trae `legal`: no se bloquea.
export const necesitaAceptarLegal = (usuario: { legal?: EstadoLegal | null } | null | undefined): boolean =>
  Boolean(usuario?.legal?.pending);

export type DocumentoPendiente = { clave: 'terms' | 'privacy'; titulo: string; url: string; version: string | null; nuevo: boolean };

// Documentos pendientes para la pantalla de aceptación: { clave, titulo, url, nuevo (nunca aceptó
// ninguna versión), version }. Título y URL de GET /legal si ya llegó; si no, los del perfil.
export function documentosPendientes(legalUsuario: EstadoLegal | null | undefined, info: unknown): DocumentoPendiente[] {
  const i = infoLegal(info);
  return (['terms', 'privacy'] as const)
    .filter((k) => legalUsuario?.documents?.[k]?.pending)
    .map((k) => {
      const d = legalUsuario!.documents[k];
      return {
        clave: k,
        titulo: i.documents[k].title,
        url: d.url || i.documents[k].url,
        version: d.currentVersion ?? null,
        nuevo: !d.acceptedVersion,
      };
    });
}

type ConCodigo = { code?: string; message?: string; status?: number } | null | undefined;

// Errores de aceptar (registro o POST /legal/accept). 409: los textos cambiaron mientras se leían.
export const VERSION_CAMBIADA = 'Los términos de uso o la política de privacidad acaban de cambiar. Revisa los textos y vuelve a aceptarlos.'; // i18n-ignorar
export function mensajeErrorLegal(error: unknown): string {
  const e = error as ConCodigo;
  if (e?.code === 'VERSION_LEGAL_DESACTUALIZADA') return t('Los términos de uso o la política de privacidad acaban de cambiar. Revisa los textos y vuelve a aceptarlos.');
  return e?.message || t('No se pudo guardar tu aceptación. Inténtalo de nuevo.');
}
export const esVersionCambiada = (error: unknown): boolean => (error as ConCodigo)?.code === 'VERSION_LEGAL_DESACTUALIZADA';

// ── Borrar la cuenta (F8.04) ─────────────────────────────────────────────────────────────────
// Resumen para el usuario de la política de DoctorLodgment_VPS/legal/internos/derechos.md (sección 5).
export const QUE_SE_BORRA: readonly string[] = porIdioma(() => [
  t('Tu perfil, tus fotos y tus documentos de verificación.'),
  t('Tus alojamientos con sus fotos y calendario.'),
  t('Tus publicaciones, comentarios y «me gusta»; a quién sigues y quién te sigue; tus grupos, asistencias a eventos y bloqueos.'),
  t('Tus notificaciones y los dispositivos donde recibías avisos.'),
  t('Las valoraciones que te han hecho (las medias se recalculan).'),
]);
export const QUE_SE_ANONIMIZA: readonly string[] = porIdioma(() => [
  t('Los mensajes que enviaste (las imágenes se borran) y las valoraciones que escribiste se quedan, pero firmados como «Usuario eliminado».'),
  t('Tus estancias pasadas siguen en el historial de la otra persona, sin tu nombre. Las futuras se cancelan y se le avisa.'),
  t('Los eventos que propusiste y ya están publicados siguen, sin tu nombre.'),
]);
// Resto de textos de la pantalla de baja (y el aviso que repite Privacidad).
export const TEXTOS_BAJA = porIdioma(() => ({
  antesDeBorrar: t('Si tienes una estancia en curso, podrás borrar la cuenta cuando termine. Si quieres guardar una copia, descarga antes tus datos.'),
  queSeConserva: t('Por obligación legal se guardan bloqueados, sin usarse para nada más, el registro de acciones de la administración y las denuncias que otros hicieron sobre ti.'),
  avisoIrreversible: t('No se puede deshacer: no podrás recuperar la cuenta ni sus datos.'),
  entiendo: t('Entiendo que mi cuenta y mis datos se borrarán para siempre.'),
}));

export function validarBaja({ password, entiendo }: { password: string; entiendo: boolean }): string | null {
  if (!password) return t('Escribe tu contraseña para confirmar.');
  if (!entiendo) return t('Marca la casilla para confirmar que entiendes que no se puede deshacer.');
  return null;
}

// nginx limita esta ruta como el login (F1.07) y responde 429 sin el JSON de la API.
export const DEMASIADOS_INTENTOS_BAJA = 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.'; // i18n-ignorar
export function mensajeErrorBaja(error: unknown): string {
  const e = error as ConCodigo;
  if (e?.status === 429) return t('Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.');
  return e?.message || t('No se pudo borrar la cuenta. Inténtalo más tarde.');
}

// Mensaje tras borrar (200 deleted: true) o tras dejarlo en marcha (202 deleted: false).
export function despedidaBaja(respuesta: { deleted?: boolean; message?: string } | null | undefined): string {
  if (respuesta?.message) return respuesta.message;
  return respuesta?.deleted === false
    ? t('Hemos recibido tu solicitud: terminaremos de borrar tu cuenta en unos minutos.')
    : t('Tu cuenta y tus datos se han borrado.');
}

// ── Descargar mis datos (F8.05) ──────────────────────────────────────────────────────────────
export const TEXTOS_EXPORTACION = porIdioma(() => ({
  texto: t('Una copia de tus datos en un fichero JSON: perfil, alojamientos, estancias, mensajes, publicaciones, valoraciones y demás. De otros usuarios solo aparece su nombre. Puedes pedirla una vez por hora.'),
  lista: t('Guarda el fichero en un lugar seguro: contiene tus datos personales.'),
}));

// Mismo formato de nombre que la API (Content-Disposition), con la fecha local del teléfono.
export function nombreExportacion(fecha = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `doctorlodgment-mis-datos-${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}.json`;
}

// Nombre del fichero de la cabecera Content-Disposition (si viene y es seguro); si no, el de la fecha.
export function nombreDeCabecera(cabecera: string | null | undefined, fecha = new Date()): string {
  const m = /filename="?([^";]+)"?/i.exec(cabecera ?? '');
  const nombre = m?.[1]?.trim() ?? '';
  return /^[\w.-]+\.json$/.test(nombre) ? nombre : nombreExportacion(fecha);
}

// 429 EXPORTACION_DEMASIADO_PRONTO trae el tiempo de espera en el mensaje de la API.
export function mensajeErrorExportacion(error: unknown): string {
  return (error as ConCodigo)?.message || t('No se pudieron descargar tus datos. Inténtalo más tarde.');
}

// ── Cuentas borradas (F8.04) ─────────────────────────────────────────────────────────────────
// La API las manda como { name: 'Usuario eliminado', cuentaBorrada: true } (en las estancias, con
// _id null). No se enlaza a su perfil, no se le puede escribir y no se denuncia ni se bloquea.
export const USUARIO_ELIMINADO = 'Usuario eliminado'; // i18n-ignorar (nombre que manda la API)
// Nombre para mostrar de una cuenta borrada, en el idioma de la app.
export const textoUsuarioEliminado = (): string => t('Usuario eliminado');
export const esCuentaBorrada = (usuario: unknown): boolean =>
  Boolean(usuario && typeof usuario === 'object' && (usuario as { cuentaBorrada?: unknown }).cuentaBorrada);
// ¿Se puede abrir su perfil? Hace falta id y que no sea una cuenta borrada.
export const tienePerfil = (usuario: { _id?: unknown } | null | undefined): boolean =>
  Boolean(usuario?._id) && !esCuentaBorrada(usuario);
// Texto en español (clave); en pantalla usar `textoChatCuentaBorrada()` (traducido, F9.11).
export const CHAT_CUENTA_BORRADA = 'Esta persona borró su cuenta: no se le pueden enviar mensajes.'; // i18n-ignorar
export const textoChatCuentaBorrada = (): string => t('Esta persona borró su cuenta: no se le pueden enviar mensajes.');
