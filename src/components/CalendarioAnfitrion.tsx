import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t, tn } from '../i18n';
import { alojamientosService } from '../services/alojamientos';
import { mensajeDeError } from '../services/errores';
import { estanciasService } from '../services/estancias';
import type { AlojamientoPropio, BloqueoCalendario, EstanciaConDatos } from '../types';
import { mesVisible } from '../utils/alojamiento';
import {
  bloqueoParaApi, bloqueosVigentes, DIAS_CALENDARIO_ANFITRION, type EleccionBloqueo, elegirDiaBloqueo, estadoDiaAnfitrion,
  type EstadoDiaAnfitrion, estanciasAceptadas, MAX_NOTA_BLOQUEO, MESES_CALENDARIO_ANFITRION, sumarDiasDia, TEXTO_ESTADO_ANFITRION,
  textoDias, textoNumeroDias, ultimoDia, validarBloqueo,
} from '../utils/anfitrion';
import { DIAS_SEMANA, diaCorto, MESES, noches, semanasDelMes } from '../utils/busqueda';
import { TEXTO_ESTADO } from '../utils/estancias';
import { nombreCompleto } from '../utils/perfil';

// Calendario del anfitrión (F2.12, como CalendarioAnfitrion de la web en F2.07): sus bloqueos
// (crear y borrar, se guardan al momento) y las estancias que ocupan (aceptadas, confirmadas o en curso). Los días «no disponibles»
// (fuera de las fechas en que se ofrece, o desactivado) salen de GET /listings/:id/calendar; las
// estancias, de GET /stays?role=host. Se tocan el primer y el último día (ambos
// incluidos; uno solo bloquea ese día) y a la API se manda end = último + 1.

type Props = {
  hoy: string;
  alojamiento: AlojamientoPropio;
  alCambiar: (a: AlojamientoPropio) => void;
};

const textoNoches = (desde: string, hasta: string) => tn(noches(desde, hasta), '1 noche', '{n} noches');

const ELECCION_VACIA: EleccionBloqueo = { desde: '', hasta: '' };
const LEYENDA: EstadoDiaAnfitrion[] = ['libre', 'bloqueado', 'estancia', 'no_disponible'];

