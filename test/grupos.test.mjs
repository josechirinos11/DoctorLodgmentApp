// Pruebas de los grupos por especialidad (F5.13), `npm test`: mismos criterios que la web
// (src/logica/grupos.js, F5.09) sobre /groups (F5.04).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  conCambiosGrupos, conGrupoInicial, conRespuestaMembresia, consultaGrupos, destacadosInicio, esDelGrupo, esGrupoNoDisponible,
  especialidadesParaSugerir, esSoloMios, hayFiltrosGrupos, MAX_TEXTO_GRUPOS, mensajeErrorGrupo, mensajeErrorGrupos,
  mensajeErrorMembresia, mensajeErrorMiembros, motivoSinPublicarEnGrupo, motivoSinUnirse, muestraBotonGrupo, nombreGrupo,
  puedePublicarEnGrupo, sugeridosDe, textoBotonGrupo, textoMiembroDesde, textoMiembros, textoTotalGrupos,
} from '../src/utils/grupos.ts';

const errorApi = (status, code, message = 'Mensaje de la API') => ({ name: 'ErrorApi', status, code, message });
const verificado = { _id: 'yo', isActive: true, emailVerifiedAt: '2026-01-01', specialties: ['cardiology'] };
const grupo = (extra = {}) => ({
  _id: 'g1', kind: 'especialidad', specialty: 'cardiology', name: { es: 'Cardiología', en: 'Cardiology' },
  membersCount: 3, member: false, memberSince: null, suggested: true, isActive: true, ...extra,
});

test('nombreGrupo: español, si no inglés, si no «Grupo»', () => {
  assert.equal(nombreGrupo({ name: { es: 'Cardiología', en: 'Cardiology' } }), 'Cardiología');
  assert.equal(nombreGrupo({ name: { es: '', en: 'Cardiology' } }), 'Cardiology');
  assert.equal(nombreGrupo(null), 'Grupo');
});

test('consultaGrupos: sin vacíos, texto recortado, mine=true y página > 1', () => {
  assert.deepEqual(consultaGrupos({ q: '  cardio   pedia ', specialty: 'cardiology', mine: true }, 3), {
    q: 'cardio pedia', specialty: 'cardiology', mine: 'true', page: 3,
  });
  assert.deepEqual(consultaGrupos({ q: '   ', specialty: 'NO VALE', mine: false }, 1), {});
  assert.equal(consultaGrupos({ q: 'x'.repeat(150) }).q.length, MAX_TEXTO_GRUPOS);
  assert.equal(hayFiltrosGrupos({ q: '', specialty: '', mine: false }), false);
  assert.equal(hayFiltrosGrupos({ mine: true }), true);
});

test('esSoloMios: ?mine=1 o true en la ruta', () => {
  assert.equal(esSoloMios('1'), true);
  assert.equal(esSoloMios(['true']), true);
  assert.equal(esSoloMios(undefined), false);
  assert.equal(esSoloMios('0'), false);
});

test('textos de contadores, botón y fecha de alta', () => {
  assert.equal(textoMiembros(1), '1 miembro');
  assert.equal(textoMiembros(0), '0 miembros');
  assert.equal(textoMiembros(undefined), '0 miembros');
  assert.equal(textoTotalGrupos(1), '1 grupo');
  assert.equal(textoTotalGrupos(54), '54 grupos');
  assert.equal(textoBotonGrupo(true), 'Salir del grupo');
  assert.equal(textoBotonGrupo(false), 'Unirme');
  assert.equal(textoBotonGrupo(true, true), 'Salir');
  assert.equal(textoMiembroDesde(new Date(2026, 11, 3, 12).toISOString()), 'Miembro desde el 3 de diciembre de 2026');
  assert.equal(textoMiembroDesde(null), 'Eres miembro');
  assert.equal(textoMiembroDesde('no es fecha'), 'Eres miembro');
});

test('motivoSinUnirse: sesión, email confirmado y título verificado', () => {
  assert.match(motivoSinUnirse(null), /Inicia sesión/);
  assert.match(motivoSinUnirse({ ...verificado, emailVerifiedAt: null }), /Confirma tu email/);
  assert.match(motivoSinUnirse({ ...verificado, isActive: false }), /título/);
  assert.equal(motivoSinUnirse(verificado), null);
  // Cuenta anterior a la verificación de email (sin el campo): no se bloquea.
  assert.equal(motivoSinUnirse({ _id: 'a', isActive: true }), null);
});

test('muestraBotonGrupo: salir siempre; unirse solo a grupos activos', () => {
  assert.equal(muestraBotonGrupo(grupo()), true);
  assert.equal(muestraBotonGrupo(grupo({ isActive: false })), false);
  assert.equal(muestraBotonGrupo(grupo({ isActive: false, member: true })), true);
  assert.equal(muestraBotonGrupo(null), false);
});

test('conRespuestaMembresia: contador de la API, fecha de alta y sugerido', () => {
  const ahora = new Date('2026-12-17T10:00:00.000Z');
  const dentro = conRespuestaMembresia(grupo(), { member: true, membersCount: 4 }, verificado, ahora);
  assert.equal(dentro.member, true);
  assert.equal(dentro.membersCount, 4);
  assert.equal(dentro.memberSince, ahora.toISOString());
  assert.equal(dentro.suggested, false);
  // Ya era miembro: conserva la fecha.
  const otraVez = conRespuestaMembresia({ ...dentro }, { member: true, membersCount: 4 }, verificado);
  assert.equal(otraVez.memberSince, ahora.toISOString());
  // Sale: vuelve a ser sugerido si es de una de mis especialidades.
  const fuera = conRespuestaMembresia(dentro, { member: false, membersCount: 3 }, verificado);
  assert.equal(fuera.member, false);
  assert.equal(fuera.memberSince, null);
  assert.equal(fuera.suggested, true);
  assert.equal(conRespuestaMembresia(grupo({ specialty: 'pediatrics' }), { member: false, membersCount: 1 }, verificado).suggested, false);
  // Sin contador en la respuesta: se conserva el anterior.
  assert.equal(conRespuestaMembresia(grupo(), { member: true }, verificado).membersCount, 3);
});

