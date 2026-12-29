// Estadísticas de un periodo, contadas en emisiones.
import { fechaLocal } from './capturas.js';
import { artistaPrincipal, norm } from './textos.js';

const MINUTO = 60_000;
// Días que abarca cada periodo y cuánto vale lo calculado: los largos leen más filas y cambian menos
export const PERIODOS = {
  hoy: { dias: 1, vale: 5 * MINUTO },
  semana: { dias: 7, vale: 15 * MINUTO },
  mes: { dias: 30, vale: 60 * MINUTO },
  todo: { dias: null, vale: 360 * MINUTO },
};
const MAXIMO = 20;

export function desdeFecha(dias, zona, ahora = new Date()) {
  if (!dias) return '0000-00-00';
  const hoy = new Date(`${fechaLocal(ahora, zona).fecha}T12:00:00Z`);
  hoy.setUTCDate(hoy.getUTCDate() - (dias - 1));
  return hoy.toISOString().slice(0, 10);
}

/** Suma por grupo. gruposDe(fila) devuelve los nombres a los que suma (ninguno = sin datos). */
export function agrupar(filas, gruposDe) {
  const grupos = new Map();
  let conDatos = 0;
  for (const fila of filas) {
    const nombres = gruposDe(fila);
    if (nombres.length) conDatos += fila.n;
    for (const nombre of nombres) {
      const clave = norm(nombre);
      const g = grupos.get(clave) ?? { nombre, n: 0 };
      g.n += fila.n;
      grupos.set(clave, g);
    }
  }
  const lista = [...grupos.values()].sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'));
  return { distintos: lista.length, conDatos, lista: lista.slice(0, MAXIMO) };
}

async function calcular(db, dias, zona) {
  const desde = desdeFecha(dias, zona);
  const [canciones, horas, primera] = (await db.batch([
    db.prepare(
      `SELECT c.titulo, c.artista, c.discografica, c.idioma, e.n FROM
         (SELECT cancion_id, COUNT(*) AS n FROM emisiones WHERE fecha_local >= ? GROUP BY cancion_id) e
       JOIN canciones c ON c.id = e.cancion_id ORDER BY e.n DESC, c.titulo`,
    ).bind(desde),
    db.prepare('SELECT hora_local AS hora, COUNT(*) AS n FROM emisiones WHERE fecha_local >= ? GROUP BY hora_local').bind(desde),
    db.prepare('SELECT MIN(fecha_local) AS fecha FROM emisiones WHERE fecha_local >= ?').bind(desde),
  ])).map((r) => r.results);

  const porHora = Array(24).fill(0);
  for (const h of horas) porHora[h.hora] = h.n;
  return {
    desde: primera[0]?.fecha ?? null,
    emisiones: canciones.reduce((s, c) => s + c.n, 0),
    canciones: { distintos: canciones.length, lista: canciones.slice(0, MAXIMO).map(({ titulo, artista, n }) => ({ nombre: titulo, detalle: artista, n })) },
    artistas: agrupar(canciones, (c) => [artistaPrincipal(c.artista)]),
    discograficas: agrupar(canciones, (c) => (c.discografica ? [c.discografica] : [])),
    idiomas: agrupar(canciones, (c) => (c.idioma ? c.idioma.split(',') : [])),
    horas: porHora,
    calculado: new Date().toISOString(),
  };
}

export async function estadisticas(db, periodo, zona) {
  const { dias, vale } = PERIODOS[periodo];
  const guardado = await db.prepare('SELECT datos FROM cache WHERE clave = ? AND caduca > ?')
    .bind(periodo, new Date().toISOString()).first();
  if (guardado) return JSON.parse(guardado.datos);
  const datos = await calcular(db, dias, zona);
  await db.prepare('INSERT OR REPLACE INTO cache (clave, datos, caduca) VALUES (?, ?, ?)')
    .bind(periodo, JSON.stringify(datos), new Date(Date.now() + vale).toISOString()).run();
  return datos;
}
