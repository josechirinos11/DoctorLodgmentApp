import type {
  PaginaBloqueados, RespuestaBloqueo, RespuestaDenuncia, RespuestaOpcionesDenuncia,
} from '../types';
import type { DatosDenuncia } from '../utils/moderacion';
import { pedir } from './peticion';
import { api } from './sesion';

// Bloquear usuarios (F7.01) y denunciar contenidos (F7.02); ROUTES_DESCRIPTION secciones 37 y 38.
// Ojo: el «bloqueo» de fechas del calendario de un alojamiento (F2.04) es otra cosa (alojamientos.ts).

const ruta = (id: string) => `/blocks/${encodeURIComponent(id)}`;

export const moderacionService = {
  // Idempotentes; los efectos son para los dos (dejan de seguirse, sin chat, se ocultan sus cosas).
  bloquear: (id: string) => pedir(api.post<RespuestaBloqueo>(ruta(id))),
  desbloquear: (id: string) => pedir(api.delete<RespuestaBloqueo>(ruta(id))),
  // Los que he bloqueado, 20 por página, los últimos primero.
  bloqueados: (page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaBloqueados>('/blocks', { params: page > 1 ? { page } : {}, signal })),

  opcionesDenuncia: (signal?: AbortSignal) => pedir(api.get<RespuestaOpcionesDenuncia>('/reports/options', { signal })),
  // { targetKind, targetId, reason, comment?, block? } → { report, blocked }. Respuesta neutra.
  denunciar: (datos: DatosDenuncia) => pedir(api.post<RespuestaDenuncia>('/reports', datos)),
};

// ── Aviso entre pantallas al bloquear ─────────────────────────────────────────────────────────
// La API no avisa por Socket.IO: cada lista montada (feed, grupo, comentarios, conversaciones…) se
// suscribe y quita al momento lo de esa persona, aunque no tenga el foco.
type Oyente = (usuarioId: string) => void;
const oyentes = new Set<Oyente>();

export function avisarBloqueo(usuarioId: string) {
  if (!usuarioId) return;
  for (const fn of [...oyentes]) fn(usuarioId);
}

// Devuelve la función para dejar de escuchar.
export function alBloquearUsuario(fn: Oyente): () => void {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}
