// Pruebas del feed y de publicar (F5.10) y de «me gusta»/comentarios (F5.11), `npm test`: mismos
// criterios que la web (src/logica/publicaciones.js, F5.06 y F5.07) sobre /posts, /feed, /like y /comments.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  avisoFotosSobran, camposPublicacion, disposicionFotos, esAutor, esCursorInvalido, esPublicacionNoDisponible, excesoPeticion,
  fechaPublicacion, huecosFotos, insertarArriba, MAX_BYTES_PUBLICACION, MAX_IMAGENES_PUBLICACION, MAX_TEXTO_PUBLICACION,
  mensajeErrorBorrar, mensajeErrorEditar, mensajeErrorFeed, mensajeErrorPublicar, motivoSinPublicar, nombreGrupo,
  opcionesEventoPublicacion, puedeBorrarPublicacion, puedeEditarPublicacion, sinPublicacion, sustituir,
  unirPublicaciones, validarEdicion, validarPublicacion,
  conComentarios, conMeGusta, conMeGustaDe, conRespuestaMeGusta, etiquetaMeGusta, MAX_TEXTO_COMENTARIO, mensajeErrorBorrarComentario,
  mensajeErrorComentar, mensajeErrorComentarios, mensajeErrorMeGusta, mensajeErrorPublicacion, motivoSinInteractuar,
  paginaSiguienteComentarios, POR_PAGINA_COMENTARIOS, textoBotonComentarios, textoMeGusta, textoQuedanComentario,
  unirComentarios, validarComentario,
} from '../src/utils/publicaciones.ts';

const errorApi = (status, code, message = 'Mensaje de la API') => ({ name: 'ErrorApi', status, code, message });

test('límites como la API (post.model.js) y nginx', () => {
  assert.equal(MAX_TEXTO_PUBLICACION, 3000);
  assert.equal(MAX_IMAGENES_PUBLICACION, 4);
  assert.equal(MAX_BYTES_PUBLICACION, 9.5 * 1024 * 1024);
});

test('motivoSinPublicar: email y título verificados', () => {
  assert.match(motivoSinPublicar(null), /Inicia sesión/);
  assert.match(motivoSinPublicar({ _id: 'u', isActive: true, emailVerifiedAt: null }), /Confirma tu email/);
  assert.match(motivoSinPublicar({ _id: 'u', isActive: false, emailVerifiedAt: '2026-01-01' }), /título/);
  assert.equal(motivoSinPublicar({ _id: 'u', isActive: true, emailVerifiedAt: '2026-01-01' }), null);
  // Cuenta antigua sin el campo: no se bloquea.
  assert.equal(motivoSinPublicar({ _id: 'u', isActive: true }), null);
});

test('validarPublicacion: texto o fotos, sin pasar los límites', () => {
  assert.match(validarPublicacion({ texto: '   ', fotos: 0 }), /Escribe algo/);
  assert.equal(validarPublicacion({ texto: '', fotos: 1 }), null);
  assert.equal(validarPublicacion({ texto: ' Hola ', fotos: 0 }), null);
  assert.match(validarPublicacion({ texto: 'a'.repeat(3001) }), /3000 caracteres \(llevas 3001\)/);
  assert.equal(validarPublicacion({ texto: ` ${'a'.repeat(3000)} ` }), null);
  assert.match(validarPublicacion({ texto: 'x', fotos: 5 }), /como mucho 4 fotos/);
});

test('huecos y aviso de fotos que sobran', () => {
  assert.equal(huecosFotos(0), 4);
  assert.equal(huecosFotos(3), 1);
  assert.equal(huecosFotos(6), 0);
  assert.equal(avisoFotosSobran(0), '');
  assert.match(avisoFotosSobran(1), /una se ha quedado fuera/);
  assert.match(avisoFotosSobran(3), /3 se han quedado fuera/);
});

