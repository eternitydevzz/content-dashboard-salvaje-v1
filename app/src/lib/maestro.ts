// Maestro, el tutor de la app: lo que comparten el resumen del día, su botón y su chat. Sin nada del servidor: lo carga el navegador.

/** Abre el chat de Maestro desde cualquier sitio: `window.dispatchEvent(new Event(EVENTO_MAESTRO))`. */
export const EVENTO_MAESTRO = "mclips:maestro";
export const MAX_PREGUNTA = 500;
/** Mensajes anteriores que viajan con la pregunta: bastan para seguir el hilo sin alargar el prompt. */
export const MAX_HISTORIAL = 6;

export type MensajeMaestro = { rol: "persona" | "maestro"; texto: string };
