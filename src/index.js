import { ajustes } from './ajustes.js';
import { guardarCaptura, leerCaptura, MAX_CAPTURAS } from './capturas.js';
import { apuntarBusqueda, completar, pendientes } from './completar.js';
import { esDia, estadisticas, estadisticasDia, PERIODOS } from './estadisticas.js';

class ErrorPeticion extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

async function autorizado(request, env) {
  if (!env.API_TOKEN) return false; // sin clave configurada no se acepta nada
  const huella = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [a, b] = (await Promise.all([huella(request.headers.get('Authorization') ?? ''), huella(`Bearer ${env.API_TOKEN}`)]))
    .map((x) => new Uint8Array(x));
  return a.reduce((dif, byte, i) => dif | (byte ^ b[i]), 0) === 0;
}

async function cuerpo(request) {
  try {
    return await request.json();
  } catch {
    throw new ErrorPeticion(400, 'El cuerpo no es JSON');
  }
}

function verAjustes({ env }) {
  return { radio: ajustes(env).radio };
}

async function ahora({ env }) {
  const [captura, recientes] = (await env.DB.batch([
    env.DB.prepare('SELECT hora, cancion_id IS NOT NULL AS reconocida FROM capturas ORDER BY hora DESC LIMIT 1'),
    env.DB.prepare(`SELECT c.titulo, c.artista, c.album, e.inicio, e.fin FROM emisiones e
      JOIN canciones c ON c.id = e.cancion_id ORDER BY e.inicio DESC LIMIT 6`),
  ])).map((r) => r.results);
  return { captura: captura[0] ? { hora: captura[0].hora, reconocida: !!captura[0].reconocida } : null, recientes };
}

async function verEstadisticas({ env, url }) {
  const { zona } = ajustes(env);
  const dia = url.searchParams.get('dia');
  if (dia !== null) {
    if (!esDia(dia)) throw new ErrorPeticion(400, 'dia: con el formato AAAA-MM-DD');
    return estadisticasDia(env.DB, dia, zona);
  }
  const periodo = url.searchParams.get('periodo') ?? 'semana';
  if (!Object.hasOwn(PERIODOS, periodo)) throw new ErrorPeticion(400, 'Periodo desconocido');
  return estadisticas(env.DB, periodo, zona);
}

/** Recibe {capturas: [...]} (formato en el README). */
async function recibirCapturas({ env, request }) {
  const { capturas } = (await cuerpo(request)) ?? {};
  if (!Array.isArray(capturas) || !capturas.length) throw new ErrorPeticion(400, 'Falta la lista «capturas»');
  if (capturas.length > MAX_CAPTURAS) throw new ErrorPeticion(413, `Máximo ${MAX_CAPTURAS} capturas por envío`);
  const { zona } = ajustes(env);
  const cuenta = { guardadas: 0, repetidas: 0, no_validas: 0 };
  for (const c of capturas) {
    const captura = leerCaptura(c);
    if (!captura) cuenta.no_validas++;
    else if (await guardarCaptura(env.DB, captura, zona)) cuenta.guardadas++;
    else cuenta.repetidas++;
  }
  return cuenta;
}

/** Canciones a las que toca buscarles un dato, para quien las busque desde fuera. */
async function verPendientes({ env, url }) {
  const campo = url.searchParams.get('campo');
  if (!['discografica', 'idioma'].includes(campo)) throw new ErrorPeticion(400, 'campo: discografica o idioma');
  return { canciones: await pendientes(env.DB, campo, 20) };
}

/** Canciones para revisar a mano: las que más suenan y les falta algo, o las que casan con la búsqueda. */
async function verCanciones({ env, url }) {
  const q = (url.searchParams.get('q') ?? '').trim();
  const columnas = 'SELECT id, titulo, artista, veces, discografica, idioma FROM canciones';
  const consulta = q
    ? env.DB.prepare(`${columnas} WHERE instr(lower(artista || ' ' || titulo), lower(?)) ORDER BY veces DESC LIMIT 50`).bind(q)
    : env.DB.prepare(`${columnas} WHERE discografica IS NULL OR idioma IS NULL ORDER BY veces DESC LIMIT 50`);
  return { canciones: (await consulta.all()).results };
}

/**
 * Dos usos, según «manual»:
 *  - true: corrección a mano; las búsquedas ya no lo tocan. Con null se borra y se vuelve a buscar.
 *  - sin él: resultado de una búsqueda automática; null = no encontrado.
 */
async function cambiarCancion({ env, request }) {
  const datos = (await cuerpo(request)) ?? {};
  if (!Number.isInteger(datos.id)) throw new ErrorPeticion(400, 'Falta el id');
  const cambios = {};
  for (const campo of ['discografica', 'idioma']) {
    if (!(campo in datos)) continue;
    const valor = datos[campo];
    if (valor !== null && typeof valor !== 'string') throw new ErrorPeticion(400, `${campo}: texto o null`);
    cambios[campo] = valor?.trim().slice(0, 300) || null;
  }
  if (cambios.idioma) {
    cambios.idioma = cambios.idioma.toLowerCase().split(/[\s,]+/).filter(Boolean).join(',');
    if (!/^[a-z]{3}(,[a-z]{3})*$/.test(cambios.idioma)) throw new ErrorPeticion(400, 'idioma: códigos de tres letras, como eus,spa');
  }
  if (!Object.keys(cambios).length) throw new ErrorPeticion(400, 'Nada que cambiar');

  for (const [campo, valor] of Object.entries(cambios)) {
    if (datos.manual) {
      const r = await env.DB.prepare(
        `UPDATE canciones SET ${campo} = ?1, ${campo}_manual = ?1 IS NOT NULL, ${campo}_intentos = 0, ${campo}_proximo = '' WHERE id = ?2`,
      ).bind(valor, datos.id).run();
      if (!r.meta.changes) throw new ErrorPeticion(404, 'No existe esa canción');
    } else if (!(await apuntarBusqueda(env.DB, datos.id, campo, valor))) {
      throw new ErrorPeticion(404, 'No existe esa canción');
    }
  }
  if (datos.manual) await env.DB.prepare('DELETE FROM cache').run(); // que la corrección se vea ya
  return { ok: true };
}

const RUTAS = {
  'GET /api/ajustes': { hacer: verAjustes, publica: true, cache: 300 },
  'GET /api/ahora': { hacer: ahora, publica: true, cache: 30 },
  'GET /api/estadisticas': { hacer: verEstadisticas, publica: true, cache: 60 },
  'POST /api/capturas': { hacer: recibirCapturas },
  'GET /api/pendientes': { hacer: verPendientes },
  'GET /api/canciones': { hacer: verCanciones },
  'POST /api/canciones': { hacer: cambiarCancion },
};

function responder(datos, estado = 200, cache = 0) {
  return Response.json(datos, {
    status: estado,
    headers: { 'Cache-Control': cache ? `public, max-age=${cache}` : 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ruta = RUTAS[`${request.method} ${url.pathname}`];
    if (!ruta) return responder({ error: 'No existe' }, 404);
    try {
      if (!ruta.publica && !(await autorizado(request, env))) return responder({ error: 'Clave incorrecta' }, 401);
      return responder(await ruta.hacer({ request, env, url }), 200, ruta.cache);
    } catch (e) {
      if (e instanceof ErrorPeticion) return responder({ error: e.message }, e.estado);
      console.error(e);
      return responder({ error: 'Error interno' }, 500);
    }
  },

  async scheduled(evento, env, ctx) {
    ctx.waitUntil(completar(env.DB, ajustes(env)));
  },
};
