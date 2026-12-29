-- Cada canción se guarda una sola vez; las emisiones apuntan a ella.
CREATE TABLE canciones (
  id INTEGER PRIMARY KEY,
  clave TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  artista TEXT NOT NULL,
  album TEXT,
  veces INTEGER NOT NULL DEFAULT 0,
  discografica TEXT,
  idioma TEXT,                                   -- códigos ISO 639-2 separados por comas: 'eus,spa'
  discografica_manual INTEGER NOT NULL DEFAULT 0, -- 1: puesto a mano, las búsquedas no lo tocan
  idioma_manual INTEGER NOT NULL DEFAULT 0,
  discografica_intentos INTEGER NOT NULL DEFAULT 0,
  idioma_intentos INTEGER NOT NULL DEFAULT 0,
  discografica_proximo TEXT NOT NULL DEFAULT '',  -- no volver a buscar antes de esta hora (UTC)
  idioma_proximo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX canciones_veces ON canciones (veces DESC);

-- Una fila por captura recibida, reconocida o no. La hora evita duplicados en los reenvíos.
CREATE TABLE capturas (
  hora TEXT PRIMARY KEY,
  cancion_id INTEGER REFERENCES canciones (id)
) WITHOUT ROWID;

-- Varias capturas seguidas de la misma canción son una sola emisión.
CREATE TABLE emisiones (
  id INTEGER PRIMARY KEY,
  cancion_id INTEGER NOT NULL REFERENCES canciones (id),
  inicio TEXT NOT NULL,
  fin TEXT NOT NULL,
  fecha_local TEXT NOT NULL,   -- día y hora en la zona horaria de la emisora
  hora_local INTEGER NOT NULL
);
CREATE INDEX emisiones_cancion ON emisiones (cancion_id, inicio);
CREATE INDEX emisiones_inicio ON emisiones (inicio);
CREATE INDEX emisiones_fecha ON emisiones (fecha_local);

-- Estadísticas ya calculadas, para no gastar el cupo de lecturas en cada visita.
CREATE TABLE cache (
  clave TEXT PRIMARY KEY,
  datos TEXT NOT NULL,
  caduca TEXT NOT NULL
);