test('conCambiosGrupos: aplica los cambios por id', () => {
  const lista = [grupo(), grupo({ _id: 'g2' })];
  const r = conCambiosGrupos(lista, { g2: { member: true, membersCount: 9 } });
  assert.equal(r[0], lista[0]);
  assert.equal(r[1].member, true);
  assert.equal(r[1].membersCount, 9);
});

test('publicar en el grupo: miembros o administrador, en grupos activos', () => {
  assert.equal(puedePublicarEnGrupo(grupo({ member: true }), verificado), true);
  assert.equal(puedePublicarEnGrupo(grupo(), verificado), false);
  assert.equal(puedePublicarEnGrupo(grupo(), { ...verificado, role: 'admin' }), true);
  assert.equal(puedePublicarEnGrupo(grupo({ member: true, isActive: false }), verificado), false);
  assert.equal(motivoSinPublicarEnGrupo(grupo({ member: true }), verificado), null);
  assert.match(motivoSinPublicarEnGrupo(grupo(), verificado), /Únete al grupo/);
  assert.match(motivoSinPublicarEnGrupo(grupo(), { ...verificado, isActive: false }), /título/);
  assert.match(motivoSinPublicarEnGrupo(grupo({ isActive: false }), verificado), /desactivado/);
});

test('sugeridos: solo los marcados, sin repetir; especialidades válidas sin repetir', () => {
  const a = grupo();
  const b = grupo({ _id: 'g2', suggested: false });
  assert.deepEqual(sugeridosDe([[a, b], [a]]).map((g) => g._id), ['g1']);
  assert.deepEqual(especialidadesParaSugerir({ specialties: ['cardiology', 'cardiology', 'Mal Código'] }), ['cardiology']);
  assert.deepEqual(especialidadesParaSugerir(null), []);
});

test('destacadosInicio: los primeros y cuántos quedan', () => {
  const resultados = Array.from({ length: 8 }, (_, i) => grupo({ _id: `g${i}` }));
  assert.deepEqual(destacadosInicio({ resultados, total: 8 }, 6).resto, 2);
  assert.equal(destacadosInicio({ resultados, total: 8 }, 6).grupos.length, 6);
  assert.deepEqual(destacadosInicio(null), { grupos: [], resto: 0 });
});

test('conGrupoInicial: el del parámetro, si puedo publicar en él y no está ya', () => {
  const mio = grupo({ _id: 'm', member: true });
  assert.deepEqual(conGrupoInicial([mio], null, false).map((g) => g._id), ['m']);
  assert.deepEqual(conGrupoInicial([mio], mio, false).map((g) => g._id), ['m']);
  assert.deepEqual(conGrupoInicial([mio], grupo({ member: true }), false).map((g) => g._id), ['g1', 'm']);
  assert.deepEqual(conGrupoInicial([mio], grupo(), false).map((g) => g._id), ['m']);
  assert.deepEqual(conGrupoInicial([mio], grupo(), true).map((g) => g._id), ['g1', 'm']);
  assert.deepEqual(conGrupoInicial([mio], grupo({ isActive: false }), true).map((g) => g._id), ['m']);
});

test('esDelGrupo: la publicación nueva va a este grupo', () => {
  assert.equal(esDelGrupo({ group: { _id: 'g1' } }, 'g1'), true);
  assert.equal(esDelGrupo({ group: { _id: 'g2' } }, 'g1'), false);
  assert.equal(esDelGrupo({ group: null }, 'g1'), false);
});

test('mensajes de error por code', () => {
  assert.match(mensajeErrorMembresia(errorApi(403, 'NO_VERIFICADO')), /título/);
  assert.match(mensajeErrorMembresia(errorApi(403, 'EMAIL_NO_VERIFICADO')), /email/);
  assert.match(mensajeErrorMembresia(errorApi(409, 'GRUPO_INACTIVO')), /no admite/);
  assert.match(mensajeErrorMembresia(errorApi(404)), /ya no está disponible/);
  assert.match(mensajeErrorMembresia({ status: 429 }), /Demasiadas peticiones/);
  assert.equal(mensajeErrorMembresia(new Error('x')), 'No se pudo guardar el cambio. Inténtalo de nuevo.');
  assert.match(mensajeErrorGrupos(errorApi(400, 'FILTRO_INVALIDO')), /filtros/);
  assert.equal(mensajeErrorGrupos(errorApi(500, undefined, 'Error del servidor')), 'Error del servidor');
  assert.match(mensajeErrorGrupo(errorApi(404)), /no existe/);
  assert.equal(esGrupoNoDisponible(errorApi(404)), true);
  assert.equal(esGrupoNoDisponible(errorApi(400)), true);
  assert.equal(esGrupoNoDisponible(errorApi(500)), false);
  assert.match(mensajeErrorMiembros(errorApi(403, 'SOLO_MIEMBROS')), /Solo los miembros/);
});

test('en inglés (F9.11): miembros, fecha y botón', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(textoMiembros(1), '1 member');
  assert.equal(textoMiembros(5), '5 members');
  assert.equal(textoMiembroDesde(new Date(2026, 11, 3, 12).toISOString()), 'Member since 3 December 2026');
  assert.equal(textoBotonGrupo(false), 'Join');
  assert.equal(mensajeErrorGrupo(errorApi(404)), 'This group does not exist or is no longer available.');
});
