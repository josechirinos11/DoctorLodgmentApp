// Términos de uso y política de privacidad (API F8.03, ROUTES sección 42) y baja/exportación
// (F8.04/F8.05, secciones 43-44).

export type ClaveDocumentoLegal = 'terms' | 'privacy';

// GET /legal (pública): versión vigente y URL de cada documento que se acepta y de las demás páginas.
export type DocumentoLegal = { title: string; version: string | null; updatedAt?: string; url: string };
export type InfoLegal = {
  documents: Record<ClaveDocumentoLegal, DocumentoLegal>;
  links: { legalNotice: string; cookies: string; communityRules: string };
};

// Lo que se envía al aceptar (registro y POST /legal/accept): las versiones mostradas.
export type VersionesLegales = { terms: string; privacy: string };

// `legal` del perfil (GET /auth/profile, POST /auth/register) y de POST /legal/accept.
export type EstadoDocumentoLegal = {
  currentVersion: string;
  acceptedVersion: string | null;
  acceptedAt: string | null;
  pending: boolean;
  url: string;
};
export type EstadoLegal = { pending: boolean; documents: Record<ClaveDocumentoLegal, EstadoDocumentoLegal> };

// DELETE /users/me: 200 { deleted: true } o 202 { deleted: false } (la termina una tarea de la API).
export type RespuestaBaja = { deleted: boolean; message?: string };