test('excesoPeticion: la suma de las fotos reducidas cabe en 9,5 MB', () => {
  const mb = 1024 * 1024;
  assert.equal(excesoPeticion([]), null);
  assert.equal(excesoPeticion([2 * mb, 2 * mb, 2 * mb, 3.5 * mb]), null);
  assert.match(excesoPeticion([3 * mb, 3 * mb, 3 * mb, 1 * mb]), /pesan demasiado juntas \(10 MB; máximo 9,5 MB\)/);
  // Tamaño desconocido: cuenta 0.
  assert.equal(excesoPeticion([null, undefined, 9 * mb]), null);
});

test('camposPublicacion: sin vacíos y con el texto recortado', () => {
  assert.deepEqual(camposPublicacion({ texto: '  ', evento: '', grupo: null }), {});
  assert.deepEqual(camposPublicacion({ texto: ' Hola ', evento: 'e1', grupo: 'g1' }), { text: 'Hola', event: 'e1', group: 'g1' });
});

test('validarEdicion: sin fotos no puede quedar vacía', () => {
  assert.match(validarEdicion(' ', { images: [] }), /necesita texto/);
  assert.equal(validarEdicion('', { images: [{ url: 'https://x/1.jpg' }] }), null);
  assert.match(validarEdicion('a'.repeat(3001), { images: [] }), /3000/);
});

test('permisos: editar el autor; borrar el autor o un administrador', () => {
  const p = { author: { _id: 'a1' } };
  assert.equal(esAutor(p, { _id: 'a1' }), true);
  assert.equal(esAutor({ author: 'a1' }, { _id: 'a1' }), true);
  assert.equal(esAutor(p, null), false);
  assert.equal(puedeEditarPublicacion(p, { _id: 'a1' }), true);
  assert.equal(puedeEditarPublicacion(p, { _id: 'x', role: 'admin' }), false);
  assert.equal(puedeBorrarPublicacion(p, { _id: 'x', role: 'admin' }), true);
  assert.equal(puedeBorrarPublicacion(p, { _id: 'x', role: 'user' }), false);
});

test('listas: unir sin repetir, insertar arriba, sustituir y quitar', () => {
  const a = { _id: 'a', v: 1 };
  const b = { _id: 'b', v: 1 };
  const c = { _id: 'c', v: 1 };
  assert.deepEqual(unirPublicaciones([a, b], [b, c]).map((p) => p._id), ['a', 'b', 'c']);
  assert.deepEqual(insertarArriba([a, b], c).map((p) => p._id), ['c', 'a', 'b']);
  assert.deepEqual(insertarArriba([a, b], { _id: 'b', v: 2 }), [{ _id: 'b', v: 2 }, a]);
  assert.deepEqual(sustituir([a, b], { _id: 'b', v: 2 }), [a, { _id: 'b', v: 2 }]);
  assert.deepEqual(sinPublicacion([a, b, c], 'b').map((p) => p._id), ['a', 'c']);
});

test('nombreGrupo', () => {
  assert.equal(nombreGrupo({ name: { es: 'Cardiología', en: 'Cardiology' } }), 'Cardiología');
  assert.equal(nombreGrupo({ name: { es: '', en: 'Cardiology' } }), 'Cardiology');
  assert.equal(nombreGrupo(null), 'Grupo');
});

// ── «Me gusta» y comentarios (F5.11) ─────────────────────────────────────────────────────────
test('límites de comentarios como la API (comment.model.js)', () => {
  assert.equal(MAX_TEXTO_COMENTARIO, 1000);
  assert.equal(POR_PAGINA_COMENTARIOS, 20);
});

test('motivoSinInteractuar: email y título verificados', () => {
  assert.match(motivoSinInteractuar(null), /Inicia sesión/);
  assert.match(motivoSinInteractuar({ _id: 'u', isActive: true, emailVerifiedAt: null }), /Confirma tu email/);
  assert.match(motivoSinInteractuar({ _id: 'u', isActive: false, emailVerifiedAt: '2026-01-01' }), /título/);
  assert.equal(motivoSinInteractuar({ _id: 'u', isActive: true, emailVerifiedAt: '2026-01-01' }), null);
  assert.equal(motivoSinInteractuar({ _id: 'u', isActive: true }), null);
});

