// Ajustes de cada instalación: variables del Worker, con sus valores por defecto.

export function ajustes(env) {
  return {
    radio: env.RADIO_NOMBRE?.trim() || 'Radio',
    zona: env.ZONA_HORARIA?.trim() || 'Europe/Madrid',
    pais: env.PAIS_ITUNES?.trim() || 'ES', // tienda de iTunes en la que buscar las discográficas
  };
}
