// Verificación de la colegiación (F1.14): criterios y textos, los mismos que la web
// (DoctorLodgmentFrontend, src/logica/verificacion.js, F1.09) y la API (F1.03,
// verificationRequest.model.js y subidaImagen.middleware.js). Lógica pura (solo importa tipos):
// se prueba con `npm test` en Node.

import type { DatosColegiacion, DocumentoVerificacion, EstadoSolicitud, TipoDocumento } from '../types/verificacion';
import type { EstadoColegiacion } from './perfil';

// Tipos de documento de la API, en el orden en que se piden.
export const DOCUMENTOS: { kind: TipoDocumento; nombre: string; opcional?: boolean }[] = [
  { kind: 'degree', nombre: 'Título de Medicina' },
  { kind: 'license_certificate', nombre: 'Certificado de colegiación' },
  { kind: 'id_document', nombre: 'Documento de identidad', opcional: true },
];
// Para enviar hace falta al menos uno de estos (DOCUMENTOS_OBLIGATORIOS de la API).
export const DOCUMENTOS_OBLIGATORIOS: TipoDocumento[] = ['degree', 'license_certificate'];
export const nombreDocumento = (kind: string): string => DOCUMENTOS.find((d) => d.kind === kind)?.nombre ?? 'Documento';

// Estados de una solicitud (VerificationRequest.status), como en la web.
export const ESTADOS_SOLICITUD: Record<EstadoSolicitud, string> = {
  borrador: 'Borrador',
  pendiente: 'En revisión',
  verificado: 'Aprobada',
  rechazado: 'Rechazada',
  anulada: 'Anulada',
};

// Archivos admitidos: imágenes (van por useSubidaImagen('documento')) o PDF, 10 MB cada uno.
export const TIPO_PDF = 'application/pdf';
export const MAX_BYTES_DOCUMENTO = 10 * 1024 * 1024;
export const MENSAJE_FORMATO_DOCUMENTO = 'Formato no admitido: usa PDF, JPEG, PNG, WebP o HEIC.';
export const MENSAJE_TAMANO_DOCUMENTO = 'El documento supera 10 MB: elige uno más pequeño o escanéalo con menos resolución.';
export const MENSAJE_SUBIDA_DOCUMENTO = 'No se pudo subir el documento. Inténtalo de nuevo.';
export const MENSAJE_SOLO_PDF = 'Elige un archivo PDF. Para una foto, usa «Hacer una foto» o «Galería».';

// PDF elegido con el selector de archivos (expo-document-picker): null si se puede subir.
export function validarPdf(archivo: { mimeType?: string | null; name?: string | null; size?: number | null } | null): string | null {
  if (!archivo) return 'Elige un documento.';
  const tipo = String(archivo.mimeType ?? '').toLowerCase();
  const esPdf = tipo === TIPO_PDF || ((!tipo || tipo === 'application/octet-stream') && /\.pdf$/i.test(String(archivo.name ?? '')));
  if (!esPdf) return MENSAJE_SOLO_PDF;
  if (typeof archivo.size === 'number' && archivo.size > MAX_BYTES_DOCUMENTO) return MENSAJE_TAMANO_DOCUMENTO;
  return null;
}

// Nombre con el que se sube el PDF (siempre con extensión .pdf).
export function nombrePdf(nombre?: string | null): string {
  const base = String(nombre || '').split(/[/\\]/).pop()?.replace(/\.pdf$/i, '').trim() || 'documento';
  return `${base}.pdf`;
}

type ConDocumentos = { documents?: DocumentoVerificacion[] } | null | undefined;

// Documentos que siguen existiendo (los borrados por la política de conservación quedan como registro).
export const documentosVigentes = (solicitud: ConDocumentos): DocumentoVerificacion[] =>
  (solicitud?.documents ?? []).filter((d) => !d.deleted);
export const documentoDe = (solicitud: ConDocumentos, kind: TipoDocumento): DocumentoVerificacion | null =>
  documentosVigentes(solicitud).find((d) => d.kind === kind) ?? null;

type Colegiacion = Partial<Record<keyof DatosColegiacion, string | null | undefined>>;

