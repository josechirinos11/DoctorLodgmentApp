import type { UsuarioPublico } from './usuario';

// Bloqueos (F7.01) y denuncias (F7.02). ROUTES_DESCRIPTION secciones 37 y 38.

export type TipoObjetivoDenuncia = 'user' | 'listing' | 'post' | 'comment' | 'message' | 'event' | 'reference';

// `bloqueo` de GET /profiles/:id: si el visor ha bloqueado a ese usuario (si es al revés, la API da 404).
export type EstadoBloqueo = { blocked: boolean };

// POST /blocks/:userId y DELETE /blocks/:userId (idempotentes).
export type RespuestaBloqueo = { blocked: boolean; blockedAt?: string };

// Un usuario de GET /blocks (los que he bloqueado, los últimos primero).
export type UsuarioBloqueado = Pick<
  UsuarioPublico,
  '_id' | 'name' | 'lastName' | 'profileImage' | 'specialties' | 'city' | 'country' | 'workplace' | 'isActive'
> & { blockedAt: string };

export type PaginaBloqueados = { resultados: UsuarioBloqueado[]; total: number; pagina: number; paginas: number };

// GET /reports/options.
export type RespuestaOpcionesDenuncia = { tipos: string[]; motivos: string[]; maxComentario: number; minComentarioOtro: number };

// POST /reports → 201 (respuesta neutra: solo la denuncia propia).
export type RespuestaDenuncia = {
  report: { _id: string; target: { kind: string; id: string }; reason: string; comment?: string; status: string; createdAt: string };
  blocked: boolean;
};
