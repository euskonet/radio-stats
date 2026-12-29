import { dia, hora, pedir, radio, t, traducir } from './comun.js';

const $ = (id) => document.getElementById(id);
const VIGENTE = 10 * 60_000; // con una captura más vieja ya no se puede decir «ahora»

function cuando(fecha) {
  if (new Date().toDateString() === fecha.toDateString()) return hora(fecha);
  const iso = [fecha.getFullYear(), fecha.getMonth() + 1, fecha.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return `${dia(iso)}, ${hora(fecha)}`;
}

// Solo se tocan los textos que cambian, para que el lector de pantalla no los repita
function poner(id, texto) {
  if ($(id).textContent !== texto) $(id).textContent = texto;
}

async function actualizar() {
  try {
    const { captura, recientes: [ultima] } = await pedir('/api/ahora');
    if (!ultima) {
      poner('estado', t.portada.vacia);
      return;
    }
    const enDirecto = captura.reconocida && Date.now() - new Date(captura.hora) < VIGENTE;
    poner('estado', enDirecto ? t.portada.ahora(radio) : t.portada.ultima(cuando(new Date(ultima.fin))));
    poner('titulo', ultima.titulo);
    poner('artista', ultima.artista);
    $('estado').classList.toggle('en-directo', enDirecto);
    document.title = `${ultima.titulo} – ${ultima.artista} | ${t.portada.pagina(radio)}`;
  } catch {
    poner('estado', t.portada.fallo);
    $('estado').classList.remove('en-directo');
  }
}

traducir();
document.title = t.portada.pagina(radio);
actualizar();
setInterval(() => document.hidden || actualizar(), 60_000);
document.addEventListener('visibilitychange', () => document.hidden || actualizar());
