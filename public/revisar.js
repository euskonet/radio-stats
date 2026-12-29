import { numero, pedir, t, traducir } from './comun.js';

const r = t.revisar;
const buscar = document.getElementById('buscar');
const aviso = document.getElementById('aviso');
const lista = document.getElementById('lista');
buscar.clave.value = sessionStorage.getItem('clave') ?? ''; // se olvida al cerrar la pestaña

const api = (ruta, opciones = {}) => pedir(ruta, { ...opciones, headers: { Authorization: `Bearer ${buscar.clave.value}` } });

function motivo(error) {
  return { 400: r.idiomaMal, 401: r.claveMal }[error.estado] ?? r.fallo;
}

function campo(nombre, etiqueta, valor) {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { name: nombre, value: valor ?? '' });
  label.append(etiqueta, input);
  return label;
}

function ficha(c) {
  const form = Object.assign(document.createElement('form'), { className: 'panel' });
  const titulo = Object.assign(document.createElement('p'), { textContent: `${c.titulo} · ${c.artista} (${numero(c.veces)})` });
  titulo.style.flexBasis = '100%';
  const boton = Object.assign(document.createElement('button'), { className: 'principal', textContent: r.guardar });
  form.append(titulo, campo('discografica', r.discografica, c.discografica), campo('idioma', r.idioma, c.idioma), boton);
  form.oninput = () => { boton.textContent = r.guardar; };
  form.onsubmit = async (e) => {
    e.preventDefault();
    // Solo se envía lo que ha cambiado: lo demás sigue siendo automático
    const cambios = {};
    for (const k of ['discografica', 'idioma']) {
      const valor = form.elements[k].value.trim() || null;
      if (valor !== (c[k] ?? null)) cambios[k] = valor;
    }
    if (!Object.keys(cambios).length) return;
    boton.disabled = true;
    try {
      await api('/api/canciones', { method: 'POST', body: JSON.stringify({ id: c.id, manual: true, ...cambios }) });
      Object.assign(c, cambios);
      boton.textContent = r.guardado;
      aviso.textContent = '';
    } catch (err) {
      aviso.textContent = `${c.titulo}: ${motivo(err)}`;
    } finally {
      boton.disabled = false;
    }
  };
  return form;
}

buscar.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const { canciones } = await api(`/api/canciones?${new URLSearchParams({ q: buscar.q.value })}`);
    sessionStorage.setItem('clave', buscar.clave.value);
    lista.replaceChildren(...canciones.map(ficha));
    aviso.textContent = canciones.length ? '' : r.ninguna;
  } catch (err) {
    lista.replaceChildren();
    aviso.textContent = motivo(err);
  }
};

traducir();
document.title = r.pagina;
document.getElementById('codigos').textContent = Object.entries(t.idiomas).map(([codigo, nombre]) => `${codigo} (${nombre})`).join(', ');
