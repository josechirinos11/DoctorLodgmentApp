import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import CampoPassword from '../../../components/CampoPassword';
import { useAuth } from '../../../context/AuthContext';
import { t } from '../../../i18n';
import { authService } from '../../../services/auth';
import { abrirEnNavegador } from '../../../services/enlaces';
import { WEB_ENLACES } from '../../../utils/enlaces';
import { esEnlaceCaducado, mensajeRestablecer, MIN_PASSWORD, validarNuevaPassword } from '../../../utils/perfil';
import { BotonEnlace, Caja, Descripcion, MarcoEnlace } from '../components/MarcoEnlace';

// Restablecer la contraseña con el enlace del correo (F10.03): /restablecer?token=… (la web
// https://app.doctorlodgment.com/restablecer?token=… abre esta pantalla si la app está instalada).
// Mismas reglas y mensajes que la página /restablecer de la web; POST /auth/reset-password. La API
// cierra todas las sesiones de la cuenta: después hay que entrar con la contraseña nueva.
// Pedir el correo sigue siendo en la web (/recuperar), como desde el login.

export const URL_RECUPERAR = `${WEB_ENLACES}/recuperar`;

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

const ResetPasswordScreen = () => {
  const { token: param } = useLocalSearchParams<{ token?: string | string[] }>();
  const token = primero(param).trim();
  const { isAuthenticated, logout } = useAuth();
  const [datos, setDatos] = useState({ password: '', repassword: '' });
  const [visibles, setVisibles] = useState({ password: false, repassword: false });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caducado, setCaducado] = useState(false);
  const [hecho, setHecho] = useState(false);

  const cambiar = (campo: keyof typeof datos) => (texto: string) => setDatos((d) => ({ ...d, [campo]: texto }));
  const alternar = (campo: keyof typeof visibles) => () => setVisibles((v) => ({ ...v, [campo]: !v[campo] }));
  const pedirOtro = () => { void abrirEnNavegador(URL_RECUPERAR); };

  const guardar = async () => {
    if (guardando) return;
    const fallo = validarNuevaPassword(datos);
    if (fallo) {
      setError(fallo);
      setCaducado(false);
      return;
    }
    setError(null);
    setCaducado(false);
    setGuardando(true);
    try {
      await authService.restablecerPassword(token, datos.password);
      setDatos({ password: '', repassword: '' });
      setHecho(true);
    } catch (e) {
      setError(mensajeRestablecer(e));
      setCaducado(esEnlaceCaducado(e));
    } finally {
      setGuardando(false);
    }
  };

  // Con sesión abierta en la app, la API acaba de cerrarla (si era esta cuenta): se sale del todo.
  const entrar = async () => {
    if (isAuthenticated) await logout();
    router.replace('/login');
  };

  if (!token) {
    return (
      <MarcoEnlace titulo={t('Nueva contraseña')}>
        <Caja tipo="error" texto={t('Falta el código del enlace.')} />
        <Descripcion texto={t('Abre el enlace completo del correo o pide uno nuevo.')} />
        <BotonEnlace texto={t('Pedir un enlace nuevo')} icono="mail-outline" onPress={pedirOtro} />
      </MarcoEnlace>
    );
  }

  if (hecho) {
    return (
      <MarcoEnlace titulo={t('Nueva contraseña')}>
        <Caja tipo="exito" texto={t('Contraseña actualizada. Ya puedes iniciar sesión.')} />
        <BotonEnlace texto={t('Entra con tu contraseña nueva')} icono="log-in-outline" onPress={entrar} />
      </MarcoEnlace>
    );
  }

  return (
    <MarcoEnlace titulo={t('Nueva contraseña')}>
      <Descripcion texto={t('Elige una contraseña nueva. Después podrás entrar con ella.')} />
      <CampoPassword
        etiqueta={t('Contraseña nueva')}
        value={datos.password}
        onChangeText={cambiar('password')}
        placeholder={t('Al menos {n} caracteres', { n: MIN_PASSWORD })}
        visible={visibles.password}
        alAlternar={alternar('password')}
        nueva
        editable={!guardando}
      />
      <CampoPassword
        etiqueta={t('Repite la contraseña nueva')}
        value={datos.repassword}
        onChangeText={cambiar('repassword')}
        placeholder={t('Repite la contraseña nueva')}
        visible={visibles.repassword}
        alAlternar={alternar('repassword')}
        nueva
        editable={!guardando}
      />
      {error ? <Caja tipo="error" texto={error} /> : null}
      {caducado ? <BotonEnlace secundario texto={t('Pedir un enlace nuevo')} icono="mail-outline" onPress={pedirOtro} /> : null}
      <BotonEnlace texto={t('Guardar contraseña')} icono="key-outline" onPress={guardar} ocupado={guardando} />
    </MarcoEnlace>
  );
};

export default ResetPasswordScreen;
