// Idioma del dispositivo y el elegido por el usuario (F9.11). Separado de `src/i18n/index.ts` para
// que la lógica pura no dependa de React Native (y en las pruebas de componentes se simula entero).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';

import { CLAVE_IDIOMA, type Idioma } from './index';

type ModuloLocalizacion = { getLocales(): { languageTag?: string | null; languageCode?: string | null }[] };

// Idiomas del dispositivo por orden de preferencia (p. ej. ['en-GB', 'es-ES']). Con expo-localization
// (módulo nativo: builds desde F9.11); en una build anterior que no lo tenga, el idioma por defecto
// del motor JS; si nada, lista vacía (→ español).
export function idiomasDelDispositivo(): string[] {
  try {
    const modulo = requireOptionalNativeModule<ModuloLocalizacion>('ExpoLocalization');
    const lista = modulo?.getLocales().map((l) => l.languageTag || l.languageCode || '').filter(Boolean) ?? [];
    if (lista.length) return lista;
  } catch { /* sin el módulo nativo: se prueba con Intl */ }
  try {
    const porDefecto = Intl.DateTimeFormat().resolvedOptions().locale;
    return porDefecto ? [porDefecto] : [];
  } catch {
    return [];
  }
}

export async function leerIdiomaGuardado(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(CLAVE_IDIOMA);
  } catch {
    return null;
  }
}

export async function guardarIdioma(idioma: Idioma): Promise<void> {
  try {
    await AsyncStorage.setItem(CLAVE_IDIOMA, idioma);
  } catch { /* sin almacenamiento: el idioma dura hasta cerrar la app */ }
}
