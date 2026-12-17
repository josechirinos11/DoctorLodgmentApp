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
