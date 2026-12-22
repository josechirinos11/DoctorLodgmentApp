// Servicios por dominio (src/services/*): ruta, método, parámetros y cuerpo que mandan a la API,
// y errores convertidos en ErrorApi con el `code` de la API.
import { alojamientosService } from '../../src/services/alojamientos';
import { authService } from '../../src/services/auth';
import { ErrorApi } from '../../src/services/errores';
import { estanciasService } from '../../src/services/estancias';
import { notificacionesService } from '../../src/services/notificaciones';
import { perfilesService } from '../../src/services/perfiles';
import { almacenToken } from '../../src/services/sesion';
import { respuesta, simularApi } from './entorno';

beforeEach(async () => {
  await almacenToken.guardar('tok-1');
});

describe('authService', () => {
  test('cambiarContrasena manda la actual y la nueva y devuelve el token nuevo', async () => {
    const api = simularApi({ 'POST /auth/change-password': { message: 'ok', token: 'tok-2' } });
    expect(await authService.cambiarContrasena('vieja12', 'nueva123')).toEqual({ message: 'ok', token: 'tok-2' });
    expect(api.de('POST', '/auth/change-password')[0].datos).toEqual({ currentPassword: 'vieja12', newPassword: 'nueva123' });
  });

  test('reenviarVerificacion: 429 sale como ErrorApi con su code', async () => {
    simularApi({ 'POST /auth/resend-verification': respuesta(429, { message: 'Espera un minuto', code: 'REENVIO_DEMASIADO_PRONTO' }) });
    const error = await authService.reenviarVerificacion().catch((e) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({ status: 429, code: 'REENVIO_DEMASIADO_PRONTO', message: 'Espera un minuto' });
  });
});

describe('alojamientosService', () => {
  test('buscar no manda los filtros vacíos', async () => {
    const api = simularApi({ 'GET /listings': { listings: [], total: 0, page: 1, pages: 0 } });
    await alojamientosService.buscar({ city: 'Valencia', country: '', guests: undefined, bbox: '1,2,3,4' } as never);
    expect(api.de('GET', '/listings')[0].params).toEqual({ city: 'Valencia', bbox: '1,2,3,4' });
  });

  test('calendario pide el rango indicado', async () => {
    const api = simularApi({ 'GET /listings/:id/calendar': { from: '2027-01-01', to: '2027-02-01', unavailable: [], unavailableDays: [] } });
    await alojamientosService.calendario('l1', '2027-01-01', '2027-02-01');
    const [p] = api.peticiones;
    expect(p.ruta).toBe('/listings/l1/calendar');
    expect(p.params).toEqual({ from: '2027-01-01', to: '2027-02-01' });
  });

  test('borrar con estancias pendientes: 409 ALOJAMIENTO_CON_ESTANCIAS', async () => {
    simularApi({ 'DELETE /listings/:id': respuesta(409, { message: 'Tiene estancias', code: 'ALOJAMIENTO_CON_ESTANCIAS' }) });
    await expect(alojamientosService.borrar('l1')).rejects.toMatchObject({ status: 409, code: 'ALOJAMIENTO_CON_ESTANCIAS' });
  });

  test('quitarFoto manda la URL en el cuerpo del DELETE', async () => {
    const api = simularApi({ 'DELETE /listings/:id/photos': { _id: 'l1', photos: [] } });
    await alojamientosService.quitarFoto('l1', 'https://x/a.jpg');
    expect(api.de('DELETE', '/listings/l1/photos')[0].datos).toEqual({ url: 'https://x/a.jpg' });
  });
});

describe('estanciasService', () => {
  test('mias pide el rol indicado (huésped por defecto)', async () => {
    const api = simularApi({ 'GET /stays': [] });
    await estanciasService.mias();
    await estanciasService.mias('host');
    expect(api.de('GET', '/stays').map((p) => p.params)).toEqual([{ role: 'guest' }, { role: 'host' }]);
  });

  test('actuar manda la acción con PATCH', async () => {
    const api = simularApi({ 'PATCH /stays/:id': { _id: 's1', status: 'cancelada', acciones: [] } });
    const r = await estanciasService.actuar('s1', 'cancelar');
    expect(r.status).toBe('cancelada');
    expect(api.de('PATCH', '/stays/s1')[0].datos).toEqual({ action: 'cancelar' });
  });

  test('un 409 de estado se puede distinguir por code', async () => {
    simularApi({ 'PATCH /stays/:id': respuesta(409, { message: 'Ya no se puede', code: 'ESTADO_INCOMPATIBLE' }) });
    await expect(estanciasService.actuar('s1', 'aceptar')).rejects.toMatchObject({ code: 'ESTADO_INCOMPATIBLE' });
  });
});

describe('notificacionesService', () => {
  test('listar: página y solo no leídas', async () => {
    const api = simularApi({ 'GET /notifications': { notificaciones: [], total: 0, pagina: 1, paginas: 0 } });
    await notificacionesService.listar(2);
    await notificacionesService.listar(1, { soloNoLeidas: true });
    expect(api.de('GET', '/notifications').map((p) => p.params)).toEqual([{ page: 2 }, { page: 1, unread: 1 }]);
  });

  test('marcarLeida codifica el id en la ruta', async () => {
    const api = simularApi({ 'POST /notifications/:id/read': { notificacion: {}, noLeidas: 0 } });
    await notificacionesService.marcarLeida('a/b');
    expect(api.peticiones[0].ruta).toBe('/notifications/a%2Fb/read');
  });
});

describe('perfilesService', () => {
  test('un perfil que no existe: 404 como ErrorApi', async () => {
    simularApi({ 'GET /profiles/:id': respuesta(404, { message: 'Perfil no encontrado' }) });
    await expect(perfilesService.ver('64b000000000000000000009')).rejects.toMatchObject({ status: 404, message: 'Perfil no encontrado' });
  });

  test('un 500 sin mensaje da el texto genérico del servidor', async () => {
    simularApi({ 'GET /profiles/:id': respuesta(500, '<html>') });
    await expect(perfilesService.ver('64b000000000000000000009')).rejects.toMatchObject({ status: 500, message: 'Error en el servidor. Inténtalo más tarde.' });
  });
});
