// Comparar títulos y artistas.

export function norm(texto) {
  const s = String(texto ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[([]\s*(?:feat|ft|featuring|con|with|prod)\b\.?[^)\]]*[)\]]/g, ' ')
    .replace(/\s(?:feat|ft|featuring)\b\.?.*$/, ' ')
    .replace(/["'’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return s || String(texto ?? '').trim().toLowerCase();
}

/** Artista principal: «Zetak feat. Olaia» -> «Zetak». No separa «&» ni comas: hay grupos que los llevan. */
export function artistaPrincipal(artista) {
  return artista.replace(/\s*[([]?\s*\b(?:feat|ft|featuring)\b\.?.*$/i, '').trim() || artista;
}

/** Parecido de 0 a 1 (coeficiente de Dice sobre parejas de letras). */
export function parecido(a, b) {
  a = norm(a);
  b = norm(b);
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const parejas = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const p = a.slice(i, i + 2);
    parejas.set(p, (parejas.get(p) ?? 0) + 1);
  }
  let comunes = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const p = b.slice(i, i + 2);
    const n = parejas.get(p) ?? 0;
    if (n > 0) {
      comunes++;
      parejas.set(p, n - 1);
    }
  }
  return (2 * comunes) / (a.length + b.length - 2);
}

/** Si el artista encontrado es el buscado o uno de los que firman: «JADE & Lara Raj» y «JADE». */
export function mismoArtista(buscado, encontrado) {
  return parecido(buscado, encontrado) > 0.6 || ` ${norm(buscado)} `.includes(` ${norm(encontrado)} `);
}

/**
 * Nombre de la discográfica sin copyright, distribuidora ni forma jurídica:
 * «℗ 2020 Panda Artist / Oso Polita distributed by Altafonte» -> «Panda Artist / Oso Polita»
 */
export function limpiarDiscografica(copyright) {
  let s = String(copyright ?? '').trim();
  const licencia = s.match(/under (?:exclusive )?licen[sc]e to ([^,;℗©]+)/i);
  if (licencia) s = licencia[1];
  s = s
    .replace(/[℗©]|\([PC]\)/gi, ' ')
    .replace(/\b(?:19|20)\d{2}\b/g, ' ')
    .replace(/[,.;]?\s*\b(?:distributed by|distribuido por|a division of|una división de|under (?:exclusive )?licen[sc]e)\b.*$/i, '')
    .replace(/[,.]?\s+(?:S\.?L\.?U?|S\.?A\.?U?|Ltd|Limited|Inc|LLC|GmbH)\.?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:-]+|[\s,;:-]+$/g, '');
  return s || null;
}