test('«me gusta» optimista, respuesta de la API y vuelta atrás', () => {
  const p = { _id: 'p', likedByMe: false, likesCount: 2, commentsCount: 1 };
  const dado = conMeGusta(p, true);
  assert.deepEqual(dado, { _id: 'p', likedByMe: true, likesCount: 3, commentsCount: 1 });
  assert.equal(conMeGusta(dado, true), dado); // ya estaba: sin cambios
  assert.deepEqual(conMeGusta({ ...p, likedByMe: true, likesCount: 0 }, false), { ...p, likedByMe: false, likesCount: 0 });
  // La API manda (otro usuario dio «me gusta» a la vez).
  assert.deepEqual(conRespuestaMeGusta(dado, { likedByMe: true, likesCount: 5 }), { ...dado, likesCount: 5 });
  assert.deepEqual(conRespuestaMeGusta(dado, null), { ...dado, likedByMe: false, likesCount: 0 });
  // Si falla, vuelve a como estaba sin tocar lo demás (p. ej. un comentario añadido mientras).
  assert.deepEqual(conMeGustaDe({ ...dado, commentsCount: 2 }, p), { ...p, commentsCount: 2 });
});

test('conComentarios: delta y total', () => {
  const p = { _id: 'p', commentsCount: 2 };
  assert.equal(conComentarios(p, { delta: 1 }).commentsCount, 3);
  assert.equal(conComentarios(p, { delta: -5 }).commentsCount, 0);
  assert.equal(conComentarios(p, { total: 7 }).commentsCount, 7);
  assert.equal(conComentarios(p, { total: 2 }), p); // sin cambios, el mismo objeto
  assert.equal(conComentarios({ _id: 'q' }, { delta: 1 }).commentsCount, 1);
});

test('validarComentario y contador de caracteres', () => {
  assert.match(validarComentario('   '), /Escribe el comentario/);
  assert.equal(validarComentario(` ${'a'.repeat(1000)} `), null);
  assert.match(validarComentario('a'.repeat(1001)), /1000 caracteres \(llevas 1001\)/);
  assert.equal(textoQuedanComentario('hola'), '');
  assert.equal(textoQuedanComentario('a'.repeat(850)), 'Quedan 150 caracteres');
  assert.equal(textoQuedanComentario('a'.repeat(1003)), 'Sobran 3 caracteres');
});

test('paginación de comentarios: página siguiente según los cargados y unión sin repetir', () => {
  assert.equal(paginaSiguienteComentarios(0), 1);
  assert.equal(paginaSiguienteComentarios(19), 1);
  assert.equal(paginaSiguienteComentarios(20), 2);
  // Tras comentar uno (21 en pantalla), la página 2 repite el último de la 1: se une por _id.
  assert.equal(paginaSiguienteComentarios(21), 2);
  assert.equal(paginaSiguienteComentarios(-3), 1);
  const a = { _id: 'a' }, b = { _id: 'b' }, c = { _id: 'c' };
  assert.deepEqual(unirComentarios([a, b], [b, c]), [a, b, c]);
});

test('textos de la barra de acciones', () => {
  assert.equal(textoMeGusta({ likesCount: 0 }), 'Me gusta');
  assert.equal(textoMeGusta({ likesCount: 4 }), '4');
  assert.equal(etiquetaMeGusta({ likesCount: 1 }), 'Me gusta (1 persona)');
  assert.equal(etiquetaMeGusta({ likesCount: 3 }), 'Me gusta (3 personas)');
  assert.equal(etiquetaMeGusta({}), 'Me gusta');
  assert.equal(textoBotonComentarios({ commentsCount: 0 }), 'Comentar');
  assert.equal(textoBotonComentarios({ commentsCount: 1 }), '1 comentario');
  assert.equal(textoBotonComentarios({ commentsCount: 12 }), '12 comentarios');
});

