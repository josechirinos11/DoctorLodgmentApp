import type {
  DatosColegiacion, EnlaceDocumento, EstadoVerificacionCuenta, SolicitudVerificacion, TipoDocumento,
} from '../types';
import { type ArchivoLocal, type OpcionesSubida, configSubida, formularioConArchivo, pedir } from './peticion';
import { api } from './sesion';

// Verificación de la colegiación del propio médico (F1.03; pantalla en F1.14). Flujo:
// 1. Subir los documentos de uno en uno a un borrador (multipart: `file` + `kind`; PDF, JPEG, PNG,
//    WebP o HEIC, 10 MB). Otro del mismo tipo sustituye al anterior.
// 2. Enviar la solicitud con la colegiación (la API la guarda también en el perfil).
// 3. Un administrador la revisa en la web; el resultado llega por correo y en GET /verification.
// 409 si la solicitud ya está en revisión o la cuenta ya está verificada.

export const verificacionService = {
  estado: (signal?: AbortSignal) => pedir(api.get<EstadoVerificacionCuenta>('/verification', { signal })),

  // Devuelve el borrador con el documento añadido.
  subirDocumento: (kind: TipoDocumento, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<SolicitudVerificacion>('/verification/documents', formularioConArchivo(archivo, { kind }), configSubida(opciones))),

  // Solo en borrador. Devuelve el borrador sin el documento.
  quitarDocumento: (docId: string) => pedir(api.delete<SolicitudVerificacion>(`/verification/documents/${docId}`)),

  // Exige el título o el certificado, y el número de colegiado y el organismo. Devuelve la solicitud pendiente.
  enviar: (colegiacion: DatosColegiacion) => pedir(api.post<SolicitudVerificacion>('/verification', colegiacion)),

  // Enlace firmado temporal (no guardarlo). 410 si el documento ya se borró.
  enlaceDocumento: (docId: string) => pedir(api.get<EnlaceDocumento>(`/verification/documents/${docId}/link`)),
};
