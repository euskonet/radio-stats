# radio-stats

Web con lo que suena en una emisora de radio y estadísticas de lo que ha sonado: artistas, canciones,
idiomas, discográficas y horas. En castellano, euskera, inglés y francés.

Es un Worker de Cloudflare con una base de datos D1. No escucha la radio: otro programa reconoce las
canciones y se las envía por la API.

- `/`: la canción de la última captura.
- `/estadisticas`: hoy, 7 días, 30 días, todo o un día concreto, con la lista de lo que sonó.
- `/revisar`: poner o corregir a mano discográficas e idiomas (pide la clave). Lo puesto a mano no lo
  cambian las búsquedas.

## Cómo funciona

- Las capturas seguidas de una canción (a menos de 10 minutos) cuentan como una sola emisión.
- Cada canción se guarda una vez. Cada 10 minutos se buscan los datos que faltan, primero de las que
  más suenan: la discográfica en iTunes y el idioma por la letra, en LRCLIB. Si no aparecen, se
  reintenta al día, a la semana y luego cada mes.
- Las estadísticas calculadas se guardan entre 5 minutos y 6 horas, según el periodo, para no gastar
  el cupo gratuito de lecturas.

## Probar en local

Hace falta un fichero `.dev.vars` (no se sube a git) con `API_TOKEN=loquesea`.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

## Ajustes

Son variables del Worker, en el panel de Cloudflare (en local, en `.dev.vars`). No van en el código.

| Variable | Qué es | Por defecto |
|---|---|---|
| `RADIO_NOMBRE` | Nombre de la emisora, tal como sale en la web | `Radio` |
| `ZONA_HORARIA` | Zona horaria con la que se cuentan los días y las horas | `Europe/Madrid` |
| `PAIS_ITUNES` | Tienda de iTunes en la que se buscan las discográficas | `ES` |
| `API_TOKEN` | Clave de la API. **Secreto**, obligatorio para recibir canciones | |

Los textos de cada idioma están en `public/textos.js`; para añadir otro idioma basta con otra entrada
ahí. Se usa el del navegador, y se puede cambiar en la propia web.

## Publicar

Desde el navegador, sin instalar nada:

1. En el panel de Cloudflare, crea una base de datos D1 llamada `radio` y pon su identificador en
   `database_id`, en `wrangler.jsonc`.
2. En la sección de Workers, importa este repositorio con `npm run deploy` como comando de publicación.
   Crea las tablas y publica la web; a partir de ahí, cada cambio en `main` se publica solo.
3. En los ajustes del Worker, añade `RADIO_NOMBRE` como variable y `API_TOKEN` como secreto (largo y al
   azar). El programa que envía las canciones tiene que usar la misma clave.

O desde una terminal, con Node.js: `npx wrangler login`, `npx wrangler d1 create radio`, poner el
`database_id`, `npm run deploy` y `npx wrangler secret put API_TOKEN`.

## API

Todo lo que no es público lleva la cabecera `Authorization: Bearer <API_TOKEN>`.

| Petición | Qué hace |
|---|---|
| `GET /api/ajustes` | Pública. Nombre de la emisora |
| `GET /api/ahora` | Pública. Última captura y últimas canciones |
| `GET /api/estadisticas?periodo=hoy\|semana\|mes\|todo` | Pública. Con `dia=AAAA-MM-DD` en vez de `periodo`, un día concreto. Si es un solo día incluye la lista de lo que sonó |
| `POST /api/capturas` | Recibe `{"capturas": [...]}`, hasta 8, con `ts` (hora ISO), `ok` (si se reconoció), `artist`, `title` y, si se saben, `album` y `label` (discográfica). Se pueden reenviar: las repetidas se ignoran |
| `GET /api/pendientes?campo=discografica\|idioma` | Canciones a las que toca buscarles ese dato |
| `POST /api/canciones` | `{"id", "discografica", "idioma"}`: resultado de una búsqueda (`null`: no encontrado). Con `"manual": true` es una corrección a mano |
| `GET /api/canciones?q=` | Canciones para revisar |
