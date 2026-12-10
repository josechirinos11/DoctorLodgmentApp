// Verificación de la colegiación (F1.03, API: models/verificationRequest.model.js y
// services/verificacion.service.js). Los documentos son privados: la API nunca envía su URL ni su
// publicId; se ven pidiendo un enlace firmado que caduca (GET /verification/documents/:id/link).

import type { CampoColegiacion, EstadoVerificacion } from './usuario';

export type TipoDocumento = 'degree' | 'license_certificate' | 'id_document';

// borrador → pendiente → verificado | rechazado; 'anulada' = sustituida sin decidirse.
export type EstadoSolicitud = 'borrador' | 'pendiente' | 'verificado' | 'rechazado' | 'anulada';

export type DocumentoVerificacion = {
  _id: string;
  kind: TipoDocumento;
  format: 'imagen' | 'pdf';
  bytes?: number;
  uploadedAt?: string;
  // Borrado por la política de conservación: queda el registro, pero ya no se puede ver.
  deleted: boolean;
  // Título antiguo con URL pública (anterior a F1.03).
  publico: boolean;
};

export type SolicitudVerificacion = {
  _id: string;
  user: string;
  status: EstadoSolicitud;
  documents: DocumentoVerificacion[];
  // Copia de la colegiación del perfil en el momento del envío.
  licenseCountry: string;
  licenseBody: string;
  licenseNumber: string;
  submittedAt?: string;
  // Nota de la decisión (obligatoria al rechazar).
  note: string;
  reviewedAt?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
};

// GET /verification: estado de la cuenta, la solicitud abierta (borrador o pendiente) y las cerradas.
export type EstadoVerificacionCuenta = {
  verificationStatus: EstadoVerificacion;
  verificationNote: string;
  isActive: boolean;
  actual: SolicitudVerificacion | null;
  historial: SolicitudVerificacion[];
};

// Enlace temporal para ver un documento (no se guarda: caduca en unos minutos).
export type EnlaceDocumento = {
  url: string;
  // null: título antiguo con URL pública, no caduca.
  expiresAt: string | null;
  publico: boolean;
};

// Cuerpo de POST /verification (se guarda también en el perfil).
export type DatosColegiacion = Record<CampoColegiacion, string>;
