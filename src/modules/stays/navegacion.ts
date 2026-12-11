import { router } from 'expo-router';
import { Alert } from 'react-native';

// Navegación a «Mis estancias» (F3.09). Lo usa la solicitud de estancia del detalle del alojamiento
// (F3.08) tras enviarla, y lo podrán usar los avisos y notificaciones de estancias (F6.x).
//
// Al crear la pantalla de F3.09 (p. ej. app/estancias.tsx → src/modules/stays/screens/…) basta con
// poner MIS_ESTANCIAS_DISPONIBLE = true y, si cambia, la ruta: se abre como huésped (`rol=guest`,
// el mismo parámetro que los correos de F3.05 en la web) con el aviso indicado. Mientras sea false,
// se muestra el aviso en un diálogo y se explica dónde verlas.
export const MIS_ESTANCIAS_DISPONIBLE = false;
export const RUTA_MIS_ESTANCIAS = '/estancias';

export type RolMisEstancias = 'guest' | 'host';

export function abrirMisEstancias({ rol = 'guest', aviso }: { rol?: RolMisEstancias; aviso?: string } = {}) {
  if (MIS_ESTANCIAS_DISPONIBLE) {
    router.push({ pathname: RUTA_MIS_ESTANCIAS, params: { rol, ...(aviso ? { aviso } : {}) } } as never);
    return;
  }
  Alert.alert(
    'Mis estancias',
    `${aviso ? `${aviso} ` : ''}Muy pronto podrás seguir tus estancias desde la app; mientras tanto, las tienes en la web, en «Estancias».`,
  );
}
