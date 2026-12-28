import { describe, it, expect, beforeEach, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as lista from "@/app/api/trabajos/route";
import * as uno from "@/app/api/trabajos/[id]/route";
import { colaDeLaApp } from "@/lib/trabajos";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let clip: string;

beforeAll(() => {
  clip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mclips-tr-")), "clip.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=180x320:rate=30", "-t", "10", "-c:v", "libx264", "-pix_fmt", "yuv420p", clip]);
});

beforeEach(async () => {
  ({ db } = prepararApp());
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
  const f = db.prepare("SELECT id marca_id FROM marca").get() as { marca_id: string };
  const p = db.prepare("SELECT id persona_id FROM persona").get() as { persona_id: string };
  ids = { marca_id: f.marca_id, persona_id: p.persona_id };
});

describe("/api/trabajos", () => {
  it("lista vacía y exige sesión", async () => {
    expect(await (await lista.GET(peticion("GET", "/api/trabajos", { cookie }))).json()).toEqual({ trabajos: [] });
    expect((await lista.GET(peticion("GET", "/api/trabajos"))).status).toBe(401);
  });

  it("un trabajo de motor real (huella) termina con su resultado y se ve en la lista y por id", async () => {
    const cola = colaDeLaApp(db);
    const t = cola.encolar({ ...ids, tipo: "huella", entrada: { entradas: { video: clip } } });
    await cola.esperarVacia();
    const l = await (await lista.GET(peticion("GET", "/api/trabajos", { cookie }))).json();
    expect(l.trabajos).toHaveLength(1);
    expect(l.trabajos[0]).toMatchObject({ id: t.id, tipo: "huella", estado: "hecho", progreso: 1 });
    expect(l.trabajos[0].resultado.datos.huella_dhash).toHaveLength(2);
    expect(l.trabajos[0]).not.toHaveProperty("entrada_json");
    const u = await (await uno.GET(peticion("GET", `/api/trabajos/${t.id}`, { cookie }), params({ id: t.id }))).json();
    expect(u.estado).toBe("hecho");
    expect((await uno.GET(peticion("GET", "/api/trabajos/NOEXISTE", { cookie }), params({ id: "NOEXISTE" }))).status).toBe(404);
  });

  it("si el motor falla, el trabajo queda fallido con el mensaje en español y el error en Logs", async () => {
    const corto = path.join(path.dirname(clip), "corto.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", clip, "-t", "2", "-c", "copy", corto]);
    const cola = colaDeLaApp(db);
    const t = cola.encolar({ ...ids, tipo: "huella", entrada: { entradas: { video: corto } } });
    await cola.esperarVacia();
    const u = await (await uno.GET(peticion("GET", `/api/trabajos/${t.id}`, { cookie }), params({ id: t.id }))).json();
    expect(u.estado).toBe("fallido");
    expect(u.resultado.error).toMatch(/dura/);
    expect((db.prepare("SELECT COUNT(*) n FROM error_app").get() as { n: number }).n).toBe(1);
  });

  it("GET /api/trabajos/:id trae el paso mientras está en curso y null al terminar (informe 17, punto 4)", async () => {
    const cola = colaDeLaApp(db);
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    let avisado!: () => void;
    const yaAviso = new Promise<void>((r) => (avisado = r));
    cola.registrar("con_paso", { pesado: false }, async (_e, ctx) => {
      ctx.avisar(0.4, "recortando");
      avisado();
      await espera;
      return { ok: true };
    });
    const t = cola.encolar({ ...ids, tipo: "con_paso", entrada: {} });
    await yaAviso;
    const leer = async () => (await uno.GET(peticion("GET", `/api/trabajos/${t.id}`, { cookie }), params({ id: t.id }))).json();
    expect(await leer()).toMatchObject({ estado: "en_curso", progreso: 0.4, paso: "recortando" });
    soltar();
    await cola.esperarVacia();
    expect(await leer()).toMatchObject({ estado: "hecho", paso: null });
  });
});