test('mensajes de error de «me gusta» y comentarios por code', () => {
  assert.match(mensajeErrorMeGusta(errorApi(403, 'NO_VERIFICADO')), /título/);
  assert.match(mensajeErrorMeGusta(errorApi(403, 'EMAIL_NO_VERIFICADO')), /Confirma tu email/);
  assert.match(mensajeErrorMeGusta(errorApi(404, undefined)), /ya no está disponible/);
  assert.match(mensajeErrorMeGusta({}), /No se pudo guardar/);
  assert.match(mensajeErrorComentar(errorApi(429, 'DEMASIADOS_COMENTARIOS')), /máximo de comentarios/);
  assert.match(mensajeErrorComentar(errorApi(400, 'COMENTARIO_INVALIDO')), /1000 caracteres/);
  assert.match(mensajeErrorComentar(errorApi(429, undefined)), /Demasiadas peticiones/);
  assert.match(mensajeErrorComentar(errorApi(404, undefined)), /ya no está disponible/);
  assert.match(mensajeErrorBorrarComentario(errorApi(403, 'NO_ES_TU_COMENTARIO')), /Solo el autor/);
  assert.match(mensajeErrorComentarios(errorApi(400, 'PAGINA_INVALIDA')), /más comentarios/);
  assert.match(mensajeErrorComentarios({}), /No se pudieron cargar los comentarios/);
  assert.match(mensajeErrorPublicacion(errorApi(400, undefined)), /no existe o ya no está disponible/);
  assert.match(mensajeErrorPublicacion(errorApi(404, undefined)), /no existe o ya no está disponible/);
  assert.equal(mensajeErrorPublicacion(errorApi(500, undefined, 'Error del servidor')), 'Error del servidor');
});

test('fechaPublicacion: relativa y después la fecha (sin Intl)', () => {
  const ahora = new Date(2026, 11, 17, 12, 0, 0);
  const hace = (ms) => new Date(ahora.getTime() - ms).toISOString();
  assert.equal(fechaPublicacion(hace(20 * 1000), ahora), 'ahora');
  assert.equal(fechaPublicacion(hace(5 * 60000), ahora), 'hace 5 min');
  assert.equal(fechaPublicacion(hace(3 * 3600000), ahora), 'hace 3 h');
  assert.equal(fechaPublicacion(hace(30 * 3600000), ahora), 'ayer');
  assert.equal(fechaPublicacion(hace(4 * 86400000), ahora), 'hace 4 días');
  assert.equal(fechaPublicacion(new Date(2026, 10, 2, 9).toISOString(), ahora), '2 nov');
  assert.equal(fechaPublicacion(new Date(2025, 8, 30, 9).toISOString(), ahora), '30 sept 2025');
  assert.equal(fechaPublicacion('no es fecha', ahora), '');
});

test('opcionesEventoPublicacion: publicados y el elegido primero sin repetir', () => {
  const voy = [
    { _id: 'e1', title: 'Congreso', status: 'publicado' },
    { _id: 'e2', title: 'Cancelado', status: 'cancelado' },
    { _id: 'e3', title: 'Jornada', status: 'publicado' },
  ];
  assert.deepEqual(opcionesEventoPublicacion(voy), [{ valor: 'e1', texto: 'Congreso' }, { valor: 'e3', texto: 'Jornada' }]);
  assert.deepEqual(
    opcionesEventoPublicacion(voy, { _id: 'e3', title: 'Jornada', status: 'publicado' }).map((o) => o.valor),
    ['e3', 'e1'],
  );
  assert.deepEqual(opcionesEventoPublicacion(voy, { _id: 'e9', title: 'Pendiente', status: 'pendiente' }).map((o) => o.valor), ['e1', 'e3']);
});

