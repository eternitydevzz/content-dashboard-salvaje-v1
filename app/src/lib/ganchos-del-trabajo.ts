// Ganchos que aprenden en el trabajo «versiones» (decisión 3.6; diseño 2026-12-16-ganchos-que-aprenden §4 y §7): como
// primer paso, antes del motor, Claude escribe los 5 ganchos con la transcripción del clip y los 6 mejores y 4 peores
// ganchos medidos a 24 h de la marca. Si algo falla, el motor usa sus plantillas.
import type Database from "better-sqlite3";
import { leerClip } from "./brutos";
import { leerMarca } from "./marca";
import { marcaEnPrompt } from "./guiones";
import { transcripcionDelClip } from "./versiones-opciones";
import {
  ajustesGanchos,
  elegirMedidos,
  llamadasClaudeHoy,
  mediaPorOrigen,
  medidasDePublicaciones,
  pedirGanchos,
  publicacionesMedibles,
  MINIMO_MEDIDOS,
  type AspectoGancho,
  type MedidaGancho,
  type MediaPorOrigen,
  type Medidos,
} from "./ganchos-aprenden";

/** Recortar (tanda 3 §15): solo lo que se dice al empezar el clip (primera_frase; decisión del dueño 18-dic: ia y manual
 * son texto en pantalla) y al menos 10. */
const ORIGENES_RECORTAR = new Set(["primera_frase"]);
export const MINIMO_RECORTAR = 10;

const medidasDeLaMarca = (db: Database.Database, marca_id: string): MedidaGancho[] => medidasDePublicaciones(publicacionesMedibles(db, marca_id));

export async function ganchosParaRecortar(
  db: Database.Database,
  marca_id: string,
): Promise<{ mejores: string[]; peores: string[] } | undefined> {
  const medidas = medidasDeLaMarca(db, marca_id);
  const m = elegirMedidos(medidas.filter((x) => ORIGENES_RECORTAR.has(x.origen ?? "")), new Date());
  if (m.medidos < MINIMO_RECORTAR) return undefined;
  return { mejores: m.mejores.map((g) => g.gancho), peores: m.peores.map((g) => g.gancho) };
}

export interface EntradaGanchos {
  opciones: Record<string, unknown>;
  dominio: Record<string, string>;
}

/**
 * Primer paso del trabajo «versiones»: con «Ganchos que aprenden» encendido y sin ganchos a mano, pide los 5 ganchos a
 * Claude. Si llegan, van al motor (opciones.ganchos) y el origen pasa a «ia». Nunca lanza: si algo falla, sigue igual
 * (plantillas o primera frase) con un aviso.
 */
export async function prepararGanchosDelTrabajo(
  db: Database.Database,
  ids: { marca_id: string; persona_id: string },
  e: EntradaGanchos,
): Promise<EntradaGanchos & { aviso: string | null }> {
  const sinCambios = { opciones: e.opciones, dominio: e.dominio, aviso: null };
  const clip_id = e.dominio.clip_id;
  if (!clip_id || Array.isArray(e.opciones.ganchos) || !ajustesGanchos(db, ids.marca_id).ganchos_ia) return sinCambios;
  try {
    const clip = leerClip(db, ids.marca_id, clip_id);
    if (!clip) return sinCambios;
    const tr = transcripcionDelClip(db, ids.marca_id, clip);
    const transcripcion = tr ? tr.palabras.map((p) => p.texto).join(" ") : "";
    const usados = (
      db
        .prepare("SELECT DISTINCT gancho_pantalla FROM version WHERE clip_id = ? AND marca_id = ? AND gancho_pantalla IS NOT NULL ORDER BY gancho_pantalla")
        .all(clip_id, ids.marca_id) as { gancho_pantalla: string }[]
    ).map((v) => v.gancho_pantalla);
    const medidos = elegirMedidos(medidasDeLaMarca(db, ids.marca_id), new Date());
    const r = await pedirGanchos(db, ids, { clip_id, transcripcion, medidos, usados, marca: marcaEnPrompt(db, leerMarca(db, ids.marca_id)) });
    if (!r.ganchos) return { ...sinCambios, aviso: r.aviso };
    return { opciones: { ...e.opciones, ganchos: r.ganchos }, dominio: { ...e.dominio, gancho_origen: "ia" }, aviso: null };
  } catch (err) {
    return { ...sinCambios, aviso: `No pude preparar los ganchos con Claude (${(err as Error)?.message ?? "error"}): salen de las plantillas.` };
  }
}

export interface GanchosAprenden extends Medidos {
  ganchos_ia: boolean;
  gancho_aspecto: AspectoGancho;
  llamadas_hoy: number;
  minimo: number;
  por_origen: MediaPorOrigen[];
}

/** GET /api/ganchos/aprenden: los ajustes, las llamadas de hoy y lo que verá Claude. Solo lee: 0 llamadas. */
export async function leerGanchosAprenden(db: Database.Database, marca_id: string, ahora: Date = new Date()): Promise<GanchosAprenden> {
  const ajustes = ajustesGanchos(db, marca_id);
  const llamadas_hoy = llamadasClaudeHoy(db, marca_id, ahora);
  const medidas = medidasDeLaMarca(db, marca_id);
  return {
    ...ajustes,
    llamadas_hoy,
    ...elegirMedidos(medidas, ahora),
    minimo: MINIMO_MEDIDOS,
    por_origen: mediaPorOrigen(medidas, ahora),
  };
}
