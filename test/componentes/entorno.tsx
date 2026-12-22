// Utilidades de las pruebas de componentes (como test/componentes/entorno.jsx de la web).
//
//   const api = simularApi({
//     'GET /auth/profile': usuario,                       // 200 con ese cuerpo
//     'POST /auth/login': respuesta(401, { message: '…' }), // otro estado
//     'GET /stays': (p) => ({ ... p.params ... }),         // función (puede ser async)
//     'GET /profiles/:id': perfil,                          // `:x` = cualquier segmento
//     'POST /auth/logout': SIN_RED,                         // fallo de red
//   });
//   await montar(<Pantalla />, { usuario, api, parametros: { id: '…' } });
//   api.de('POST', '/auth/login')  → peticiones hechas a esa ruta
//   api.noSimuladas               → rutas pedidas sin simular (responden 404 «No simulada»)
//
// La API se simula con un adaptador de axios (no hay red): pasan por él tanto el cliente `api`
// de sesion.ts (con sus interceptores reales de token y 401) como `anularEnServidor`.
import { render, waitFor } from '@testing-library/react-native';
import axios, { AxiosError, type AxiosAdapter, type AxiosResponse } from 'axios';
import React from 'react';

import { API_URL } from '../../src/config/entorno';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { api as cliente } from '../../src/services/sesion';
import type { Usuario } from '../../src/types';

export type Peticion = {
  metodo: string;
  ruta: string;
  params: Record<string, unknown>;
  datos: unknown;
  // Cabecera Authorization con la que salió la petición (o undefined).
  autorizacion: string | undefined;
  // Cabecera X-Request-Id (F9.10: solo con la captura de errores activa).
  idPeticion: string | undefined;
};

const MARCA = Symbol('respuesta');
type Respuesta = { [MARCA]: true; status: number; cuerpo: unknown };
type Resultado = unknown;
type Manejador = Resultado | ((peticion: Peticion) => Resultado | Promise<Resultado>);

export const respuesta = (status: number, cuerpo: unknown = {}): Respuesta => ({ [MARCA]: true, status, cuerpo });
// Simula que no hay conexión (axios sin respuesta).
export const SIN_RED = Symbol('sin red');

const esRespuesta = (r: unknown): r is Respuesta => typeof r === 'object' && r !== null && MARCA in r;

function patron(clave: string): RegExp {
  const escapada = clave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z]\w*/g, '[^/]+');
  return new RegExp(`^${escapada}$`);
}

