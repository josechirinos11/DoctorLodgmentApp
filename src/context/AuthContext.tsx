import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/auth';
import { t } from '../i18n';
import { cuentaService } from '../services/cuenta';
import { destinoPendiente } from '../services/enlaces';
import { ErrorApi } from '../services/errores';
import { legalService } from '../services/legal';
import type { ArchivoLocal, OpcionesSubida } from '../services/peticion';
import { tomarTokenRegistrado } from '../services/push';
import { alFaltarEmailVerificado, alInvalidarSesion, almacenToken, describirError, esSesionInvalida } from '../services/sesion';
import { usuariosService } from '../services/usuarios';
import type { DatosPerfil, DatosRegistro, Usuario, VersionesLegales } from '../types';
import { despedidaBaja } from '../utils/legal';
import { esUrl } from '../utils/perfil';

// Sesión de la app. El token se guarda cifrado (ver services/sesion.ts) y el usuario solo
// en memoria: se pide siempre a /auth/profile. El token no lleva datos personales.
//
// Las llamadas a la API van por los servicios (services/auth.ts, services/usuarios.ts):
// los errores que se relanzan a las pantallas son ErrorApi (mensaje legible + código).
//
// Regla de los logs: nunca el objeto de error de axios (lleva la contraseña del login y
// el token en las cabeceras), nunca el token, nunca el email. Solo `describirError`.

type AuthContextType = {
  user: Usuario | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  // Hay sesión guardada pero no se pudo comprobar al arrancar (sin conexión, API caída o lenta): la
  // app muestra «Reintentar» en vez de mandar al login. El token se conserva.
  sinConexion: boolean;
  reintentarSesion: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (userData: DatosRegistro) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (userData: DatosPerfil) => Promise<void>;
  // Con useSubidaImagen('avatar'): elegirYSubir((archivo, opciones) => updateProfileImage(archivo, opciones)).
  updateProfileImage: (imagen: ArchivoLocal | string, opciones?: OpcionesSubida) => Promise<void>;
  // Quita la foto de perfil (F1.13) y recarga el usuario. Los errores se relanzan (ErrorApi).
  removeProfileImage: () => Promise<void>;
  // Galería («Mis fotos», F1.16). Con useSubidaImagen('galeria'):
  //   imagen.subir(archivo, (a, opciones) => addGalleryImage(a, opciones)).
  // Devuelve la galería nueva; 409 GALERIA_LLENA si ya hay 10. Los errores se relanzan (ErrorApi).
  addGalleryImage: (imagen: ArchivoLocal, opciones?: OpcionesSubida) => Promise<string[]>;
  // Borra una foto de la galería; ante 404 (ya borrada, p. ej. desde la web) recarga el perfil y relanza.
  removeGalleryImage: (url: string) => Promise<void>;
  // Vuelve a pedir el usuario a /auth/profile (p. ej. tras confirmar el email en la web).
  // Devuelve el usuario actualizado; los errores se relanzan (ErrorApi).
  refreshUser: () => Promise<Usuario | null>;
  // Cambia la contraseña (F1.15) y guarda el token nuevo: la sesión sigue abierta aquí y se
  // cierra en los demás dispositivos. Los errores se relanzan (ErrorApi).
  changePassword: (actual: string, nueva: string) => Promise<void>;
  // Acepta las versiones vigentes de los términos y la privacidad (F8.03/F8.07) y guarda el `legal`
  // nuevo en el usuario (deja de estar pendiente). 409 VERSION_LEGAL_DESACTUALIZADA si cambiaron.
  aceptarLegal: (versiones: VersionesLegales) => Promise<void>;
  // Borra la cuenta (F8.04/F8.07) con la contraseña. Tras 200/202 el token ya no vale: se olvida la
  // sesión local SIN llamar a /auth/logout (la API ya borró sus dispositivos de push) y se devuelve
  // el mensaje de despedida. Los errores se relanzan (ErrorApi) sin cerrar la sesión.
  borrarCuenta: (password: string) => Promise<string>;
};

// Tiempo máximo para comprobar la sesión guardada al arrancar.
const ESPERA_SESION_MS = 8000;

