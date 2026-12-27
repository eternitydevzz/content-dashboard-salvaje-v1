// Cuentas sociales propias (las que publican por Zernio). En modo local (v1) solo Instagram; en modo central (v2, F3a)
// las cuatro redes, que se crean en el central y bajan aquí con el mismo id (lib/central/cuentas-central.ts).
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { nuevoId } from "./ulid";
import { ahoraIso } from "./fechas";
import { existeUbicacion } from "./ubicaciones";

export type Red = "instagram" | "tiktok" | "youtube" | "facebook";
export const REDES: readonly Red[] = ["instagram", "tiktok", "youtube", "facebook"];

export interface CuentaPublica {
  id: string;
  red: Red;
  usuario: string;
  zernio_cuenta_id: string | null;
  estado: "activa" | "pausada" | "desconectada";
  /** Su ubicación propia; null = usa la de la marca (regla 20). */
  ubicacion_id: string | null;
  /** v2: clipper asignado (uuid del central); null sin asignar o en modo local. */
  clipper_id: string | null;
  /** v2: compartida con el equipo. */
  compartida: boolean;
  /** Metas diarias (migración 0037): Reels normales y Trial Reels al día; null = sin meta. */
  meta_reels_dia: number | null;
  meta_trials_dia: number | null;
}

const COLUMNAS = "id, red, usuario, zernio_cuenta_id, estado, ubicacion_id, clipper_id, compartida, meta_reels_dia, meta_trials_dia";

const aPublica = (f: Omit<CuentaPublica, "compartida"> & { compartida: number }): CuentaPublica => ({ ...f, compartida: f.compartida === 1 });

export function listarCuentas(db: Database.Database, marca_id: string): CuentaPublica[] {
  const filas = db.prepare(`SELECT ${COLUMNAS} FROM cuenta_social WHERE marca_id = ? AND eliminado_en IS NULL ORDER BY id`).all(marca_id) as Parameters<typeof aPublica>[0][];
  return filas.map(aPublica);
}

export function leerCuenta(db: Database.Database, id: string): CuentaPublica {
  return aPublica(db.prepare(`SELECT ${COLUMNAS} FROM cuenta_social WHERE id = ?`).get(id) as Parameters<typeof aPublica>[0]);
}

/** Usuario de cada red: sin @, sin espacios y en minúsculas; letras, números y los signos que admite esa red. */
const USUARIO: Record<Red, { patron: RegExp; es: string; en: string }> = {
  instagram: { patron: /^[a-z0-9._]{1,30}$/, es: "Escribe el usuario de Instagram (letras, números, punto o guion bajo).", en: "Type the Instagram username (letters, numbers, dot or underscore)." },
  tiktok: { patron: /^[a-z0-9._]{2,24}$/, es: "Escribe el usuario de TikTok (de 2 a 24 letras, números, punto o guion bajo).", en: "Type the TikTok username (2 to 24 letters, numbers, dot or underscore)." },
  youtube: { patron: /^[a-z0-9._-]{3,30}$/, es: "Escribe el identificador de YouTube (de 3 a 30 letras, números, punto, guion o guion bajo).", en: "Type the YouTube handle (3 to 30 letters, numbers, dot, hyphen or underscore)." },
  facebook: { patron: /^[a-z0-9.]{5,50}$/, es: "Escribe el usuario de la página de Facebook (de 5 a 50 letras, números o punto).", en: "Type the Facebook page username (5 to 50 letters, numbers or dot)." },
};

export function normalizarUsuario(red: Red, valor: unknown): string {
  const usuario = typeof valor === "string" ? valor.trim().replace(/^@/, "").toLowerCase() : "";
  const r = USUARIO[red];
  if (!r.patron.test(usuario)) throw new ErrorApiLocal("datos_invalidos", r.es, 400, { mensaje_en: r.en, campo: "usuario" });
  return usuario;
}

