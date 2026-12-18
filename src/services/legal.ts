import type { EstadoLegal, InfoLegal, VersionesLegales } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Términos de uso y política de privacidad (API F8.03, ROUTES sección 42).

export const legalService = {
  // Pública: versiones vigentes y URLs de las páginas legales (las necesita el registro).
  info: (signal?: AbortSignal) => pedir(api.get<InfoLegal>('/legal', { signal })),

  // Con sesión: acepta las versiones vigentes → { legal } (el estado nuevo, sin pendientes).
  // 400 ACEPTACION_LEGAL_REQUERIDA, 409 VERSION_LEGAL_DESACTUALIZADA (han cambiado: recargar /legal).
  aceptar: (versiones: VersionesLegales) => pedir(api.post<{ legal: EstadoLegal }>('/legal/accept', versiones)),
};
