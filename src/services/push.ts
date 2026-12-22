import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import Colors from '../constants/Colors';
import { ENTORNO } from '../config/entorno';
import { t } from '../i18n';
import { esTokenExpo, estadoPermisoDe, projectIdDe, type EstadoPermisoPush } from '../utils/push';
import { notificacionesService } from './notificaciones';
import { describirError } from './sesion';

// Push con expo-notifications (F6.10). La API envía por el servicio de Expo (F6.05), así que la app
// solo necesita su «Expo push token», que exige el projectId de EAS (`eas init`) y, en Android, las
// credenciales FCM del proyecto (google-services.json en la build y la clave de servidor en EAS).
//
// - Sin projectId (o en la web) el push queda desactivado: no se pide permiso ni se registra nada.
// - En desarrollo, EXPO_PUBLIC_PUSH_TOKEN_PRUEBA (un token falso con formato de Expo) sustituye al
//   real para probar el registro contra la API local sin EAS. En otras builds se ignora.
// - Nunca se registra el token en el log.

const PROJECT_ID = projectIdDe(Constants);
const TOKEN_PRUEBA = ENTORNO === 'desarrollo' ? (process.env.EXPO_PUBLIC_PUSH_TOKEN_PRUEBA ?? '').trim() : '';
const NATIVA = Platform.OS === 'ios' || Platform.OS === 'android';

export const PUSH_DISPONIBLE = NATIVA && Boolean(PROJECT_ID || esTokenExpo(TOKEN_PRUEBA));

// Canal de Android de los avisos: el que pone la API (`EXPO_PUSH_CANAL_ANDROID`, «default»).
export const CANAL_ANDROID = 'default';

// Decide si un aviso que llega con la app abierta se muestra (data del push → sí/no). Lo fija
// PushProvider para no mostrar el chat del hilo que se está viendo.
let filtroPrimerPlano: (data: unknown) => boolean = () => true;
export const fijarFiltroPrimerPlano = (fn: (data: unknown) => boolean) => { filtroPrimerPlano = fn; };

if (NATIVA) {
  Notifications.setNotificationHandler({
    handleNotification: async (notificacion) => {
      let mostrar = true;
      try {
        mostrar = filtroPrimerPlano(notificacion.request.content.data);
      } catch {
        mostrar = true;
      }
      return { shouldShowBanner: mostrar, shouldShowList: mostrar, shouldPlaySound: mostrar, shouldSetBadge: false };
    },
  });
}

// Android 8+: los avisos necesitan un canal; en Android 13+ además debe existir antes de pedir permiso.
export async function crearCanal(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CANAL_ANDROID, {
    // Nombre del canal en los ajustes de Android: se actualiza en cada arranque con el idioma activo.
    name: t('Avisos de DoctorLodgment'),
    description: t('Mensajes, estancias, eventos y actividad de tus publicaciones'),
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: Colors.primary,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    showBadge: true,
  });
}

export async function leerPermiso(): Promise<EstadoPermisoPush> {
  return estadoPermisoDe(await Notifications.getPermissionsAsync());
}

// Muestra el diálogo del sistema (solo tras explicar para qué, ver AvisoPush).
export async function pedirPermiso(): Promise<EstadoPermisoPush> {
  await crearCanal().catch(() => {});
  return estadoPermisoDe(await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  }));
}

let tokenRegistrado: string | null = null;

async function obtenerToken(): Promise<string | null> {
  if (esTokenExpo(TOKEN_PRUEBA)) return TOKEN_PRUEBA;
  if (!PROJECT_ID) return null;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID });
    return esTokenExpo(data) ? data : null;
  } catch (error) {
    // Típico sin credenciales FCM en la build (google-services.json) o sin Google Play.
    console.warn('Push: no se pudo obtener el token:', describirError(error));
    return null;
  }
}

// Registra este dispositivo en la API para el usuario con sesión (si hay permiso). Se llama tras
// iniciar sesión, en cada arranque con sesión, tras cambiar la contraseña (la API borra entonces
// todos los dispositivos) y al conceder el permiso. Devuelve si quedó registrado.
export async function registrarDispositivo(): Promise<boolean> {
  if (!PUSH_DISPONIBLE) return false;
  if ((await leerPermiso()) !== 'concedido') return false;
  const token = await obtenerToken();
  if (!token) return false;
  await notificacionesService.registrarDispositivo(token, Platform.OS === 'ios' ? 'ios' : 'android');
  tokenRegistrado = token;
  return true;
}

// Token registrado en esta ejecución: se manda en el logout para que la API lo borre aunque la
// sesión ya no valga. Se olvida al leerlo.
export function tomarTokenRegistrado(): string | null {
  const token = tokenRegistrado;
  tokenRegistrado = null;
  return token;
}
