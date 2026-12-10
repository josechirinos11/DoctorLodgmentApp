import type { UsuarioPublico } from './usuario';

// Referencias tras una estancia (models/reference.model.js): una por persona y estancia.

export const EXPERIENCIAS = ['positiva', 'neutral', 'negativa'] as const;
export type Experiencia = (typeof EXPERIENCIAS)[number];

export type ReferenciaDe<U> = {
  _id: string;
  stay: string;
  author: U;
  recipient: string;
  // Papel del autor en la estancia.
  authorRole: 'huesped' | 'anfitrion';
  experience: Experiencia;
  text: string;
  createdAt: string;
  updatedAt: string;
};

// POST /references.
export type Referencia = ReferenciaDe<string>;
// GET /references/user/:id (con los datos públicos del autor).
export type ReferenciaConAutor = ReferenciaDe<UsuarioPublico>;

export type ResumenReferencias = {
  total: number;
  positiva: number;
  neutral: number;
  negativa: number;
};

export type ReferenciasRecibidas = {
  resumen: ResumenReferencias;
  referencias: ReferenciaConAutor[];
};

// Solo de estancias aceptadas y terminadas; texto de 10 a 1000 caracteres.
export type NuevaReferencia = {
  stay: string;
  experience: Experiencia;
  text: string;
};
