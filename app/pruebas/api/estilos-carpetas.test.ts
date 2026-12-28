// F7 (V2-FR-060): rutas de carpetas de estilos.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as carpetas from "@/app/api/estilos/carpetas/route";
import * as carpeta from "@/app/api/estilos/[id]/carpeta/route";

let db: Database.Database;
let datos: string;

function estilo(id: string, nombre: string, marca_id: string, persona_id: string, opciones: { spec?: string; carpeta_menu?: string; estado?: string } = {}): void {
  const dir = path.join(datos, "estilos", id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "spec.json"), opciones.spec ?? "{}");
  const ahora = "2026-12-01T00:00:00Z";
  db.prepare(
    "INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en, carpeta_menu) VALUES (?, ?, ?, ?, ?, 'reelkit', ?, ?, ?, ?)",
  ).run(id, marca_id, persona_id, nombre, `estilos/${id}`, opciones.estado ?? "validado", ahora, ahora, opciones.carpeta_menu ?? "Viral");
}

describe("modo local (v1)", () => {
  let cookie: string;
  const ids = () => db.prepare("SELECT m.id AS marca, p.id AS persona FROM marca m, persona p LIMIT 1").get() as { marca: string; persona: string };

  beforeEach(async () => {
    ({ db, datos } = prepararApp());
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  });

  it("GET /api/estilos/carpetas da el árbol con los estilos del menú; un estilo roto no aparece", async () => {
    const { marca, persona } = ids();
    estilo("E1", "Bueno", marca, persona, { carpeta_menu: "Motion/Rápidos" });
    estilo("E2", "Roto", marca, persona, { spec: "{ roto" });
    estilo("E3", "Borrador", marca, persona, { estado: "borrador" });
    const r = await carpetas.GET(peticion("GET", "/api/estilos/carpetas", { cookie }));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.carpetas.map((c: { ruta: string }) => c.ruta)).toEqual(["Viral", "Motion", "Talking head"]);
    const motion = j.carpetas.find((c: { ruta: string }) => c.ruta === "Motion");
    expect(motion.subcarpetas[0].estilos.map((e: { nombre: string }) => e.nombre)).toEqual(["Bueno"]);
    expect(JSON.stringify(j.carpetas)).not.toContain("Roto");
    expect(j.rotos.map((e: { nombre: string }) => e.nombre)).toEqual(["Roto"]);
  });

  it("PUT /api/estilos/:id/carpeta mueve el estilo; una carpeta que no vale da 400", async () => {
    const { marca, persona } = ids();
    estilo("E1", "Bueno", marca, persona);
    const mover = (cuerpo: unknown) => carpeta.PUT(peticion("PUT", "/api/estilos/E1/carpeta", { cookie, cuerpo }), params({ id: "E1" }));
    const r = await mover({ carpeta: " Talking head / Entrevistas " });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ estilo: { id: "E1", carpeta_menu: "Talking head/Entrevistas" } });
    expect((await mover({ carpeta: "../fuera" })).status).toBe(400);
    expect((await carpeta.PUT(peticion("PUT", "/api/estilos/NO/carpeta", { cookie, cuerpo: { carpeta: "Viral" } }), params({ id: "NO" }))).status).toBe(404);
  });
});
