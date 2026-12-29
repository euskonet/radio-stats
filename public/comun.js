// Lo que comparten todas las páginas: el idioma de la web y el nombre de la emisora.
import { TEXTOS } from './textos.js';

function elegirLengua() {
  const elegida = localStorage.getItem('lengua');
  const candidatas = [elegida, ...navigator.languages.map((l) => l.slice(0, 2).toLowerCase())];
  return candidatas.find((l) => Object.hasOwn(TEXTOS, l)) ?? 'es';
}

export const lengua = elegirLengua();
export const t = TEXTOS[lengua];
document.documentElement.lang = lengua;

export async function pedir(ruta, opciones) {
  const r = await fetch(ruta, opciones);
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { estado: r.status });
  return r.json();
}

export const radio = await pedir('/api/ajustes').then((a) => a.radio, () => 'Radio');

/** Rellena los elementos con data-t («portada.enlace») y pone el selector de idioma en .lenguas. */
export function traducir() {
  for (const e of document.querySelectorAll('[data-t]')) {
    const texto = e.dataset.t.split('.').reduce((o, k) => o[k], t);
    e.textContent = typeof texto === 'function' ? texto(radio) : texto;
  }
  const botones = Object.entries(TEXTOS).map(([codigo, { lengua: nombre }]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: codigo.toUpperCase(), title: nombre, lang: codigo });
    b.setAttribute('aria-label', nombre);
    b.setAttribute('aria-pressed', codigo === lengua);
    b.onclick = () => {
      localStorage.setItem('lengua', codigo);
      location.reload();
    };
    return b;
  });
  document.querySelector('.lenguas').append(...botones);
}

const formatoNumero = new Intl.NumberFormat(t.formato);
export const numero = (n) => formatoNumero.format(n);

const formatoHora = new Intl.DateTimeFormat(t.formato, { hour: '2-digit', minute: '2-digit' });
export const hora = (fecha) => formatoHora.format(fecha);

/** Fecha «AAAA-MM-DD» en largo. En euskera, en cifras: no todos los navegadores saben escribirla. */
export function dia(iso) {
  if (lengua === 'eu') return iso.replaceAll('-', '/');
  return new Intl.DateTimeFormat(t.formato, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
}
