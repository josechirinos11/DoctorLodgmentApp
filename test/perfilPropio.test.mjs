// Pruebas del perfil propio (F1.13, `npm test`): mismos límites y criterios que la web.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  IDIOMAS, LIMITES_PERFIL, MAX_IDIOMAS, TEXTO_VERIFICACION, datosPerfilForm, esUrl, estadoVerificacion, filtrarOpciones,
  formPerfil, hayCambios, iniciales, nombreCompleto, nombreIdioma, opcionesIdioma, validarPerfil,
} from '../src/utils/perfil.ts';

const usuario = {
  name: 'Ana', lastName: 'Pérez', phone: '', city: 'Madrid', country: 'España', address: '', idNumber: '',
  specialties: ['cardiology'], languages: ['es', 'en'], bio: 'Hola', workplace: 'Hospital',
  licenseCountry: '', licenseBody: '', licenseNumber: '', email: 'ana@example.com', profileImage: '',
};

test('mismos límites que la web y la API (F1.02)', () => {
  assert.equal(MAX_IDIOMAS, 10);
  assert.deepEqual(LIMITES_PERFIL, { bio: 500, workplace: 150, licenseCountry: 100, licenseBody: 150, licenseNumber: 50 });
  assert.equal(IDIOMAS.length, 42);
  assert.ok(IDIOMAS.every((c) => /^[a-z]{2,3}$/.test(c)));
});

test('nombreIdioma: nombres fijos en español (Hermes no tiene Intl.DisplayNames)', () => {
  assert.equal(nombreIdioma('es'), 'Español');
  assert.equal(nombreIdioma('eu'), 'Euskera');
  assert.equal(nombreIdioma(''), '');
  // Fuera de la lista: Intl si existe (en Node sí), si no el código en mayúsculas.
  assert.ok(['Quechua', 'QU'].includes(nombreIdioma('qu')));
});

test('opcionesIdioma: ordenadas por nombre e incluye los elegidos fuera de la lista', () => {
  const op = opcionesIdioma(['qu', 'MAL']);
  assert.equal(op.length, 43);
  assert.equal(op[0].valor, 'de'); // Alemán
  assert.ok(op.some((o) => o.valor === 'qu'));
  assert.ok(!op.some((o) => o.valor === 'MAL'));
  assert.deepEqual(filtrarOpciones(op, 'ingles').map((o) => o.valor), ['en']);
  assert.equal(filtrarOpciones(op, '').length, op.length);
});

test('formPerfil y datosPerfilForm: vacíos como texto y recortados al enviar', () => {
  const f = formPerfil({ ...usuario, bio: undefined, languages: ['es', 3, ''] });
  assert.equal(f.bio, '');
  assert.deepEqual(f.languages, ['es']);
  assert.equal('email' in f, false);
  const d = datosPerfilForm({ ...f, name: '  Ana  ', workplace: ' H ' });
  assert.equal(d.name, 'Ana');
  assert.equal(d.workplace, 'H');
  assert.equal(formPerfil(null).name, '');
});

test('hayCambios: solo si cambia lo que se enviaría', () => {
  const f = formPerfil(usuario);
  assert.equal(hayCambios(f, usuario), false);
  assert.equal(hayCambios({ ...f, city: ' Madrid ' }, usuario), false);
  assert.equal(hayCambios({ ...f, city: 'Sevilla' }, usuario), true);
  assert.equal(hayCambios({ ...f, languages: ['es'] }, usuario), true);
});

test('validarPerfil: nombre obligatorio y límites de la web', () => {
  const f = formPerfil(usuario);
  assert.equal(validarPerfil(f), null);
  assert.equal(validarPerfil({ ...f, lastName: ' ' }), 'Escribe tu nombre y tus apellidos.');
  assert.equal(validarPerfil({ ...f, specialties: ['a', 'b', 'c', 'd'] }), 'Elige como mucho 3 especialidades.');
  assert.equal(validarPerfil({ ...f, languages: IDIOMAS.slice(0, 11) }), 'Elige como mucho 10 idiomas.');
  assert.equal(validarPerfil({ ...f, languages: ['ES'] }), 'Hay un idioma no válido.');
  assert.equal(validarPerfil({ ...f, bio: 'x'.repeat(501) }), 'La biografía admite como máximo 500 caracteres.');
  assert.equal(validarPerfil({ ...f, bio: `${'x'.repeat(500)}  ` }), null);
  assert.equal(validarPerfil({ ...f, licenseNumber: '1'.repeat(51) }), 'El número de colegiado admite como máximo 50 caracteres.');
});

test('estadoVerificacion: como la web', () => {
  assert.equal(estadoVerificacion({ isActive: true, verificationStatus: 'pendiente' }), 'verificado');
  assert.equal(estadoVerificacion({ verificationStatus: 'rechazado' }), 'rechazado');
  assert.equal(estadoVerificacion({ verificationStatus: 'pendiente' }), 'pendiente');
  assert.equal(estadoVerificacion({ verificationStatus: 'verificado', isActive: false }), 'sin_titulo');
  assert.equal(estadoVerificacion({ titleMedicineImage: 'https://res.cloudinary.com/x.jpg' }), 'pendiente');
  assert.equal(estadoVerificacion(null), 'sin_titulo');
  assert.equal(TEXTO_VERIFICACION.verificado, 'Colegiación verificada');
});

test('nombre, iniciales y URL de imagen', () => {
  assert.equal(nombreCompleto({ name: ' Ana ', lastName: 'Pérez' }), 'Ana Pérez');
  assert.equal(nombreCompleto({ name: '', lastName: '' }), '');
  assert.equal(iniciales({ name: 'ana', lastName: 'pérez' }), 'AP');
  assert.equal(iniciales(null), '?');
  assert.equal(esUrl('https://res.cloudinary.com/a.jpg'), true);
  assert.equal(esUrl(''), false);
  assert.equal(esUrl('file:///a.jpg'), false);
});

test('en inglés (F9.11): nombres de idioma, verificación y validación traducidos', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(nombreIdioma('es'), 'Spanish');
  assert.equal(nombreIdioma('de'), 'German');
  assert.equal(opcionesIdioma()[0].texto, 'Arabic');
  assert.equal(TEXTO_VERIFICACION.verificado, 'Medical licence verified');
  assert.equal(validarPerfil({ ...formPerfil(usuario), name: '' }), 'Enter your first name and surname.');
  assert.equal(validarPerfil({ ...formPerfil(usuario), languages: IDIOMAS.slice(0, 11) }), 'Choose at most 10 languages.');
});
