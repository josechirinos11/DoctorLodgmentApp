// Grupos por especialidad (F5.04, models/group.model.js; ROUTES_DESCRIPTION.txt sección 31).
// Uno por especialidad del catálogo; los usuarios no crean grupos (kind 'usuarios' y visibility
// 'privado' están preparados en la API, sin usar).

export type TipoGrupo = 'especialidad' | 'usuarios';
export type VisibilidadGrupo = 'publico' | 'privado';
export type NombreGrupo = { es: string; en: string };

// Lo que acompaña a una publicación (`group` de la sección 29).
export type GrupoResumen = {
  _id: string;
  kind: TipoGrupo;
  specialty: string; // código del catálogo
  name: NombreGrupo;
};

// GET /groups y GET /groups/:id.
export type Grupo = GrupoResumen & {
  description: string;
  visibility: VisibilidadGrupo;
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  // Calculados para el que mira.
  membersCount: number;
  member: boolean;
  memberSince: string | null;
  suggested: boolean;
};

export type PaginaGrupos = { resultados: Grupo[]; total: number; pagina: number; paginas: number };

// Filtros de GET /groups (F5.13): q (nombre, sin tildes), specialty (código), mine (solo los míos).
export type FiltrosGrupos = { q?: string; specialty?: string; mine?: 'true'; page?: number };

// POST|DELETE /groups/:id/membership.
export type RespuestaMembresia = { member: boolean; membersCount: number };

// Fila de GET /groups/:id/members (los últimos en unirse primero).
export type MiembroGrupo = {
  _id: string;
  name: string;
  lastName: string;
  profileImage: string;
  specialties: string[];
  city: string;
  country: string;
  workplace: string;
  isActive: boolean;
  memberSince: string;
};
export type PaginaMiembrosGrupo = { resultados: MiembroGrupo[]; total: number; pagina: number; paginas: number };
