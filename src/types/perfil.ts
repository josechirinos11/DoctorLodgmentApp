import type { AlojamientoPerfil } from './alojamiento';
import type { ResumenReferencias } from './referencia';
import type { UsuarioPublico } from './usuario';

// Perfil público de otro usuario: GET /profiles/:id.
export type PerfilPublico = {
  usuario: UsuarioPublico;
  referencias: ResumenReferencias;
  alojamientos: AlojamientoPerfil[];
};