export function simularApi(rutas: Record<string, Manejador>) {
  const peticiones: Peticion[] = [];
  const noSimuladas: string[] = [];
  const claves = Object.keys(rutas).map((clave) => ({ clave, regex: patron(clave) }));

  const adaptador: AxiosAdapter = async (config) => {
    const metodo = (config.method ?? 'get').toUpperCase();
    let ruta = config.url ?? '';
    if (ruta.startsWith(API_URL)) ruta = ruta.slice(API_URL.length);
    ruta = ruta.split('?')[0];
    let datos: unknown = config.data;
    if (typeof datos === 'string') {
      try { datos = JSON.parse(datos); } catch { /* texto tal cual */ }
    }
    const cabeceras = (config.headers ?? {}) as Record<string, unknown>;
    const peticion: Peticion = {
      metodo,
      ruta,
      params: (config.params ?? {}) as Record<string, unknown>,
      datos,
      autorizacion: (cabeceras.Authorization as string | undefined) ?? undefined,
      idPeticion: (cabeceras['X-Request-Id'] as string | undefined) ?? undefined,
    };
    peticiones.push(peticion);

    const clave = `${metodo} ${ruta}`;
    const encontrada = claves.find((c) => c.regex.test(clave));
    let resultado: Resultado;
    if (!encontrada) {
      noSimuladas.push(clave);
      resultado = respuesta(404, { message: 'No simulada' });
    } else {
      const manejador = rutas[encontrada.clave];
      resultado = typeof manejador === 'function' ? await manejador(peticion) : manejador;
    }
    if (resultado === SIN_RED) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);

    const { status, cuerpo } = esRespuesta(resultado) ? resultado : { status: 200, cuerpo: resultado };
    const res: AxiosResponse = { data: cuerpo, status, statusText: String(status), headers: {}, config, request: {} };
    if (status >= 200 && status < 300) return res;
    throw new AxiosError(`Request failed with status code ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, res);
  };

  cliente.defaults.adapter = adaptador;
  axios.defaults.adapter = adaptador;

  return {
    peticiones,
    noSimuladas,
    de: (metodo: string, ruta: string) => peticiones.filter((p) => p.metodo === metodo && p.ruta === ruta),
  };
}

export type ApiSimulada = ReturnType<typeof simularApi>;

// Navegación simulada (preparar.tsx): `router.push/replace/back...` son jest.fn.
export const router = jest.requireMock('expo-router').router as {
  push: jest.Mock; replace: jest.Mock; navigate: jest.Mock; back: jest.Mock; canGoBack: jest.Mock;
};

export function fijarParametros(parametros: Record<string, string>) {
  jest.requireMock('expo-router').__estado.parametros = parametros;
}

// Almacén seguro simulado (Map en memoria).
export const almacenSeguro = (): Map<string, string> => jest.requireMock('expo-secure-store').__almacen;
export const CLAVE_TOKEN = 'doctorlodgment.token';

// Usuario de ejemplo con sesión (médico verificado, email confirmado, términos aceptados).
export function usuarioDePrueba(cambios: Partial<Usuario> = {}): Usuario {
  return {
    _id: '64b000000000000000000001',
    email: 'lucia@ejemplo.test',
    name: 'Lucía',
    lastName: 'Prueba',
    address: '',
    phone: '',
    city: 'Valencia',
    country: 'España',
    idNumber: '',
    isActive: true,
    role: 'user',
    gallery: [],
    profileImage: '',
    titleMedicineImage: '',
    verificationStatus: 'verificado',
    verificationNote: '',
    specialties: [],
    bio: '',
    languages: [],
    workplace: '',
    licenseCountry: '',
    licenseBody: '',
    licenseNumber: '',
    emailVerifiedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...cambios,
  };
}

// La app solo pinta las pantallas cuando la sesión ya se ha comprobado (app/index.tsx): aquí igual.
function TrasCargarSesion({ children }: { children: React.ReactNode }) {
  const { isLoading, user } = useAuth();
  const [lista, setLista] = React.useState(false);
  React.useEffect(() => { if (!isLoading) setLista(true); }, [isLoading, user]);
  return lista ? <>{children}</> : null;
}

// Monta una pantalla dentro de la sesión REAL (AuthProvider). Con `usuario`, deja un token en el
// almacén seguro y simula GET /auth/profile con ese usuario (si la prueba no lo simula ya); la
// pantalla se pinta cuando la sesión ya está cargada (como en la app).
export async function montar(
  ui: React.ReactElement,
  { usuario, rutas = {}, parametros }: { usuario?: Usuario | null; rutas?: Record<string, Manejador>; parametros?: Record<string, string> } = {},
) {
  if (parametros) fijarParametros(parametros);
  if (usuario) almacenSeguro().set(CLAVE_TOKEN, 'token-de-prueba');
  const api = simularApi(usuario && !('GET /auth/profile' in rutas) ? { 'GET /auth/profile': usuario, ...rutas } : rutas);
  const resultado = await render(<AuthProvider><TrasCargarSesion>{ui}</TrasCargarSesion></AuthProvider>);
  // El primer pintado de un fichero carga muchos módulos: margen amplio.
  await waitFor(() => expect(resultado.toJSON()).not.toBeNull(), { timeout: 5000 });
  return { ...resultado, api };
}
