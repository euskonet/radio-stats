import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fechaLocal, leerCaptura } from '../src/capturas.js';
import { agrupar, desdeFecha, esDia } from '../src/estadisticas.js';
import { detectarIdioma } from '../src/idioma.js';
import { TEXTOS } from '../public/textos.js';
import { artistaPrincipal, limpiarDiscografica, mismoArtista, norm, parecido } from '../src/textos.js';

test('las colaboraciones no cambian la clave de una canción', () => {
  assert.equal(norm('Zer Izan (feat. X & Y)'), norm('Zer izan'));
  assert.equal(norm('Amor (Con Z)'), 'amor');
  assert.notEqual(norm('Aldapan gora'), norm('Aldapan gora (Remix)'));
  assert.equal(artistaPrincipal('Zetak feat. Olaia'), 'Zetak');
  assert.equal(artistaPrincipal('Daft Punk'), 'Daft Punk');
  assert.ok(parecido('Berri Txarrak', 'Berri Txarak') > 0.8);
  assert.ok(parecido('Huntza', 'Gatibu') < 0.3);
  assert.ok(mismoArtista('JADE & Lara Raj', 'JADE'));
  assert.equal(mismoArtista('Huntza', 'Zu'), false);
});

test('discográfica sin copyright ni distribuidora', () => {
  const casos = {
    '℗ 2020 Panda Artist / Oso Polita distributed by Altafonte': 'Panda Artist / Oso Polita',
    '℗ 2020 BULEGO': 'BULEGO',
    '℗ 2005 Only In Dreams': 'Only In Dreams',
    'Under exclusive license to Warner Records UK, a division of Warner Music UK Limited, ℗ 2023 Radical22 Limited': 'Warner Records UK',
    '℗ 2024 Sony Music Entertainment España, S.L.': 'Sony Music Entertainment España',
  };
  for (const [entrada, salida] of Object.entries(casos)) assert.equal(limpiarDiscografica(entrada), salida);
  assert.equal(limpiarDiscografica(undefined), null);
});

test('idioma de la letra', () => {
  assert.equal(detectarIdioma('Gaur ez dut nahi inor nire ondoan eta ez dakit zergatik baina zurekin egon nahi dut beti '.repeat(3)), 'eus');
  assert.equal(detectarIdioma('No quiero que me digas nada porque yo ya estoy muy lejos de ti y no hay vida '.repeat(3)), 'spa');
  assert.equal(detectarIdioma('I just want you to know that I am not the one for you and it is time '.repeat(3)), 'eng');
  assert.equal(detectarIdioma('lalala lalala'), null);
});

test('hora local con horario de invierno y de verano', () => {
  assert.deepEqual(fechaLocal(new Date('2026-12-31T23:30:00Z'), 'Europe/Madrid'), { fecha: '2027-01-01', hora: 0 });
  assert.deepEqual(fechaLocal(new Date('2026-07-01T21:59:00Z'), 'Europe/Madrid'), { fecha: '2026-07-01', hora: 23 });
  assert.equal(desdeFecha(7, 'Europe/Madrid', new Date('2027-01-03T10:00:00Z')), '2026-12-28');
});

test('la zona horaria se puede cambiar', () => {
  assert.deepEqual(fechaLocal(new Date('2026-12-31T23:30:00Z'), 'Atlantic/Canary'), { fecha: '2026-12-31', hora: 23 });
});

test('capturas no válidas', () => {
  assert.equal(leerCaptura({ ok: true, title: 'x', artist: 'y' }), null);
  assert.equal(leerCaptura({ ok: true, ts: '2026-12-29T10:00:00Z', title: 'x' }), null);
  assert.equal(leerCaptura({ ok: false, ts: '2999-01-01T00:00:00Z' }), null);
  assert.equal(leerCaptura({ ok: false, ts: '2026-12-29T10:00:00Z' }, Date.parse('2026-12-29T10:01:00Z'), 'Europe/Madrid').cancion, null);
});

test('agrupar suma, une mayúsculas y cuenta lo que tiene datos', () => {
  const filas = [{ n: 3, i: 'eus,spa' }, { n: 2, i: 'EUS' }, { n: 5, i: '' }];
  const r = agrupar(filas, (f) => (f.i ? f.i.split(',') : []));
  assert.equal(r.conDatos, 5);
  assert.deepEqual(r.lista.map((g) => g.n), [5, 3]);
});

test('los cuatro idiomas de la web tienen los mismos textos', () => {
  const forma = (o) => Object.entries(o).map(([k, v]) => (typeof v === 'object' && !Array.isArray(v) ? [k, forma(v)] : [k, typeof v])).sort();
  assert.deepEqual(Object.keys(TEXTOS), ['es', 'eu', 'en', 'fr']);
  for (const [idioma, textos] of Object.entries(TEXTOS)) assert.deepEqual(forma(textos), forma(TEXTOS.es), idioma);
});

test('días válidos', () => {
  assert.ok(esDia('2026-12-31'));
  for (const malo of ['2026-02-30', '2026-13-01', '31/12/2026', '2026-1-1', '']) assert.equal(esDia(malo), false);
});