test('disposicionFotos: rejilla de 1 a 4 fotos dentro del ancho', () => {
  assert.deepEqual(disposicionFotos([], 300), { celdas: [], alto: 0 });
  // Una: su proporción, limitada entre 16:9 y 3:4.
  assert.equal(disposicionFotos([{ width: 1600, height: 900 }], 320).alto, 180);
  assert.equal(disposicionFotos([{ width: 900, height: 1600 }], 300).alto, 400);
  assert.equal(disposicionFotos([{}], 400).alto, 300);
  for (const n of [2, 3, 4]) {
    const { celdas, alto } = disposicionFotos(Array.from({ length: n }, () => ({})), 304, 4);
    assert.equal(celdas.length, n);
    for (const c of celdas) {
      assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.ancho <= 304.001 && c.y + c.alto <= alto + 0.001, `celda fuera con ${n} fotos`);
    }
  }
  assert.equal(disposicionFotos(Array.from({ length: 6 }, () => ({})), 304).celdas.length, 4);
});

test('mensajes de error por code', () => {
  assert.match(mensajeErrorPublicar(errorApi(429, 'DEMASIADAS_PUBLICACIONES')), /máximo de publicaciones/);
  assert.match(mensajeErrorPublicar(errorApi(403, 'NO_ERES_MIEMBRO')), /miembro de ese grupo/);
  assert.match(mensajeErrorPublicar(errorApi(400, 'EVENTO_NO_DISPONIBLE')), /evento ya no admite/);
  assert.match(mensajeErrorPublicar(errorApi(413, undefined)), /pesan demasiado/);
  assert.match(mensajeErrorPublicar(errorApi(429, undefined)), /Demasiadas peticiones/);
  assert.equal(mensajeErrorPublicar(errorApi(500, undefined, 'Error en el servidor.')), 'Error en el servidor.');
  assert.match(mensajeErrorPublicar(new Error('x')), /No se pudo publicar/);
  assert.match(mensajeErrorEditar(errorApi(403, 'NO_ES_TU_PUBLICACION')), /Solo el autor puede editar/);
  assert.match(mensajeErrorBorrar(errorApi(403, 'NO_ES_TU_PUBLICACION')), /Solo el autor puede borrar/);
  assert.match(mensajeErrorFeed(errorApi(400, 'CURSOR_INVALIDO')), /desde el principio/);
  assert.equal(esCursorInvalido(errorApi(400, 'CURSOR_INVALIDO')), true);
  assert.equal(esCursorInvalido(null), false);
  assert.equal(esPublicacionNoDisponible(errorApi(404)), true);
  assert.equal(esPublicacionNoDisponible(errorApi(403)), false);
});

test('en inglés (F9.11): fechas, plurales, nombre del grupo y errores', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  const ahora = new Date(2026, 5, 15, 12);
  assert.equal(fechaPublicacion(new Date(2026, 5, 15, 11, 55).toISOString(), ahora), '5 min ago');
  assert.equal(fechaPublicacion(new Date(2026, 5, 14, 11).toISOString(), ahora), 'yesterday');
  assert.equal(fechaPublicacion(new Date(2026, 0, 3, 12).toISOString(), ahora), '3 Jan');
  assert.equal(fechaPublicacion(new Date(2025, 11, 3, 12).toISOString(), ahora), '3 Dec 2025');
  assert.equal(textoBotonComentarios({ commentsCount: 1 }), '1 comment');
  assert.equal(textoBotonComentarios({ commentsCount: 3 }), '3 comments');
  assert.equal(nombreGrupo({ name: { es: 'Cardiología', en: 'Cardiology' } }), 'Cardiology');
  assert.equal(nombreGrupo({ name: { es: 'Cardiología', en: '' } }), 'Cardiología');
  assert.equal(mensajeErrorPublicar(errorApi(400, 'DEMASIADAS_IMAGENES')), `You can add at most ${MAX_IMAGENES_PUBLICACION} photos.`);
  assert.equal(motivoSinPublicar(null), 'Log in to post.');
});