/** El id de la cuenta en Zernio: un texto de 1 a 100 letras. La misma regla al crear y al corregir (F7-33). */
function exigirIdZernio(zernio: unknown): string {
  if (typeof zernio !== "string" || !zernio.trim() || zernio.length > 100) {
    throw new ErrorApiLocal("datos_invalidos", "El identificador de la cuenta en Zernio no es válido.", 400, { mensaje_en: "The account ID in Zernio is not valid.", campo: "zernio_cuenta_id" });
  }
  return zernio.trim();
}

/**
 * F7-33: con algo enviándose, en duda o programado en esa cuenta no se le cambia el id de Zernio ni se quita: ese envío
 * se sigue en Zernio con la cuenta que tenía. Cuenta las publicaciones «pendiente» y los fijados en Zernio o en duda.
 */
function exigirSinPendientes(db: Database.Database, id: string, es: string, en: string): void {
  const n = (db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM publicacion WHERE cuenta_social_id = ? AND estado = 'pendiente' AND eliminado_en IS NULL)
            + (SELECT COUNT(*) FROM fijado WHERE cuenta_social_id = ? AND estado IN ('en_zernio', 'dudoso') AND eliminado_en IS NULL) AS n`,
    )
    .get(id, id) as { n: number }).n;
  if (n > 0) throw new ErrorApiLocal("cuenta_con_pendientes", es, 409, { mensaje_en: en });
}

export function crearCuenta(db: Database.Database, ids: { marca_id: string; persona_id: string }, datos: Record<string, unknown>): CuentaPublica {
  if (datos.red !== "instagram") throw new ErrorApiLocal("datos_invalidos", "En esta versión solo se puede conectar Instagram.", 400, { mensaje_en: "In this version only Instagram can be connected.", campo: "red" });
  const usuario = normalizarUsuario("instagram", datos.usuario);
  const zernio = datos.zernio_cuenta_id === undefined || datos.zernio_cuenta_id === null ? null : exigirIdZernio(datos.zernio_cuenta_id);
  const repetida = db.prepare("SELECT 1 FROM cuenta_social WHERE marca_id = ? AND red = 'instagram' AND usuario = ? AND eliminado_en IS NULL").get(ids.marca_id, usuario);
  if (repetida) throw new ErrorApiLocal("ya_existe", `@${usuario} ya está añadida.`, 409);
  const id = nuevoId();
  const ahora = ahoraIso();
  db.prepare(
    `INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, ?, ?, ?)`,
  ).run(id, ids.marca_id, ids.persona_id, usuario, zernio, ahora, ahora);
  return leerCuenta(db, id);
}

export const METAS = ["meta_reels_dia", "meta_trials_dia"] as const;

/** Una meta diaria (0037; en el central, 20261229000100): entero 0–50 o null. */
export function exigirMeta(datos: Record<string, unknown>, m: (typeof METAS)[number]): number | null {
  const v = datos[m];
  if (v !== null && !(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 50)) {
    throw new ErrorApiLocal("datos_invalidos", "La meta diaria es un número entero de 0 a 50, o vacía.", 400, { mensaje_en: "The daily goal is a whole number from 0 to 50, or empty.", campo: m });
  }
  return v as number | null;
}

/**
 * Regla 20: `{ ubicacion_id: "<id>" | null }`; las metas diarias (0037): `meta_reels_dia` y `meta_trials_dia`, enteros 0–50 o
 * null; y `zernio_cuenta_id` (F7-33): el id de la cuenta en Zernio, para ponerlo después de crearla o corregirlo.
 */
export function cambiarCuentaLocal(db: Database.Database, marca_id: string, id: string, datos: Record<string, unknown>): CuentaPublica {
  if (!db.prepare("SELECT 1 FROM cuenta_social WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, marca_id)) {
    throw new ErrorApiLocal("no_encontrado", "No existe esa cuenta.", 404);
  }
  const metas = METAS.filter((m) => m in datos);
  const conZernio = "zernio_cuenta_id" in datos;
  if (!("ubicacion_id" in datos) && !metas.length && !conZernio) {
    throw new ErrorApiLocal("datos_invalidos", "Manda la ubicación, una meta diaria o el identificador de Zernio.", 400, { mensaje_en: "Send the location, a daily goal or the Zernio ID." });
  }
  for (const m of metas) exigirMeta(datos, m);
  const valores: Record<string, unknown> = { ...datos };
  if (conZernio) {
    valores.zernio_cuenta_id = exigirIdZernio(datos.zernio_cuenta_id);
    exigirSinPendientes(
      db,
      id,
      "Esta cuenta tiene una publicación enviándose o programada. Espera a que salga antes de cambiar su identificador de Zernio.",
      "This account has a post being sent or scheduled. Wait until it is out before changing its Zernio ID.",
    );
  }
  const u = datos.ubicacion_id;
  if ("ubicacion_id" in datos && u !== null && !existeUbicacion(db, u, marca_id)) {
    throw new ErrorApiLocal("datos_invalidos", "Elige una ubicación que exista, o null para usar la de la marca.", 400, {
      mensaje_en: "Choose a location that exists, or null to use the brand's one.",
      campo: "ubicacion_id",
    });
  }
  const campos = [...("ubicacion_id" in datos ? (["ubicacion_id"] as const) : []), ...metas, ...(conZernio ? (["zernio_cuenta_id"] as const) : [])];
  db.prepare(`UPDATE cuenta_social SET ${campos.map((c) => `${c} = ?`).join(", ")}, actualizado_en = ? WHERE id = ?`).run(...campos.map((c) => valores[c]), ahoraIso(), id);
  return leerCuenta(db, id);
}

/**
 * F7-33: quita una cuenta en local. Solo la marca como eliminada: sus publicaciones y sus métricas se quedan, y el mismo
 * usuario se puede volver a añadir. Con algo enviándose o programado no se quita (409).
 */
export function quitarCuentaLocal(db: Database.Database, marca_id: string, id: string): void {
  if (!db.prepare("SELECT 1 FROM cuenta_social WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, marca_id)) {
    throw new ErrorApiLocal("no_encontrado", "No existe esa cuenta.", 404);
  }
  exigirSinPendientes(
    db,
    id,
    "Esta cuenta tiene una publicación enviándose o programada. Espera a que salga, o cancélala en Zernio, antes de quitar la cuenta.",
    "This account has a post being sent or scheduled. Wait until it is out, or cancel it in Zernio, before removing the account.",
  );
  const ahora = ahoraIso();
  db.prepare("UPDATE cuenta_social SET eliminado_en = ?, actualizado_en = ? WHERE id = ?").run(ahora, ahora, id);
}

/**
 * «Toca publicar» en Inicio: por cuenta, cuántas versiones vivas aún no se han subido a ella (ni publicadas ni pendientes,
 * como la regla de no repetir en la misma cuenta). shortcut: no mira la huella parecida ni los 4 días; si hace falta, usar comprobarReglas.
 */
export function versionesListasPorCuenta(db: Database.Database, marca_id: string): Record<string, number> {
  const filas = db
    .prepare(
      `SELECT c.id, (SELECT COUNT(*) FROM version v JOIN clip k ON k.id = v.clip_id AND k.eliminado_en IS NULL -- F7-12: el clip sigue vivo
                      WHERE v.marca_id = c.marca_id AND v.eliminado_en IS NULL
                       AND NOT EXISTS (SELECT 1 FROM publicacion p WHERE p.version_id = v.id AND p.cuenta_social_id = c.id
                                         AND p.estado IN ('pendiente','publicada') AND p.eliminado_en IS NULL)) AS n
         FROM cuenta_social c WHERE c.marca_id = ? AND c.eliminado_en IS NULL`,
    )
    .all(marca_id) as { id: string; n: number }[];
  return Object.fromEntries(filas.map((f) => [f.id, f.n]));
}
