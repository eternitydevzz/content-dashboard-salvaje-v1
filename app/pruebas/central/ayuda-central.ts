// Ayudas de las pruebas contra el central LOCAL (oleada 2): clave de servicio, sesión de una persona de la semilla y
// «equipos» (cada uno, su SQLite en memoria y su carpeta de datos, como un Mac de verdad). Nunca contra un proyecto real.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type Database from "better-sqlite3";
import { fijarBase } from "@/lib/base";
import { baseDePrueba } from "../ayuda";
import { atenderEncargos } from "@/lib/central/encargos";
import { aplicarEstadoPost } from "@/lib/estado-publicacion";

export const URL_CENTRAL = process.env.MCLIPS_CENTRAL_URL;
export const ANON = process.env.MCLIPS_CENTRAL_ANON;
const CARPETA_CENTRAL = path.resolve(__dirname, "../../../central");

export const CONTRASENA = "prueba-1234";
export const JOHN = "01JCJ0HN000000000000000000";
export const CRIS = "01JCCR1S000000000000000000";
export const CUENTA_MATEO = "01JCUENTAJOHNMATEO0000000";
export const CUENTA_LUCIA = "01JCUENTAJOHNLUCIA0000000";
export const CUENTA_OFICIAL = "01JCUENTAJOHNOFICIAL00000"; // compartida
export const PUB_MATEO = "01JPUBJOHNMATEO000000000";
export const PUB_LUCIA = "01JPUBJOHNLUCIA000000000";
export const PUB_ANA = "01JPUBCRISANA0000000000";
/** Id de cuenta de Zernio de las respuestas grabadas (listar-cuentas.json). */
export const ZERNIO_CUENTA = "66b2e19d8c3f5a7e9d0b1c2d";

export interface Persona {
  id: string;
  email: string;
  contrasena: string;
}
const p = (n: number, nombre: string): Persona => ({ id: `00000000-0000-4000-a000-00000000000${n}`, email: `${nombre}@prueba.local`, contrasena: CONTRASENA });
/** Las 8 personas de `central/supabase/seed.sql`. */
export const SEMILLA = {
  cristian: p(1, "cristian"),
  saul: p(2, "saul"),
  pacheco: p(3, "pacheco"),
  coord: p(4, "coord"),
  mateo: p(5, "mateo"),
  lucia: p(6, "lucia"),
  ana: p(7, "ana"),
  john: p(8, "john"),
};

/** Clave de servicio del local (supabase status), para preparar datos y limpiar. Nunca de un proyecto real. */
export function servicio(): SupabaseClient {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL_CENTRAL ?? "")) throw new Error(`Solo contra el local, no contra ${URL_CENTRAL}`);
  const salida = execFileSync("supabase", ["status", "-o", "env", "--workdir", CARPETA_CENTRAL], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const clave = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(salida)?.[1];
  if (!clave) throw new Error("supabase status no da SERVICE_ROLE_KEY: ¿está arrancado el local?");
  return createClient(URL_CENTRAL!, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Cliente de supabase-js con la sesión de una persona (sin pasar por la app): lo que vería quien llama al servidor. */
export async function como(email: string, contrasena = CONTRASENA): Promise<SupabaseClient> {
  const c = createClient(URL_CENTRAL!, ANON!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: contrasena });
  if (error) throw new Error(`No entra ${email}: ${error.message}`);
  return c;
}

/** Un equipo (un Mac): su base local y su carpeta de datos. */
export interface Equipo {
  nombre: string;
  db: Database.Database;
  datos: string;
}

export function nuevoEquipo(nombre: string): Equipo {
  return { nombre, db: baseDePrueba(), datos: fs.mkdtempSync(path.join(os.tmpdir(), `mclips-${nombre}-`)) };
}

/** Pone este equipo como «la app abierta» (base y carpeta de datos) y ejecuta `f`. Las pruebas van una detrás de otra. */
export function en<T>(e: Equipo, f: () => T): T {
  fijarBase(e.db);
  process.env.MCLIPS_DATOS = e.datos;
  return f();
}

/** Buzón de pruebas del Supabase local (Mailpit). Nunca un email de verdad: solo contra el local. */
export const BUZON = "http://127.0.0.1:54324";

/** IDs de los mensajes del buzón para un destinatario (para saber luego cuál es nuevo). */
export async function correosPara(email: string): Promise<{ ID: string; Subject: string }[]> {
  const r = await fetch(`${BUZON}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  if (!r.ok) throw new Error(`Mailpit: HTTP ${r.status}`);
  return ((await r.json()) as { messages: { ID: string; Subject: string }[] }).messages;
}

/** Espera un email nuevo (que no estaba en `antes`) para `email` y devuelve el enlace de Auth (/auth/v1/verify?…) de su texto. */
export async function enlaceDelBuzon(email: string, antes: { ID: string }[] = []): Promise<{ enlace: string; asunto: string }> {
  for (let i = 0; i < 75; i++) {
    const nuevo = (await correosPara(email)).find((m) => !antes.some((a) => a.ID === m.ID));
    if (nuevo) {
      const m = (await (await fetch(`${BUZON}/api/v1/message/${nuevo.ID}`)).json()) as { Text?: string; HTML?: string; Subject?: string };
      const enlace = /https?:\/\/[^\s"<>]+\/auth\/v1\/verify\?[^\s"<>]+/.exec(`${m.Text ?? ""} ${m.HTML ?? ""}`)?.[0];
      if (!enlace) throw new Error(`Sin enlace en el email: ${m.Text}`);
      return { enlace: enlace.replace(/&amp;/g, "&"), asunto: m.Subject ?? nuevo.Subject };
    }
    await new Promise((ok) => setTimeout(ok, 200));
  }
  throw new Error(`No llegó el email a ${email}`);
}

/**
 * S2-2 (central 20261224000100): lo que sube un clipper como «publicada» queda «pendiente» hasta que metricas-hora lo ve en
 * Zernio en su cuenta. Las historias lo hacen a mano con el servicio (lo mismo que marcarPublicada).
 */
export async function confirmarEnZernio(ids: string[]): Promise<void> {
  const { error } = await servicio().from("publicacion").update({ estado: "publicada" }).in("id", ids).eq("estado", "pendiente").not("zernio_post_id", "is", null);
  if (error) throw new Error(error.message);
}

/**
 * Zernio v2: un envío inmediato queda «pendiente» y se cierra cuando Zernio dice que ha salido. Esto es esa respuesta para una
 * publicación de este equipo (a la hora `cuando`): queda «publicada» y encola su fila y su evento «subido» para el central.
 */
export function cerrarPublicada(db: Database.Database, id: string, cuando = new Date().toISOString()): void {
  const p = db.prepare("SELECT marca_id, persona_id, zernio_post_id FROM publicacion WHERE id = ? AND estado = 'pendiente'").get(id) as { marca_id: string; persona_id: string; zernio_post_id: string };
  if (!p?.zernio_post_id) throw new Error(`La publicación ${id} no está pendiente con su id de Zernio`);
  aplicarEstadoPost(db, p, id, { id: p.zernio_post_id, status: "published", publishedAt: cuando }, "prueba");
}

/** D3-3 (central 20261224000300): tomar_encargos da uno cada vez; atiende pasada tras pasada hasta vaciar. */
export async function atenderTodos(db: Database.Database, token: string): Promise<number> {
  let total = 0;
  for (let n = await atenderEncargos(db, token); n > 0; n = await atenderEncargos(db, token)) total += n;
  return total;
}
