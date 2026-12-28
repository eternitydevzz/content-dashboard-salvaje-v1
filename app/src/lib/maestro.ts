// Maestro, el tutor de la app (como el de la Academy): lo que comparten su mascota, su pantalla y la API. Sin nada del servidor.

export const MAX_PREGUNTA = 500;
/** Mensajes anteriores que viajan con la pregunta: bastan para seguir el hilo sin alargar el prompt. */
export const MAX_HISTORIAL = 6;
/** Preguntas a Maestro por persona y día, como en la Academy. */
export const TOPE_MAESTRO = 10;

export type MensajeMaestro = { rol: "persona" | "maestro"; texto: string };
export type UsosMaestro = { usados: number; tope: number };
