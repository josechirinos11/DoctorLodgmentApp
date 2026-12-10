// Catálogo de especialidades (F1.01): GET /specialties, público, solo las activas y en orden.
// Los usuarios (y más adelante eventos y grupos) guardan el `code`, nunca el nombre.
export type Especialidad = {
  code: string;
  name: { es: string; en: string };
  order: number;
};
