// «Tu nombre» (28-dic, Cristian): cómo te llama Maestro en modo local, donde la cuenta no tiene nombre.
// shortcut: se guarda en este navegador (como el idioma y los sonidos); si un día hace falta en varios equipos, pasa a la cuenta.
const CLAVE = "maestria-nombre";
export const MAX_NOMBRE = 40;

export function leerMiNombre(almacen: Pick<Storage, "getItem"> | null | undefined): string | null {
  try {
    return almacen?.getItem(CLAVE)?.trim() || null;
  } catch {
    return null;
  }
}

/** Guarda el nombre recortado (vacío lo borra) y devuelve lo que quedó guardado. */
export function guardarMiNombre(almacen: Pick<Storage, "setItem" | "removeItem">, texto: string): string | null {
  const nombre = texto.trim().slice(0, MAX_NOMBRE);
  try {
    if (nombre) almacen.setItem(CLAVE, nombre);
    else almacen.removeItem(CLAVE);
  } catch {
    return null;
  }
  return nombre || null;
}
