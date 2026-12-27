// F7-37 · La cadena «preparar» de Editar: subir (o bajar) → transcribir → recortar. La lleva el servidor: cada paso, al
// acabar, encola el siguiente. Antes la encadenaba la pantalla, y si salías a mitad el paso siguiente no se lanzaba.
// El trabajo hecho dice cuál es el siguiente en `resultado.datos.siguiente_trabajo_id`; la pantalla solo lo sigue.
import type Database from "better-sqlite3";
import type { Trabajo } from "@/contratos/tipos";
import { ErrorApiLocal } from "./api";
import { leerBruto, rutaEnDatos } from "./brutos";
import { ganchosParaRecortar } from "./ganchos-del-trabajo";

/** Lo único que la cadena necesita de la cola (así las pruebas ponen una de pega que no lanza motores). */
export interface ColaParaEncolar {
  encolar(datos: { marca_id: string; persona_id: string; tipo: string; entrada: unknown }): Trabajo;
}
type Ids = { marca_id: string; persona_id: string };

/** El valor de `dominio.preparar` de un trabajo que sigue con el paso siguiente. */
export const PREPARAR = "si";

/**
 * La transcripción de un bruto. Sin `preparar`, la misma entrada que POST /api/transcripciones (la cola no la repite si
 * ya hay una igual en marcha). Con `preparar`, al acabar se encola el recorte.
 */
function encolarTranscripcion(db: Database.Database, cola: ColaParaEncolar, ids: Ids, bruto_id: string, preparar: boolean): Trabajo | null {
  const b = leerBruto(db, ids.marca_id, bruto_id);
  const video = b ? rutaEnDatos(b.ruta ?? null) : null;
  if (!video) return null;
  return cola.encolar({ ...ids, tipo: "transcribir", entrada: { entradas: { video }, opciones: {}, dominio: preparar ? { bruto_id, preparar: PREPARAR } : { bruto_id } } });
}

/** Primer paso de la cadena para un archivo recién subido: transcribir y, después, recortar. */
export function encolarPreparar(db: Database.Database, cola: ColaParaEncolar, ids: Ids, bruto_id: string): Trabajo {
  const t = encolarTranscripcion(db, cola, ids, bruto_id, true);
  if (!t) throw new ErrorApiLocal("archivo_falta", "No encuentro el archivo de este vídeo.", 404, { mensaje_en: "I can't find this video's file." });
  return t;
}

/**
 * El recorte normal en clips puntuados (no el «Vídeo completo»): lo usan la ruta POST /api/brutos/:id/recortar y la
 * cadena. Misma entrada en los dos sitios: un doble clic, o la cadena y el botón a la vez, dan un solo trabajo.
 */
/** Fase 4.3: a quién sigue la cámara al pasar un vídeo horizontal a vertical. «auto» (o nada) = a quien habla. */
export const PERSONAS_RECORTE = ["auto", "izquierda", "derecha"] as const;
export type PersonaRecorte = (typeof PERSONAS_RECORTE)[number];
export const opcionPersona = (persona?: PersonaRecorte) => (persona && persona !== "auto" ? { persona } : {});

export async function encolarRecorte(db: Database.Database, cola: ColaParaEncolar, ids: Ids, bruto_id: string, max_clips?: number, persona?: PersonaRecorte): Promise<Trabajo> {
  const b = leerBruto(db, ids.marca_id, bruto_id);
  if (!b) throw new ErrorApiLocal("no_encontrado", "No existe ese vídeo.", 404, { mensaje_en: "That video does not exist." });
  const video = rutaEnDatos(b.ruta);
  const transcripcion = rutaEnDatos(b.transcripcion_ruta);
  if (!transcripcion) throw new ErrorApiLocal("sin_transcripcion", "Primero hay que transcribir este vídeo.", 409);
  if (!video) throw new ErrorApiLocal("archivo_falta", "No encuentro el archivo de este vídeo.");
  // Tanda 3 §15: con al menos 10 ganchos medidos (6 mejores y 4 peores a 24 h), la puntuación del motor aprende de ellos.
  const ganchos_medidos = await ganchosParaRecortar(db, ids.marca_id);
  return cola.encolar({
    ...ids,
    tipo: "recortar",
    entrada: { entradas: { video, transcripcion }, opciones: { ...(max_clips === undefined ? {} : { max_clips }), ...(ganchos_medidos ? { ganchos_medidos } : {}), ...opcionPersona(persona) }, dominio: { bruto_id } },
  });
}

/**
 * Lo que se encola al acabar un trabajo. Apunta en `datos` (el resultado del trabajo hecho) el id del siguiente, o por qué
 * no se pudo encolar. Nunca hace fallar al trabajo que acaba de terminar bien.
 *  - descargar: con `preparar`, transcribir y luego recortar; sin él, solo transcribir (mejoras 19-dic), salvo `transcribir: "no"`
 *    (el vídeo ya aprobado que baja un encargo del central solo se publica).
 *  - transcribir con `preparar`: recortar.
 */
export async function encolarSiguientePaso(db: Database.Database, cola: ColaParaEncolar, ids: Ids, tipo: string, dominio: Record<string, string>, datos: Record<string, unknown>): Promise<void> {
  const cadena = dominio.preparar === PREPARAR;
  try {
    let siguiente: Trabajo | null = null;
    if (tipo === "descargar" && typeof datos.bruto_id === "string") {
      if (cadena) siguiente = encolarTranscripcion(db, cola, ids, datos.bruto_id, true);
      else if (dominio.transcribir !== "no" && !leerBruto(db, ids.marca_id, datos.bruto_id)?.transcripcion_ruta) siguiente = encolarTranscripcion(db, cola, ids, datos.bruto_id, false);
    } else if (tipo === "transcribir" && cadena && dominio.bruto_id) {
      siguiente = await encolarRecorte(db, cola, ids, dominio.bruto_id);
    }
    if (siguiente && cadena) datos.siguiente_trabajo_id = siguiente.id;
  } catch (e) {
    // Sin la cadena (transcripción automática tras bajar), si no se puede encolar el botón «Transcribir» sigue ahí.
    if (!cadena) return;
    const err = e as { codigo?: unknown; message?: unknown };
    datos.siguiente_fallo = { codigo: typeof err.codigo === "string" ? err.codigo : "sin_siguiente", mensaje: typeof err.message === "string" && err.message ? err.message : "No se pudo lanzar el paso siguiente." };
  }
}
