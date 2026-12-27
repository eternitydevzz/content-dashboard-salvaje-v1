// F7-11: cancelar de verdad. Antes solo se podía parar un trabajo con un motor en marcha: mientras Claude preparaba la
// edición la app decía «no hay nada que parar», y un trabajo que esperaba en la cola no se podía quitar.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as cancelar from "@/app/api/trabajos/[id]/cancelar/route";
import { colaDeLaApp, leerTrabajo } from "@/lib/trabajos";
import { ejecutarMotor, exigirNoCancelado } from "@/lib/motores";
import { nuevoId } from "@/lib/ulid";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-27T00:00:00Z";

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});

const pedir = (id: string) => cancelar.POST(peticion("POST", `/api/trabajos/${id}/cancelar`, { cookie }), params({ id }));
/** Un trabajo puesto a mano en la base, sin pasar por la cola: no arranca ningún motor. */
function trabajo(tipo: string, estado: "en_cola" | "en_curso" | "hecho"): string {
  const id = nuevoId();
  db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, estado, pesado, entrada_json, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 1, '{}', ?, ?)").run(id, ids.marca_id, ids.persona_id, tipo, estado, T, T);
  return id;
}
function edicionDe(trabajo_id: string): string {
  const [bruto, clip, id] = [nuevoId(), nuevoId(), nuevoId()];
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 20, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
  db.prepare("INSERT INTO edicion (id, marca_id, persona_id, clip_origen_id, numero, carpeta, origen, trabajo_id, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 1, 'ediciones/x', 'estilo', ?, 'en_cola', ?, ?)").run(
    id, ids.marca_id, ids.persona_id, clip, trabajo_id, T, T,
  );
  return id;
}
const estadoEdicion = (id: string) => (db.prepare("SELECT estado FROM edicion WHERE id = ?").get(id) as { estado: string }).estado;

describe("F7-11 · quitar de la cola un trabajo que espera", () => {
  it("la edición que espera su turno se quita: el trabajo queda «cancelado» y su edición, fallida; nunca arranca", async () => {
    const t = trabajo("reelkit", "en_cola");
    const e = edicionDe(t);
    const r = await pedir(t);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toMatchObject({ cancelado: true });
    const visto = leerTrabajo(db, ids.marca_id, t);
    expect(visto?.estado).toBe("fallido");
    expect(visto?.resultado).toMatchObject({ codigo: "cancelado" });
    expect(estadoEdicion(e)).toBe("fallida");
    // ya no está en la cola: al despachar no se lanza
    colaDeLaApp(db).despachar();
    await colaDeLaApp(db).esperarVacia();
    expect(leerTrabajo(db, ids.marca_id, t)?.estado).toBe("fallido");
  });

  it("con un trabajo en marcha y otro esperando, se quita el que espera y la cola sigue con lo demás", async () => {
    const falso = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-raiz-"));
    for (const m of ["transcribir", "recortar"]) {
      fs.mkdirSync(path.join(falso, "motores", m), { recursive: true });
      fs.writeFileSync(path.join(falso, "motores", m, "ejecutar.py"), "import time\ntime.sleep(60)\n");
    }
    process.env.MCLIPS_RAIZ = falso;
    try {
      const cola = colaDeLaApp(db);
      const enMarcha = cola.encolar({ ...ids, tipo: "transcribir", entrada: { entradas: {}, opciones: {}, dominio: {} } });
      const esperando = cola.encolar({ ...ids, tipo: "recortar", entrada: { entradas: {}, opciones: {}, dominio: {} } });
      expect(leerTrabajo(db, ids.marca_id, esperando.id)?.estado).toBe("en_cola"); // los dos son pesados: va uno cada vez
      expect((await pedir(esperando.id)).status).toBe(200);
      expect(leerTrabajo(db, ids.marca_id, esperando.id)).toMatchObject({ estado: "fallido", resultado: { codigo: "cancelado" } });
      // el que está en marcha se para como siempre
      let r: Response | null = null;
      for (let i = 0; i < 100; i++) {
        r = await pedir(enMarcha.id);
        if (r.status === 200) break;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      expect(r?.status).toBe(200);
      await cola.esperarVacia();
      expect(leerTrabajo(db, ids.marca_id, enMarcha.id)?.estado).toBe("fallido");
    } finally {
      delete process.env.MCLIPS_RAIZ;
    }
  });
});

describe("F7-11 · cancelar mientras Claude prepara la edición (aún no hay motor en marcha)", () => {
  it("responde que sí, y el trabajo se para en el siguiente paso: ya no dice «no hay nada que parar»", async () => {
    const t = trabajo("reelkit", "en_curso");
    expect(() => exigirNoCancelado(t)).not.toThrow();
    const r = await pedir(t);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(() => exigirNoCancelado(t)).toThrowError(expect.objectContaining({ codigo: "cancelado" }));
  });

  it("un trabajo cancelado así no llega a lanzar su motor", async () => {
    const falso = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-raiz-"));
    const huella = path.join(falso, "se-lanzo.txt");
    fs.mkdirSync(path.join(falso, "motores", "huella"), { recursive: true });
    fs.writeFileSync(path.join(falso, "motores", "huella", "ejecutar.py"), `open(${JSON.stringify(huella)}, "w").write("si")\n`);
    process.env.MCLIPS_RAIZ = falso;
    try {
      const t = trabajo("versiones", "en_curso");
      expect((await pedir(t)).status).toBe(200);
      await expect(ejecutarMotor({ motor: "huella", trabajo_id: t, marca_id: ids.marca_id, entradas: {} })).rejects.toMatchObject({ codigo: "cancelado" });
      expect(fs.existsSync(huella)).toBe(false);
    } finally {
      delete process.env.MCLIPS_RAIZ;
    }
  });

  it("lo que no se puede parar no se da por cancelado: un trabajo hecho, o uno en curso de otro tipo sin motor, 409", async () => {
    expect((await pedir(trabajo("reelkit", "hecho"))).status).toBe(409);
    const otro = trabajo("carrusel", "en_curso");
    expect((await pedir(otro)).status).toBe(409);
    expect(() => exigirNoCancelado(otro)).not.toThrow();
  });
});
