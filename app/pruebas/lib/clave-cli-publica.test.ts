// Una clave de CLI publica: vista previa y confirmar. Zernio simulado (MCLIPS_SIMULAR=1).
import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { crearCuenta, crearVersion, type Ids } from "../fixtura";
import { crearClaveCli } from "@/lib/claves-cli";
import { olvidarTokens } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import { marcaActual } from "@/lib/api";
import * as sesion from "@/app/api/sesion/route";
import * as previa from "@/app/api/publicaciones/vista-previa/route";
import * as publicarRuta from "@/app/api/publicaciones/route";

let db: Database.Database;
let datos: string;

function conClave(ruta: string, clave: string, cuerpo: unknown): Request {
  return new Request(`http://127.0.0.1:4317${ruta}`, {
    method: "POST",
    headers: { authorization: `Bearer ${clave}`, "x-mclips-quien": "claude_cli", "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
}

/** Vista previa y confirmar con la clave: devuelve los dos estados y el código de error si lo hay. */
async function publicarConClave(clave: string, cuerpo: Record<string, unknown>): Promise<{ previa: number; codigo?: string; publicar?: number }> {
  const r = await previa.POST(conClave("/api/publicaciones/vista-previa", clave, cuerpo));
  const j = await r.json();
  if (r.status !== 200) return { previa: r.status, codigo: j.error?.codigo };
  const c = await publicarRuta.POST(conClave("/api/publicaciones", clave, { confirmar: true, token_confirmacion: j.token_confirmacion }));
  return { previa: r.status, publicar: c.status, codigo: c.status === 201 ? undefined : (await c.json()).error?.codigo };
}

beforeEach(() => {
  ({ db, datos } = prepararApp());
  process.env.MCLIPS_SIMULAR = "1";
  olvidarTokens();
  reiniciarLimites();
});

describe("la clave de CLI publica", () => {
  it("vista previa y confirmar con la clave: 200 y 201", async () => {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
    expect(cookieDe(r)).toMatch(/=/);
    const persona = (db.prepare("SELECT id FROM persona LIMIT 1").get() as { id: string }).id;
    const local: Ids = { marca_id: marcaActual(db)!, persona_id: persona };
    const cuenta = crearCuenta(db, local, "local_ig");
    const { clave } = crearClaveCli(db, local, "Claude Code");
    const cuerpo = { version_id: crearVersion(db, datos, local).version, cuenta_social_id: cuenta, tipo: "trial" };
    expect(await publicarConClave(clave, cuerpo)).toEqual({ previa: 200, publicar: 201 });
  });
});