// Colegiación que se envía con la solicitud (recortada).
export const colegiacion = (datos: Colegiacion | null | undefined = {}): DatosColegiacion => ({
  licenseCountry: String(datos?.licenseCountry ?? '').trim(),
  licenseBody: String(datos?.licenseBody ?? '').trim(),
  licenseNumber: String(datos?.licenseNumber ?? '').trim(),
});

// Qué falta para poder enviar la solicitud (null si nada). Mismo criterio que POST /verification.
export function faltaParaEnviar(solicitud: ConDocumentos, datos: Colegiacion = {}): string | null {
  if (!documentosVigentes(solicitud).some((d) => DOCUMENTOS_OBLIGATORIOS.includes(d.kind))) {
    return 'Sube tu título de Medicina o tu certificado de colegiación.';
  }
  const c = colegiacion(datos);
  if (!c.licenseNumber || !c.licenseBody) return 'Indica tu número de colegiado y el colegio u organismo.';
  return null;
}

// ¿Se pueden subir documentos y enviar? Solo si la cuenta no está verificada y no hay una
// solicitud en revisión (la API respondería 409).
export const puedeEditarSolicitud = (
  datos: { isActive?: boolean; actual?: { status?: string } | null } | null | undefined,
): boolean => Boolean(datos) && !datos?.isActive && datos?.actual?.status !== 'pendiente';

// «512 KB», «1,4 MB».
export function tamano(bytes?: number | null): string {
  if (!bytes || !(bytes > 0)) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

// «PDF · 1,4 MB»
export const describirDocumento = (d: Pick<DocumentoVerificacion, 'format' | 'bytes'>): string =>
  [d.format === 'pdf' ? 'PDF' : 'Imagen', tamano(d.bytes)].filter(Boolean).join(' · ');

// «3 dic 2026, 10:42» en la hora del teléfono. Sin Intl (Hermes no siempre lo trae completo).
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const dos = (n: number) => String(n).padStart(2, '0');
export function fechaHora(iso?: string | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  return `${f.getDate()} ${MESES[f.getMonth()]} ${f.getFullYear()}, ${dos(f.getHours())}:${dos(f.getMinutes())}`;
}

type ErrorConEstado = { name?: string; message?: string; status?: number; code?: string };

// Copia de ERROR_GENERICO de services/errores.ts (aquí no se importa nada en tiempo de ejecución).
const SIN_MENSAJE_API = 'No se pudo completar la acción.';
const mensajeApi = (e: ErrorConEstado) => (e.message && e.message !== SIN_MENSAJE_API ? e.message : '');

// Texto cuando falla la subida de un documento (ErrorApi de los servicios u otro error).
export function mensajeSubidaDocumento(error: unknown): string {
  const e = (error ?? {}) as ErrorConEstado;
  if (e.name !== 'ErrorApi') return MENSAJE_SUBIDA_DOCUMENTO;
  if (e.status === 413) return MENSAJE_TAMANO_DOCUMENTO;
  if (e.status === 400) return mensajeApi(e) || MENSAJE_FORMATO_DOCUMENTO;
  return e.message || MENSAJE_SUBIDA_DOCUMENTO;
}

// Texto cuando no se puede abrir un documento.
export function mensajeEnlace(error: unknown): string {
  const e = (error ?? {}) as ErrorConEstado;
  if (e.name === 'ErrorApi' && e.status === 410) return 'Este documento ya se borró (los documentos se conservan un tiempo limitado).';
  if (e.name === 'ErrorApi' && e.message) return e.message;
  return 'No se pudo abrir el documento. Inténtalo de nuevo.';
}

// Para las acciones que exigen la colegiación verificada (publicar alojamientos, solicitar
// estancias; la API responde 403 NO_VERIFICADO): por qué no están disponibles y qué hacer.
// null si la cuenta está verificada.
export function textoNoVerificado(estado: EstadoColegiacion, accion = 'usar esta función'): string | null {
  const base = `Para ${accion} necesitas tener tu colegiación verificada.`;
  switch (estado) {
    case 'verificado':
      return null;
    case 'pendiente':
      return `${base} Tu solicitud está en revisión: te avisaremos por correo.`;
    case 'rechazado':
      return `${base} Tu solicitud fue rechazada: revisa el motivo y envía una nueva.`;
    default:
      return `${base} Envía tu título o tu certificado de colegiación para que lo revisemos.`;
  }
}
