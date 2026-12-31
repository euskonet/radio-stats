// Completar la discográfica (Deezer) y el idioma (letra en LRCLIB) de las canciones.
import { detectarIdioma } from './idioma.js';
import { artistaPrincipal, limpiarDiscografica, mismoArtista, parecido } from './textos.js';

const HORA = 3_600_000;
const DIA = 24 * HORA;
const ESPERAS = [DIA, 7 * DIA, 30 * DIA]; // si no aparece: al día, a la semana y luego cada mes
const ESPERA_FALLO = 6 * HORA;            // si falla el servicio no cuenta como intento
// Canciones por vez. El plan gratuito admite 50 consultas a D1 y 50 peticiones en cada ejecución, y poca
// CPU: las respuestas de LRCLIB son grandes.
const POR_VEZ = { discografica: 8, idioma: 3 };
const CAMPOS = ['discografica', 'idioma'];

async function json(url) {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'radio-stats/1.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`${new URL(url).hostname}: HTTP ${r.status}`);
  return r.json();
}

async function deezer(ruta) {
  const datos = await json(`https://api.deezer.com/${ruta}`);
  if (datos.error) throw new Error(`Deezer: ${datos.error.message}`); // los errores llegan con HTTP 200
  return datos;
}

export async function buscarDiscografica({ titulo, artista }) {
  const { data } = await deezer(`search?${new URLSearchParams({ q: `${artistaPrincipal(artista)} ${titulo}`, limit: 10 })}`);
  const cancion = data.find((r) => mismoArtista(artista, r.artist.name)
    && Math.max(parecido(titulo, r.title), parecido(titulo, r.title_short)) > 0.7);
  if (!cancion) return null;
  return limpiarDiscografica((await deezer(`album/${cancion.album.id}`)).label);
}

export async function buscarIdioma({ titulo, artista }) {
  const resultados = await json(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: titulo, artist_name: artista })}`);
  const letra = resultados.find((r) => r.plainLyrics && parecido(artista, r.artistName) > 0.6 && parecido(titulo, r.trackName) > 0.8);
  return letra ? detectarIdioma(letra.plainLyrics) : null;
}

/** Canciones a las que toca buscarles un campo, primero las que más suenan. */
export async function pendientes(db, campo, limite) {
  if (!CAMPOS.includes(campo)) throw new Error(`Campo desconocido: ${campo}`);
  const { results } = await db.prepare(
    `SELECT id, titulo, artista, album, ${campo}_intentos AS intentos FROM canciones
     WHERE ${campo} IS NULL AND ${campo}_manual = 0 AND ${campo}_proximo <= ? ORDER BY veces DESC LIMIT ?`,
  ).bind(new Date().toISOString(), limite).all();
  return results;
}

/** Apunta el resultado de una búsqueda; valor null = no encontrado. Nunca pisa lo puesto a mano. */
export async function apuntarBusqueda(db, id, campo, valor) {
  if (!CAMPOS.includes(campo)) throw new Error(`Campo desconocido: ${campo}`);
  const fila = await db.prepare(`SELECT ${campo}_intentos AS intentos FROM canciones WHERE id = ?`).bind(id).first();
  if (!fila) return false;
  const espera = ESPERAS[Math.min(fila.intentos, ESPERAS.length - 1)];
  await db.prepare(
    `UPDATE canciones SET ${campo} = COALESCE(?, ${campo}), ${campo}_intentos = ${campo}_intentos + 1, ${campo}_proximo = ?
     WHERE id = ? AND ${campo}_manual = 0`,
  ).bind(valor, new Date(Date.now() + espera).toISOString(), id).run();
  return true;
}

export async function completar(db) {
  const buscadores = { discografica: buscarDiscografica, idioma: buscarIdioma };
  for (const [campo, buscar] of Object.entries(buscadores)) {
    for (const cancion of await pendientes(db, campo, POR_VEZ[campo])) {
      let valor;
      try {
        valor = await buscar(cancion);
      } catch (e) {
        console.warn(`No se pudo buscar ${campo}: ${e.message}`);
        await db.prepare(`UPDATE canciones SET ${campo}_proximo = ? WHERE id = ?`)
          .bind(new Date(Date.now() + ESPERA_FALLO).toISOString(), cancion.id).run();
        break; // el servicio no responde: no insistir ahora con las demás
      }
      await apuntarBusqueda(db, cancion.id, campo, valor);
    }
  }
}
