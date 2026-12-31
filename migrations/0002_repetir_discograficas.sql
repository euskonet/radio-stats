-- La fuente anterior (iTunes) rechazaba las consultas: volver a buscar las que faltan sin esperar.
UPDATE canciones SET discografica_intentos = 0, discografica_proximo = '' WHERE discografica IS NULL AND discografica_manual = 0;
