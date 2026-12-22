import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import Colors from '../../../constants/Colors';
import { useAuth } from '../../../context/AuthContext';
import { idiomaActual, t } from '../../../i18n';
import { authService } from '../../../services/auth';
import { ErrorApi, mensajeDeError } from '../../../services/errores';
import { emailPendiente, mensajeReenvio } from '../../../utils/perfil';
import { BotonEnlace, Caja, Descripcion, estilosEnlace, MarcoEnlace } from '../components/MarcoEnlace';

// Confirmar el email con el enlace del correo (F10.03; API F1.05): /verificar-email?token=… (la web
// https://app.doctorlodgment.com/verificar-email?token=… abre esta pantalla si la app está
// instalada). Como la página de la web (F1.08): funciona con y sin sesión, una sola petición por
// token y, con sesión, recarga el perfil para que desaparezca el aviso «Confirma tu email».

// Una sola petición por token aunque la pantalla se monte dos veces (volver a abrir el enlace).
const confirmaciones = new Map<string, ReturnType<typeof authService.verificarEmail>>();
function confirmar(token: string) {
  let peticion = confirmaciones.get(token);
  if (!peticion) {
    peticion = authService.verificarEmail(token);
    confirmaciones.set(token, peticion);
    // Si falla (p. ej. sin conexión), otro intento debe volver a preguntar.
    peticion.catch(() => confirmaciones.delete(token));
  }
  return peticion;
}

// Mensajes de éxito de la API (en español): en otro idioma, el nuestro.
const deApi = (mensaje: string | undefined, porDefecto: string) => (mensaje && idiomaActual() === 'es' ? mensaje : porDefecto);

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

type Resultado = { estado: 'comprobando' | 'hecho' | 'error' | 'sinToken'; mensaje: string };

const VerifyEmailScreen = () => {
  const { token: param } = useLocalSearchParams<{ token?: string | string[] }>();
  const token = primero(param).trim();
  const { isAuthenticated, isLoading, user, refreshUser } = useAuth();
  const [resultado, setResultado] = useState<Resultado>({ estado: token ? 'comprobando' : 'sinToken', mensaje: '' });
  const [reenviando, setReenviando] = useState(false);
  const [reenvio, setReenvio] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const recargado = useRef(false);

  useEffect(() => {
    if (!token) return undefined;
    let vivo = true;
    setResultado({ estado: 'comprobando', mensaje: '' });
    confirmar(token)
      .then((r) => vivo && setResultado({ estado: 'hecho', mensaje: deApi(r?.message, t('Email verificado.')) }))
      .catch((e) => vivo && setResultado({ estado: 'error', mensaje: mensajeDeError(e, t('No hemos podido confirmar tu email')) }));
    return () => { vivo = false; };
  }, [token]);

  // Con sesión (también si se restaura después de confirmar) se recarga el perfil una vez: así
  // desaparece el aviso de email pendiente si es esta cuenta.
  useEffect(() => {
    if (resultado.estado !== 'hecho' || !isAuthenticated || recargado.current) return;
    recargado.current = true;
    refreshUser().catch(() => {});
  }, [resultado.estado, isAuthenticated, refreshUser]);

  const reenviar = async () => {
    if (reenviando) return;
    setReenviando(true);
    setReenvio(null);
    try {
      const r = await authService.reenviarVerificacion();
      setReenvio({ tipo: 'exito', texto: `${deApi(r?.message, t('Te hemos enviado un nuevo enlace.'))} ${t('Revisa también el correo no deseado.')}` });
    } catch (e) {
      if (e instanceof ErrorApi && e.code === 'EMAIL_YA_VERIFICADO') {
        await refreshUser().catch(() => {});
        setReenvio({ tipo: 'exito', texto: e.message });
      } else {
        setReenvio({ tipo: 'error', texto: mensajeReenvio(e, t('No se pudo reenviar el enlace.')) });
      }
    } finally {
      setReenviando(false);
    }
  };

  const continuar = isAuthenticated
    ? <BotonEnlace texto={t('Ir a DoctorLodgment')} icono="home-outline" onPress={() => router.replace('/home')} />
    : <BotonEnlace texto={t('Iniciar sesión')} icono="log-in-outline" onPress={() => router.replace('/login')} disabled={isLoading} />;

  if (resultado.estado === 'comprobando') {
    return (
      <MarcoEnlace titulo={t('Confirmar email')}>
        <View style={estilosEnlace.cargando}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={estilosEnlace.description}>{t('Comprobando el enlace…')}</Text>
        </View>
      </MarcoEnlace>
    );
  }

  if (resultado.estado === 'hecho') {
    return (
      <MarcoEnlace titulo={t('Confirmar email')}>
        <Caja tipo="exito" texto={resultado.mensaje} />
        <Descripcion texto={t('Ya puedes usar DoctorLodgment con normalidad.')} />
        {continuar}
      </MarcoEnlace>
    );
  }

  const pendiente = isAuthenticated && emailPendiente(user);
  return (
    <MarcoEnlace titulo={t('Confirmar email')}>
      <Caja tipo="error" texto={resultado.estado === 'sinToken' ? t('Falta el código del enlace.') : resultado.mensaje} />
      <Descripcion
        texto={pendiente ? t('Pide un enlace nuevo: te lo enviamos a tu correo.') : t('Abre el enlace completo del último correo que te enviamos.')}
      />
      {pendiente ? (
        <>
          <BotonEnlace
            secundario
            texto={t('Enviarme un enlace nuevo')}
            icono="mail-outline"
            onPress={reenviar}
            ocupado={reenviando}
            disabled={reenvio?.tipo === 'exito'}
          />
          {reenvio ? <Caja tipo={reenvio.tipo} texto={reenvio.texto} /> : null}
        </>
      ) : null}
      {!isAuthenticated ? (
        <Descripcion texto={t('Si el enlace caducó, entra en tu cuenta y pide uno nuevo desde el aviso de confirmar el email.')} />
      ) : null}
      {continuar}
    </MarcoEnlace>
  );
};

export default VerifyEmailScreen;
