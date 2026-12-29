// Guardar las capturas que se reciben.
import { norm } from './textos.js';

const MINUTO = 60_000;
const MISMA_EMISION = 10 * MINUTO; // capturas de una canción a menos de 10 min: la misma emisión
// Cada captura usa hasta 6 consultas y el plan gratuito de D1 admite 50 por petición
export const MAX_CAPTURAS = 8;

const formatos = new Map(); // crear un DateTimeFormat es lento

/** Día y hora de una fecha en una zona horaria. */
export function fechaLocal(fecha, zona) {
  if (!formatos.has(zona)) {
    formatos.set(zona, new Intl.DateTimeFormat('en-CA', {
      timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }));
  }
  const p = Object.fromEntries(formatos.get(zona).formatToParts(fecha).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}

function texto(valor) {
  return typeof valor === 'string' && valor.trim() ? valor.trim().slice(0, 300) : null;
}

/** Comprueba una captura recibida (formato en el README). Devuelve null si no vale. */
export function leerCaptura(c, ahora = Date.now()) {
  const fecha = new Date(typeof c?.ts === 'string' ? c.ts : NaN);
  if (Number.isNaN(fecha.getTime()) || fecha.getTime() > ahora + 5 * MINUTO) return null;
  const titulo = texto(c.title);
  const artista = texto(c.artist);
  if (c.ok && !(titulo && artista)) return null;
  return {
    fecha,
    cancion: c.ok ? { titulo, artista, album: texto(c.album), discografica: texto(c.label) } : null,
  };
}

/** Devuelve false si la captura ya estaba guardada. */
export async function guardarCaptura(db, { fecha, cancion }, zona) {
  const hora = fecha.toISOString();
  if (await db.prepare('SELECT 1 FROM capturas WHERE hora = ?').bind(hora).first()) return false;
  if (!cancion) {
    await db.prepare('INSERT OR IGNORE INTO capturas (hora) VALUES (?)').bind(hora).run();
    return true;
  }

  const { id } = await db.prepare(
    `INSERT INTO canciones (clave, titulo, artista, album, discografica) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (clave) DO UPDATE SET album = COALESCE(album, excluded.album),
       discografica = CASE WHEN discografica_manual THEN discografica ELSE COALESCE(discografica, excluded.discografica) END
     RETURNING id`,
  ).bind(`${norm(cancion.artista)}|${norm(cancion.titulo)}`, cancion.titulo, cancion.artista, cancion.album,
    cancion.discografica).first();

  const cercana = await db.prepare(
    'SELECT id FROM emisiones WHERE cancion_id = ? AND inicio <= ? AND fin >= ? ORDER BY inicio DESC LIMIT 1',
  ).bind(id, new Date(fecha.getTime() + MISMA_EMISION).toISOString(),
    new Date(fecha.getTime() - MISMA_EMISION).toISOString()).first();

  const cambios = [db.prepare('INSERT INTO capturas (hora, cancion_id) VALUES (?, ?)').bind(hora, id)];
  if (cercana) {
    cambios.push(db.prepare('UPDATE emisiones SET inicio = MIN(inicio, ?1), fin = MAX(fin, ?1) WHERE id = ?2')
      .bind(hora, cercana.id));
  } else {
    const local = fechaLocal(fecha, zona);
    cambios.push(
      db.prepare('INSERT INTO emisiones (cancion_id, inicio, fin, fecha_local, hora_local) VALUES (?1, ?2, ?2, ?3, ?4)')
        .bind(id, hora, local.fecha, local.hora),
      db.prepare('UPDATE canciones SET veces = veces + 1 WHERE id = ?').bind(id),
    );
  }
  await db.batch(cambios);
  return true;
}
