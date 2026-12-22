import { router } from 'expo-router';
import { Alert } from 'react-native';

import { t } from '../../i18n';
import { avisoSolicitudEnviada } from '../../utils/alojamiento';

// Navegación a «Mis estancias» (F3.09). Lo usa la solicitud de estancia del detalle del alojamiento
// (F3.08) tras enviarla, y lo podrán usar los avisos y notificaciones de estancias (F6.x).
//
// Pantalla: app/estancias.tsx → screens/MyStaysScreen.tsx. Se abre en la pestaña indicada (`rol`,
// el mismo parámetro que los correos de F3.05 en la web) con el aviso arriba. Con
// MIS_ESTANCIAS_DISPONIBLE = false se mostraría el aviso en un diálogo remitiendo a la web.
export const MIS_ESTANCIAS_DISPONIBLE = true;
export const RUTA_MIS_ESTANCIAS = '/estancias';

export type RolMisEstancias = 'guest' | 'host';

// Avisos que se pueden pedir por la ruta (`aviso=<clave>`): solo claves conocidas, nunca texto libre,
// porque la ruta también se abre con un enlace externo (doctorlodgment://estancias?aviso=…) y así
// nadie puede poner su propio mensaje como si fuera de la app. Una clave desconocida se ignora.
const AVISOS_MIS_ESTANCIAS = {
  'solicitud-enviada': avisoSolicitudEnviada,
} as const;
export type AvisoMisEstancias = keyof typeof AVISOS_MIS_ESTANCIAS;

export function textoAvisoMisEstancias(v: string | string[] | undefined): string | null {
  const clave = (Array.isArray(v) ? v[0] : v)?.trim();
  return clave && Object.hasOwn(AVISOS_MIS_ESTANCIAS, clave)
    ? AVISOS_MIS_ESTANCIAS[clave as AvisoMisEstancias]()
    : null;
}

export function abrirMisEstancias({ rol = 'guest', aviso }: { rol?: RolMisEstancias; aviso?: AvisoMisEstancias } = {}) {
  if (MIS_ESTANCIAS_DISPONIBLE) {
    router.push({ pathname: RUTA_MIS_ESTANCIAS, params: { rol, ...(aviso ? { aviso } : {}) } } as never);
    return;
  }
  Alert.alert(
    t('Mis estancias'),
    `${aviso ? `${AVISOS_MIS_ESTANCIAS[aviso]()} ` : ''}${t('Muy pronto podrás seguir tus estancias desde la app; mientras tanto, las tienes en la web, en «Estancias».')}`,
  );
}
