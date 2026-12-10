import type { AccionEstancia, Estancia, EstanciaConDatos, RolEstancia, SolicitudEstancia } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Estancias (/stays). Las fechas se envían como AAAA-MM-DD (ver utils/fechas.ts).

export const estanciasService = {
  // 403 NO_VERIFICADO sin título verificado; 409 si ya hay una solicitud pendiente.
  solicitar: (datos: SolicitudEstancia) => pedir(api.post<Estancia>('/stays', datos)),

  // Como huésped (por defecto) o como anfitrión; las 200 más recientes por llegada.
  mias: (rol: RolEstancia = 'guest', signal?: AbortSignal) =>
    pedir(api.get<EstanciaConDatos[]>('/stays', { params: { role: rol }, signal })),

  actuar: (id: string, accion: AccionEstancia) =>
    pedir(api.patch<EstanciaConDatos>(`/stays/${id}`, { action: accion })),
};