// Sin respuesta (sin conexión, tiempo agotado) o error del servidor: la sesión puede seguir siendo
// buena, así que no se manda al login.
function sinRespuestaValida(error: unknown): boolean {
  const status = error instanceof ErrorApi ? error.status : (error as { response?: { status?: number } })?.response?.status ?? 0;
  return status === 0 || status >= 500;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Usuario | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const [intentoSesion, setIntentoSesion] = useState(0);

  // Olvida la sesión en este dispositivo (el token ya se borró o se borra aquí).
  const olvidarSesion = useCallback(async () => {
    await almacenToken.borrar().catch(() => {});
    setUser(null);
    setIsAuthenticated(false);
  }, []);

  // Un 401 de sesión inválida en cualquier petición (token caducado, sesión cerrada en
  // otro sitio o contraseña restablecida) devuelve al login.
  useEffect(() => {
    alInvalidarSesion(() => {
      setUser(null);
      setIsAuthenticated(false);
      router.replace('/login');
    });
    // 403 EMAIL_NO_VERIFICADO (F1.05): el usuario cargado podía estar desfasado; así sale el
    // aviso de confirmar el email con el botón de reenviar.
    alFaltarEmailVerificado(() => setUser((u) => (u ? { ...u, emailVerifiedAt: null } : u)));
  }, []);

  // Al arrancar (y al pulsar «Reintentar»): si hay token guardado, se comprueba con el servidor.
  // Con un límite corto: con la API lenta no se deja al usuario mucho rato en «Cargando…».
  useEffect(() => {
    const cargar = async () => {
      const limite = new AbortController();
      const reloj = setTimeout(() => limite.abort(), ESPERA_SESION_MS);
      try {
        const token = await almacenToken.leer();
        if (!token) return;
        setUser(await authService.perfil(limite.signal));
        setIsAuthenticated(true);
        setSinConexion(false);
        // Con sesión, el enlace con el que se abrió la app (F10.03) ya muestra su pantalla.
        destinoPendiente.olvidar();
      } catch (error) {
        // Sesión inválida → se borra. Sin conexión o API caída (sin respuesta o 5xx) → se conserva y
        // se ofrece reintentar; no se entra con un token que no se ha podido comprobar.
        if (esSesionInvalida(error)) await olvidarSesion();
        else if (sinRespuestaValida(error)) setSinConexion(true);
        console.warn('Sesión: no se pudo restaurar:', describirError(error));
      } finally {
        clearTimeout(reloj);
        setIsLoading(false);
      }
    };
    cargar();
  }, [olvidarSesion, intentoSesion]);

  const reintentarSesion = useCallback(() => {
    setSinConexion(false);
    setIsLoading(true);
    setIntentoSesion((n) => n + 1);
  }, []);

  const entrarCon = async (token: string, perfil?: Usuario) => {
    await almacenToken.guardar(token);
    const datos = perfil ?? (await authService.perfil());
    setUser(datos);
    setIsAuthenticated(true);
    setSinConexion(false);
    // Enlace de la web abierto sin sesión (F10.03): tras entrar se va a su pantalla, con Inicio
    // debajo para poder volver.
    const destino = destinoPendiente.tomar();
    router.replace('/home');
    if (destino) router.push(destino as never);
  };

  const login = async (email: string, password: string) => {
    try {
      setIsLoading(true);
      // El autocompletado del teclado suele dejar un espacio al final del email.
      const { token } = await authService.login(email.trim(), password);
      await entrarCon(token);
    } catch (error) {
      console.warn('Login fallido:', describirError(error));
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (userData: DatosRegistro) => {
    try {
      setIsLoading(true);
      const { token, user: nuevo } = await authService.registro(userData);
      await entrarCon(token, nuevo);
    } catch (error) {
      console.warn('Registro fallido:', describirError(error));
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // Cerrar sesión: primero se borra todo en el dispositivo (aunque no haya conexión, la
  // sesión se acaba aquí) y luego se anula el token en el servidor por si alguien lo
  // hubiera copiado. Con el token va el de push de este dispositivo (F6.10) para que deje de
  // recibir avisos de esta cuenta.
  const logout = async () => {
    setIsLoading(true);
    const token = await almacenToken.leer().catch(() => null);
    const pushToken = tomarTokenRegistrado();
    destinoPendiente.olvidar();
    await olvidarSesion();
    setIsLoading(false);
    if (token) {
      authService.anularToken(token, pushToken).catch((error) => console.warn('Logout en servidor:', describirError(error)));
    }
  };

  const updateUserProfile = async (userData: DatosPerfil) => {
    try {
      setIsLoading(true);
      if (user) setUser(await usuariosService.editarPerfil(user._id, userData));
    } catch (error) {
      console.warn('Error al actualizar perfil:', describirError(error));
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfileImage = async (imagen: ArchivoLocal | string, opciones?: OpcionesSubida) => {
    try {
      setIsLoading(true);
      if (user) {
        const { profileImage } = await usuariosService.subirFotoPerfil(
          user._id,
          typeof imagen === 'string' ? { uri: imagen } : imagen,
          opciones,
        );
        setUser((prev) => (prev ? { ...prev, profileImage } : null));
      }
    } catch (error) {
      console.warn('Error al actualizar imagen de perfil:', describirError(error));
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // La API solo borra la URL que el usuario tiene guardada: si ya había cambiado (404, p. ej.
  // desde la web), se recarga el perfil igualmente para mostrar la actual.
  const removeProfileImage = async () => {
    if (!user || !esUrl(user.profileImage)) return;
    try {
      await usuariosService.quitarImagen(user._id, user.profileImage, 'profileImage');
      setUser(await authService.perfil());
    } catch (error) {
      console.warn('Error al quitar la imagen de perfil:', describirError(error));
      if (error instanceof ErrorApi && error.status === 404) {
        await authService.perfil().then(setUser).catch(() => {});
      }
      throw error;
    }
  };

  // No tocan isLoading: la pantalla lleva su propio progreso.
  const addGalleryImage = useCallback(async (imagen: ArchivoLocal, opciones?: OpcionesSubida) => {
    if (!user) throw new ErrorApi(t('Inicia sesión de nuevo.'), { status: 401 });
    const { gallery } = await usuariosService.anadirAGaleria(user._id, imagen, opciones);
    setUser((prev) => (prev ? { ...prev, gallery } : null));
    return gallery;
  }, [user]);

  const removeGalleryImage = useCallback(async (url: string) => {
    if (!user) return;
    try {
      const { user: actualizado } = await usuariosService.quitarImagen(user._id, url, 'gallery');
      setUser((prev) => (prev ? { ...prev, gallery: actualizado.gallery } : null));
    } catch (error) {
      console.warn('Error al quitar la foto de la galería:', describirError(error));
      if (error instanceof ErrorApi && error.status === 404) {
        await authService.perfil().then(setUser).catch(() => {});
      }
      throw error;
    }
  }, [user]);

  const refreshUser = useCallback(async () => {
    try {
      const perfil = await authService.perfil();
      setUser(perfil);
      return perfil;
    } catch (error) {
      console.warn('Error al recargar el perfil:', describirError(error));
      throw error;
    }
  }, []);

  // No toca isLoading (la pantalla lleva su propio indicador). Un 400 (contraseña actual
  // incorrecta...) no cierra la sesión: solo un 401 lo hace (interceptor de sesion.ts).
  const changePassword = useCallback(async (actual: string, nueva: string) => {
    try {
      const { token } = await authService.cambiarContrasena(actual, nueva);
      if (token) await almacenToken.guardar(token);
    } catch (error) {
      console.warn('Error al cambiar la contraseña:', describirError(error));
      throw error;
    }
  }, []);

  const aceptarLegal = useCallback(async (versiones: VersionesLegales) => {
    const { legal } = await legalService.aceptar(versiones);
    setUser((u) => (u ? { ...u, legal } : u));
  }, []);

  const borrarCuenta = useCallback(async (password: string) => {
    const respuesta = await cuentaService.borrar(password);
    // El token de push registrado en esta ejecución ya lo borró la API: solo se olvida aquí.
    tomarTokenRegistrado();
    await olvidarSesion();
    return despedidaBaja(respuesta);
  }, [olvidarSesion]);

  const value = {
    user,
    isLoading,
    isAuthenticated,
    sinConexion,
    reintentarSesion,
    login,
    register,
    logout,
    updateUserProfile,
    updateProfileImage,
    removeProfileImage,
    addGalleryImage,
    removeGalleryImage,
    refreshUser,
    changePassword,
    aceptarLegal,
    borrarCuenta,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider'); // i18n-ignorar (error de programación)
  }
  return context;
};
