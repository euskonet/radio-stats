import { dia, hora, numero, pedir, radio, t, traducir } from './comun.js';

const d = t.datos;
const VISIBLES = 10;
const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;
const botones = [...document.querySelectorAll('[data-periodo]')];
const aviso = document.getElementById('aviso');
const contenido = document.getElementById('contenido');
const selectorDia = document.getElementById('dia');

function el(etiqueta, props = {}, ...hijos) {
  const e = Object.assign(document.createElement(etiqueta), props);
  e.append(...hijos);
  return e;
}

const idioma = (codigo) => t.idiomas[codigo] ?? codigo;
const porcentaje = (n, total) => d.porcentaje(numero(Math.round((100 * n) / total)));
const emisiones = (n) => d.emisiones(n, numero(n));

function barras(titulo, { lista }, total, { nota, nombre = (g) => g.nombre } = {}) {
  const panel = el('section', { className: 'panel' }, el('h2', { textContent: titulo }));
  if (nota) panel.append(el('p', { className: 'nota', textContent: nota }));
  if (!lista.length) {
    panel.append(el('p', { className: 'suave', textContent: d.sinDatos }));
    return panel;
  }
  const filas = lista.map((g, i) => {
    const barra = el('div', { className: 'barra' });
    barra.style.width = `${(100 * g.n) / lista[0].n}%`;
    const texto = el('span', {}, nombre(g));
    if (g.detalle) texto.append(el('span', { className: 'suave', textContent: ` · ${g.detalle}` }));
    return el('li', { title: `${emisiones(g.n)}, ${d.delTotal(porcentaje(g.n, total))}`, hidden: i >= VISIBLES },
      el('div', { className: 'fila' }, texto, el('span', { textContent: numero(g.n) })), barra);
  });
  panel.append(el('ol', { className: 'barras' }, ...filas));
  if (filas.length > VISIBLES) {
    const mas = el('button', { className: 'mas', textContent: d.mas(filas.length - VISIBLES) });
    mas.onclick = () => {
      filas.forEach((f) => { f.hidden = false; });
      mas.remove();
    };
    panel.append(mas);
  }
  return panel;
}

function horas(porHora) {
  const maximo = Math.max(...porHora, 1);
  const franja = (h) => `${h}:00–${h}:59`;
  return el('section', { className: 'panel' },
    el('h2', { textContent: d.horas }),
    el('p', { className: 'nota', textContent: d.maximo(emisiones(maximo)) }),
    el('div', { className: 'horas' }, ...porHora.map((n, h) => {
      const texto = `${franja(h)}: ${emisiones(n)}`;
      const barra = el('i');
      barra.style.height = `${(100 * n) / maximo}%`;
      const columna = el('div', { className: 'hora', tabIndex: 0 }, el('span', { textContent: texto }), barra);
      columna.setAttribute('role', 'img');
      columna.setAttribute('aria-label', texto);
      return columna;
    })),
    el('div', { className: 'eje', ariaHidden: 'true' }, ...porHora.map((_, h) => el('span', { textContent: h % 6 ? '' : h }))),
    el('details', {}, el('summary', { textContent: d.tabla }),
      el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: d.hora }), el('th', { textContent: d.columna }))),
        el('tbody', {}, ...porHora.map((n, h) => el('tr', {}, el('td', { textContent: franja(h) }), el('td', { textContent: numero(n) })))))));
}

function porOrden({ lista, zona }) {
  const hora = new Intl.DateTimeFormat(t.formato, { hour: '2-digit', minute: '2-digit', timeZone: zona });
  const celdas = (etiqueta, ...textos) => el('tr', {}, ...textos.map((textContent) => el(etiqueta, { textContent })));
  const tabla = el('div', { className: 'lista', tabIndex: 0 }, el('table', {},
    el('thead', {}, celdas('th', d.hora, d.cancion, d.artista)),
    el('tbody', {}, ...lista.map((e) => celdas('td', hora.format(new Date(e.inicio)), e.titulo, e.artista)))));
  tabla.setAttribute('role', 'region');
  tabla.setAttribute('aria-label', d.orden);
  return el('section', { className: 'panel' }, el('h2', { textContent: d.orden }), tabla);
}

function cifra(n, texto) {
  return el('div', {}, el('strong', { textContent: numero(n) }), el('span', { className: 'suave', textContent: texto }));
}

function pintar(datos) {
  const total = datos.emisiones;
  const cobertura = (g) => d.cobertura(porcentaje(g.conDatos, total));
  contenido.replaceChildren(
    el('div', { className: 'cifras' }, cifra(total, d.cifras.emisiones), cifra(datos.canciones.distintos, d.cifras.canciones),
      cifra(datos.artistas.distintos, d.cifras.artistas)),
    ...(datos.lista ? [porOrden(datos)] : []),
    el('div', { className: 'rejilla' },
      barras(d.artistas, datos.artistas, total),
      barras(d.canciones, datos.canciones, total),
      barras(d.idiomas, datos.idiomas, total, { nota: `${cobertura(datos.idiomas)} ${d.variosIdiomas}`, nombre: (g) => idioma(g.nombre) }),
      barras(d.discograficas, datos.discograficas, total, { nota: cobertura(datos.discograficas) })),
    horas(datos.horas),
  );
}

let ultimaPeticion = 0;
/** «que» es un periodo o un día «AAAA-MM-DD». */
async function cargar(que) {
  const peticion = ++ultimaPeticion;
  botones.forEach((b) => b.setAttribute('aria-pressed', b.dataset.periodo === que));
  const esDia = ES_DIA.test(que);
  selectorDia.value = esDia ? que : '';
  selectorDia.parentElement.classList.toggle('elegido', esDia);
  aviso.textContent = t.cargando;
  try {
    const datos = await pedir(`/api/estadisticas?${esDia ? 'dia' : 'periodo'}=${que}`);
    if (peticion !== ultimaPeticion) return; // ya se ha elegido otro periodo
    selectorDia.min = datos.primero ?? '';
    selectorDia.max = new Intl.DateTimeFormat('en-CA', { timeZone: datos.zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    contenido.hidden = !datos.emisiones;
    if (!datos.emisiones) {
      aviso.textContent = d.vacio;
      return;
    }
    pintar(datos);
    const desde = que === 'hoy' ? d.hoy : esDia ? dia(que) : d.desde(dia(datos.desde));
    aviso.textContent = `${desde} · ${d.actualizado(hora(new Date(datos.calculado)))}`;
  } catch {
    if (peticion !== ultimaPeticion) return;
    contenido.hidden = true;
    aviso.textContent = d.fallo;
  }
}

const deUrl = () => {
  const p = location.hash.slice(1);
  return botones.some((b) => b.dataset.periodo === p) || ES_DIA.test(p) ? p : 'semana';
};
botones.forEach((b) => { b.onclick = () => { location.hash = b.dataset.periodo; }; });
selectorDia.onchange = () => { location.hash = selectorDia.value || 'semana'; };
addEventListener('hashchange', () => cargar(deUrl()));
traducir();
document.title = d.pagina(radio);
document.querySelector('.periodos').setAttribute('aria-label', d.periodo);
cargar(deUrl());
