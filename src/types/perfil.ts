import type { AlojamientoPerfil } from './alojamiento';
import type { EstadoBloqueo } from './moderacion';
import type { ResumenReferencias } from './referencia';
import type { UsuarioPublico } from './usuario';

// Seguir a otros médicos (F5.01): `seguimiento` de GET /profiles/:id y respuesta de
// POST|DELETE /profiles/:id/follow. Contadores del médico, contados como los ve quien mira.
export type Seguimiento = {
  // Lo sigo yo.
  following: boolean;
  // Me sigue.
  followsYou: boolean;
  followersCount: number;
  followingCount: number;
};

// Perfil público de otro usuario: GET /profiles/:id.
export type PerfilPublico = {
  usuario: UsuarioPublico;
  referencias: ResumenReferencias;
  alojamientos: AlojamientoPerfil[];
  seguimiento?: Seguimiento;
  // F7.01: si lo he bloqueado (sigo viendo su perfil para desbloquearlo; seguir, chat y sus listas dan 404).
  bloqueo?: EstadoBloqueo;
};

// Directorio de médicos: GET /profiles?q=&specialty=&country=&page= (F1.02). Solo verificados,
// 20 por página y ordenados por nombre. No dice si ya los sigo.
export type FiltrosMedicos = { q?: string; specialty?: string; country?: string; page?: number };
export type PaginaMedicos = { resultados: UsuarioPublico[]; total: number; pagina: number; paginas: number };

// Fila de GET /profiles/:id/followers|following (F5.01): `following` = lo sigo yo.
export type MedicoSeguimiento = Pick<
  UsuarioPublico,
  '_id' | 'name' | 'lastName' | 'profileImage' | 'specialties' | 'city' | 'country' | 'workplace' | 'isActive'
> & { followingSince: string; following: boolean };
export type PaginaSeguimiento = { resultados: MedicoSeguimiento[]; total: number; pagina: number; paginas: number };