const CalendarioAnfitrion = ({ hoy, alojamiento, alCambiar }: Props) => {
  const id = alojamiento._id;
  const [desplazamiento, setDesplazamiento] = useState(0);
  const [noDisponibles, setNoDisponibles] = useState<ReadonlySet<string> | null>(null);
  const [errorCalendario, setErrorCalendario] = useState<string | null>(null);
  const [estancias, setEstancias] = useState<EstanciaConDatos[] | null>(null);
  const [errorEstancias, setErrorEstancias] = useState<string | null>(null);
  const [eleccion, setEleccion] = useState<EleccionBloqueo>(ELECCION_VACIA);
  const [nota, setNota] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');

  const cargarCalendario = useCallback(async () => {
    setErrorCalendario(null);
    try {
      const c = await alojamientosService.calendario(id, hoy, sumarDiasDia(hoy, DIAS_CALENDARIO_ANFITRION));
      setNoDisponibles(new Set(c.unavailableDays ?? []));
    } catch (e) {
      setErrorCalendario(mensajeDeError(e, t('No se pudo cargar el calendario.')));
    }
  }, [id, hoy]);

  const cargarEstancias = useCallback(async () => {
    setErrorEstancias(null);
    try {
      setEstancias(await estanciasService.mias('host'));
    } catch (e) {
      setErrorEstancias(mensajeDeError(e, t('No se pudieron cargar las estancias.')));
    }
  }, []);

  useEffect(() => {
    cargarCalendario();
    cargarEstancias();
  }, [cargarCalendario, cargarEstancias]);

  const bloqueos = useMemo(() => bloqueosVigentes(alojamiento.blockedPeriods, hoy), [alojamiento.blockedPeriods, hoy]);
  const aceptadas = useMemo(() => estanciasAceptadas(estancias, id, hoy), [estancias, id, hoy]);
  const { anio, mes } = mesVisible(hoy, desplazamiento);
  const semanas = useMemo(() => semanasDelMes(anio, mes), [anio, mes]);
  const hasta = eleccion.hasta || eleccion.desde;

  const tocarDia = (dia: string) => {
    setError(null);
    setAviso('');
    setEleccion((r) => elegirDiaBloqueo(r, dia));
  };

  const cambio = (listing: AlojamientoPropio, texto: string) => {
    alCambiar(listing);
    setAviso(texto);
    cargarCalendario();
  };

  const bloquear = async () => {
    if (ocupado) return;
    setAviso('');
    const fallo = validarBloqueo({ ...eleccion, nota }, hoy);
    if (fallo) {
      setError(fallo);
      return;
    }
    setOcupado(true);
    setError(null);
    try {
      const listing = await alojamientosService.bloquear(id, bloqueoParaApi({ ...eleccion, nota }));
      cambio(listing, t('Fechas bloqueadas: {dias}.', { dias: textoDias(eleccion.desde, hasta) }));
      setEleccion(ELECCION_VACIA);
      setNota('');
    } catch (e) {
      setError(mensajeDeError(e, t('No se pudieron bloquear las fechas. Inténtalo de nuevo.')));
    } finally {
      setOcupado(false);
    }
  };

  const desbloquear = (b: BloqueoCalendario) => {
    const texto = textoDias(b.start, ultimoDia(b.end));
    Alert.alert(t('Desbloquear fechas'), t('¿Desbloquear {dias}? Esos días volverán a estar libres.', { dias: texto }), [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Desbloquear'),
        style: 'destructive',
        onPress: async () => {
          setOcupado(true);
          setError(null);
          setAviso('');
          try {
            cambio(await alojamientosService.desbloquear(id, b._id), t('Bloqueo borrado: esas fechas vuelven a estar libres.'));
          } catch (e) {
            setError(mensajeDeError(e, t('No se pudo borrar el bloqueo. Inténtalo de nuevo.')));
          } finally {
            setOcupado(false);
          }
        },
      },
    ]);
  };

  const enEleccion = (dia: string) => Boolean(eleccion.desde && dia >= eleccion.desde && dia <= hasta);
  const ultimoMes = MESES_CALENDARIO_ANFITRION - 1;

  return (
    <View style={styles.bloque}>
      <Text style={styles.etiqueta}>{t('Calendario y días bloqueados')}</Text>
      <Text style={styles.ayuda}>
        {t('Bloquea los días en que no puedes alojar a nadie: nadie podrá solicitarlos. Toca el primer y el último día (o un solo día) y pulsa «Bloquear fechas».')}
      </Text>
      {!alojamiento.isActive ? (
        <Text style={styles.avisoInfo}>{t('El alojamiento está desactivado: ahora mismo nadie puede solicitarlo.')}</Text>
      ) : null}

      <View style={styles.caja}>
        <View style={styles.navMes}>
          <TouchableOpacity
            onPress={() => setDesplazamiento((m) => Math.max(0, m - 1))}
            disabled={desplazamiento === 0}
            style={[styles.icono, desplazamiento === 0 && styles.inactivo]}
            accessibilityRole="button"
            accessibilityLabel={t('Mes anterior')}
          >
            <Ionicons name="chevron-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.mes} accessibilityLiveRegion="polite">{`${MESES[mes]} ${anio}`}</Text>
          <TouchableOpacity
            onPress={() => setDesplazamiento((m) => Math.min(ultimoMes, m + 1))}
            disabled={desplazamiento >= ultimoMes}
            style={[styles.icono, desplazamiento >= ultimoMes && styles.inactivo]}
            accessibilityRole="button"
            accessibilityLabel={t('Mes siguiente')}
          >
            <Ionicons name="chevron-forward" size={22} color={Colors.text} />
          </TouchableOpacity>
        </View>

        {errorCalendario ? (
          <View style={styles.centro}>
            <Text style={styles.error}>{errorCalendario}</Text>
            <TouchableOpacity onPress={cargarCalendario} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.enlace}>{t('Reintentar')}</Text>
            </TouchableOpacity>
          </View>
        ) : !noDisponibles ? (
          <ActivityIndicator style={styles.cargando} color={Colors.primary} accessibilityLabel={t('Cargando el calendario')} />
        ) : (
          <View>
            <View style={styles.semana}>
              {DIAS_SEMANA.map((d, i) => <Text key={i} style={styles.diaSemana}>{d}</Text>)}
            </View>
            {semanas.map((semana, i) => (
              <View key={i} style={styles.semana}>
                {semana.map((dia, j) => {
                  if (!dia) return <View key={j} style={styles.celda} />;
                  const estado = estadoDiaAnfitrion(dia, { hoy, bloqueos, estancias: aceptadas, noDisponibles });
                  const elegido = enEleccion(dia);
                  const pasado = estado === 'pasado';
                  return (
                    <Pressable
                      key={dia}
                      style={styles.celda}
                      onPress={() => tocarDia(dia)}
                      disabled={pasado || ocupado}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: pasado, selected: elegido }}
                      accessibilityLabel={elegido ? t('{dia}: {estado}, elegido', { dia: diaCorto(dia), estado: TEXTO_ESTADO_ANFITRION[estado] }) : `${diaCorto(dia)}: ${TEXTO_ESTADO_ANFITRION[estado]}`}
                    >
                      <View style={[styles.circulo, estilosEstado[estado], elegido && styles.elegido, dia === hoy && styles.hoy]}>
                        <Text style={[styles.dia, pasado && styles.diaPasado, (estado === 'bloqueado' || estado === 'estancia') && styles.diaClaro, elegido && styles.diaClaro]}>
                          {Number(dia.slice(8, 10))}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        <View style={styles.leyenda}>
          {LEYENDA.map((e) => (
            <View key={e} style={styles.leyendaItem}>
              <View style={[styles.muestra, estilosEstado[e]]} />
              <Text style={styles.leyendaTexto}>{TEXTO_ESTADO_ANFITRION[e].replace(/^./, (c) => c.toUpperCase())}</Text>
            </View>
          ))}
        </View>
      </View>

      <Text style={styles.resumen} accessibilityLiveRegion="polite">
        {eleccion.desde
          ? `${t('Vas a bloquear {dias} ({numero}).', { dias: textoDias(eleccion.desde, hasta), numero: textoNumeroDias(eleccion.desde, hasta) })}${eleccion.hasta ? '' : ` ${t('Toca otro día si quieres bloquear varios.')}`}`
          : t('Toca en el calendario el primer día que quieres bloquear.')}
      </Text>
      <TextInput
        style={styles.entrada}
        value={nota}
        onChangeText={setNota}
        maxLength={MAX_NOTA_BLOQUEO}
        placeholder={t('Nota (solo para ti): vacaciones, obras…')}
        placeholderTextColor={Colors.textSecondary}
        accessibilityLabel={t('Nota del bloqueo, solo para ti')}
      />
      <View style={styles.botones}>
        <TouchableOpacity
          style={[styles.botonPrincipal, (ocupado || !eleccion.desde) && styles.inactivo]}
          onPress={bloquear}
          disabled={ocupado || !eleccion.desde}
          accessibilityRole="button"
        >
          {ocupado ? <ActivityIndicator color={Colors.textLight} /> : (
            <>
              <Ionicons name="lock-closed-outline" size={18} color={Colors.textLight} />
              <Text style={styles.botonPrincipalTexto}>{t('Bloquear fechas')}</Text>
            </>
          )}
        </TouchableOpacity>
        {eleccion.desde ? (
          <TouchableOpacity style={styles.botonSecundario} onPress={() => setEleccion(ELECCION_VACIA)} accessibilityRole="button">
            <Text style={styles.botonSecundarioTexto}>{t('Limpiar')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {aviso ? (
        <View style={styles.ok} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle-outline" size={20} color={Colors.primaryDark} />
          <Text style={styles.okTexto}>{aviso}</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.cajaError} accessibilityRole="alert">{error}</Text> : null}

      <Text style={styles.subtitulo}>{t('Tus bloqueos')}</Text>
      {bloqueos.length === 0 ? <Text style={styles.ayuda}>{t('No tienes fechas bloqueadas.')}</Text> : bloqueos.map((b) => {
        const texto = textoDias(b.start, ultimoDia(b.end));
        return (
          <View key={b._id} style={styles.fila}>
            <View style={styles.flex}>
              <Text style={styles.filaTitulo}>{texto.replace(/^./, (c) => c.toUpperCase())}</Text>
              {b.note ? <Text style={styles.ayuda}>{b.note}</Text> : null}
            </View>
            <TouchableOpacity
              style={styles.icono}
              onPress={() => desbloquear(b)}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityLabel={t('Desbloquear {dias}', { dias: texto })}
            >
              <Ionicons name="trash-outline" size={22} color={Colors.error} />
            </TouchableOpacity>
          </View>
        );
      })}

      <Text style={styles.subtitulo}>{t('Estancias próximas')}</Text>
      {errorEstancias ? (
        <View style={styles.filaError}>
          <Text style={[styles.error, styles.flex]}>{errorEstancias}</Text>
          <TouchableOpacity onPress={cargarEstancias} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.enlace}>{t('Reintentar')}</Text>
          </TouchableOpacity>
        </View>
      ) : !estancias ? (
        <ActivityIndicator color={Colors.primary} accessibilityLabel={t('Cargando las estancias')} />
      ) : aceptadas.length === 0 ? (
        <Text style={styles.ayuda}>{t('No hay estancias próximas aceptadas ni confirmadas.')}</Text>
      ) : aceptadas.map((s) => (
        <View key={s._id} style={styles.fila}>
          <Ionicons name="person-outline" size={20} color={Colors.primaryDark} />
          <View style={styles.flex}>
            <Text style={styles.filaTitulo}>{`${diaCorto(s.start)} → ${diaCorto(s.end)}`}</Text>
            <Text style={styles.ayuda}>
              {[s.guest ? nombreCompleto(s.guest) : '', textoNoches(s.start, s.end), TEXTO_ESTADO[s.status]?.toLowerCase()].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
};

const estilosEstado = StyleSheet.create({
  pasado: {},
  libre: { backgroundColor: 'rgba(139, 195, 74, 0.22)' },
  bloqueado: { backgroundColor: Colors.secondaryLight },
  estancia: { backgroundColor: Colors.info },
  no_disponible: { backgroundColor: 'rgba(0, 0, 0, 0.1)' },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bloque: {
    marginTop: 22,
    gap: 8,
  },
  etiqueta: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  subtitulo: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  ayuda: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  avisoInfo: {
    color: '#8D6E00',
    fontSize: 13,
    lineHeight: 18,
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
  },
  caja: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: 6,
  },
  navMes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  icono: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactivo: {
    opacity: 0.35,
  },
  mes: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  semana: {
    flexDirection: 'row',
  },
  diaSemana: {
    flex: 1,
    textAlign: 'center',
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 4,
  },
  celda: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circulo: {
    width: '86%',
    height: '86%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  elegido: {
    backgroundColor: Colors.primaryDark,
  },
  hoy: {
    borderWidth: 2,
    borderColor: Colors.primaryDark,
  },
  dia: {
    color: Colors.text,
    fontSize: 14,
  },
  diaPasado: {
    color: Colors.divider,
  },
  diaClaro: {
    color: Colors.textLight,
    fontWeight: '700',
  },
  cargando: {
    paddingVertical: 40,
  },
  centro: {
    paddingVertical: 16,
    gap: 8,
    alignItems: 'center',
  },
  error: {
    color: Colors.error,
    fontSize: 14,
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '700',
  },
  leyenda: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  leyendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  muestra: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  leyendaTexto: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  resumen: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  entrada: {
    minHeight: Medidas.altoControl,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    fontSize: 15,
    color: Colors.text,
  },
  botones: {
    flexDirection: 'row',
    gap: 10,
  },
  botonPrincipal: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
  botonSecundario: {
    paddingHorizontal: 18,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  ok: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  okTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 19,
  },
  cajaError: {
    color: Colors.error,
    fontSize: 14,
    padding: 10,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  filaTitulo: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  filaError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});

export default CalendarioAnfitrion;
