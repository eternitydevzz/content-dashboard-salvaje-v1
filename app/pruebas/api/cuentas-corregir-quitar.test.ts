// F7-33: en local, el ID de Zernio de una cuenta se puede poner y corregir después de crearla, y la cuenta se puede quitar.
// Antes, una cuenta guardada sin ID (la pantalla dice «puedes dejarlo para después») no podía publicar nunca.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import { prepararPublicacion } from "@/lib/publicaciones";
import * as sesion from "@/app/api/sesion/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as cuenta from "@/app/api/cuentas/[id]/route";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-19T00:00:00Z";
const ID_ZERNIO = "66b2e19d8c3f5a7e9d0b1c2d";

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES ('CA', ?, ?, 'instagram', 'cuenta.a', ?, ?)").run(ids.marca_id, ids.persona_id, T, T);
});

const poner = (id: string, cuerpo: unknown) => cuenta.PUT(peticion("PUT", `/api/cuentas/${id}`, { cookie, cuerpo }), params({ id }));
const quitar = (id: string) => cuenta.DELETE(peticion("DELETE", `/api/cuentas/${id}`, { cookie }), params({ id }));
const crear = (cuerpo: unknown) => cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo }));
const listar = async () => (await (await cuentas.GET(peticion("GET", "/api/cuentas", { cookie }))).json()).cuentas as { id: string; usuario: string; zernio_cuenta_id: string | null }[];

function versionLista(): string {
  const v = "VA";
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES ('BA', ?, ?, 'archivo', ?, ?)").run(ids.marca_id, ids.persona_id, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES ('KA', ?, ?, 'BA', 0, 30, ?, ?)").run(ids.marca_id, ids.persona_id, T, T);
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, "versiones/VA.mp4"), "video de prueba");
  db.prepare(
    "INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, 'KA', 'vertical_completo', 'Gancho corto aquí #uno #dos', 'h-VA', 'versiones/VA.mp4', 1, ?, ?)",
  ).run(v, ids.marca_id, ids.persona_id, T, T);
  return v;
}
function publicacion(estado: "pendiente" | "publicada" | "fallida", v: string) {
  db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'CA', 'trial', ?, ?, ?)").run(`P-${estado}`, ids.marca_id, ids.persona_id, v, estado, T, T);
}

describe("F7-33 · poner y corregir el ID de Zernio en local", () => {
  it("una cuenta guardada sin ID lo recibe después y lo devuelve la lista", async () => {
    const r = await poner("CA", { zernio_cuenta_id: `  ${ID_ZERNIO}  ` });
    expect(r.status, await r.clone().text()).toBe(200);
    expect((await r.json()).cuenta).toMatchObject({ id: "CA", zernio_cuenta_id: ID_ZERNIO });
    expect((await listar()).find((c) => c.id === "CA")?.zernio_cuenta_id).toBe(ID_ZERNIO);
  });

  it("sin ID la cuenta no deja preparar una publicación; con el ID puesto, sí", async () => {
    const v = versionLista();
    const pedido = { version_id: v, cuenta_social_id: "CA", tipo: "trial" as const };
    expect(() => prepararPublicacion(db, ids.marca_id, pedido)).toThrow();
    expect((await poner("CA", { zernio_cuenta_id: ID_ZERNIO })).status).toBe(200);
    expect(prepararPublicacion(db, ids.marca_id, pedido).zernio_cuenta_id).toBe(ID_ZERNIO);
  });

  it("un ID mal escrito se corrige por otro", async () => {
    await poner("CA", { zernio_cuenta_id: "mal-escrito" });
    expect((await (await poner("CA", { zernio_cuenta_id: ID_ZERNIO })).json()).cuenta.zernio_cuenta_id).toBe(ID_ZERNIO);
  });

  it("rechaza un ID vacío, de más de 100 letras o que no es texto (la misma regla que al crear)", async () => {
    for (const malo of ["", "   ", "x".repeat(101), 123, true, {}]) {
      const r = await poner("CA", { zernio_cuenta_id: malo });
      expect(r.status, JSON.stringify(malo)).toBe(400);
      expect((await r.json()).error.campo).toBe("zernio_cuenta_id");
    }
    expect((await listar())[0].zernio_cuenta_id).toBeNull();
  });

  it("no cambia el ID si la cuenta tiene un envío pendiente o programado: 409 y lo explica", async () => {
    await poner("CA", { zernio_cuenta_id: ID_ZERNIO });
    publicacion("pendiente", versionLista());
    const r = await poner("CA", { zernio_cuenta_id: "otro-id" });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatchObject({ codigo: "cuenta_con_pendientes" });
    expect((await listar())[0].zernio_cuenta_id).toBe(ID_ZERNIO);
    // la ubicación y las metas sí se pueden seguir cambiando
    expect((await poner("CA", { meta_reels_dia: 2 })).status).toBe(200);
  });
});

describe("F7-33 · quitar una cuenta en local", () => {
  it("la quita de la lista, sin borrar la fila, sus publicaciones ni sus métricas", async () => {
    const v = versionLista();
    publicacion("publicada", v);
    db.prepare("INSERT INTO metrica (id, marca_id, persona_id, publicacion_id, leida_en, vistas, creado_en, actualizado_en) VALUES ('M1', ?, ?, 'P-publicada', ?, 10, ?, ?)").run(ids.marca_id, ids.persona_id, T, T, T);
    const r = await quitar("CA");
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await listar()).toEqual([]);
    expect((db.prepare("SELECT eliminado_en FROM cuenta_social WHERE id = 'CA'").get() as { eliminado_en: string | null }).eliminado_en).toBeTruthy();
    expect(db.prepare("SELECT COUNT(*) AS n FROM publicacion WHERE eliminado_en IS NULL").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM metrica").get()).toEqual({ n: 1 });
  });

  it("después se puede volver a añadir el mismo usuario (antes respondía «ya está añadida»)", async () => {
    expect((await quitar("CA")).status).toBe(200);
    const r = await crear({ red: "instagram", usuario: "cuenta.a", zernio_cuenta_id: ID_ZERNIO });
    expect(r.status, await r.clone().text()).toBe(201);
    expect(await listar()).toMatchObject([{ usuario: "cuenta.a", zernio_cuenta_id: ID_ZERNIO }]);
  });

  it("con un envío pendiente o programado no se quita: 409 y lo explica", async () => {
    publicacion("pendiente", versionLista());
    const r = await quitar("CA");
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatchObject({ codigo: "cuenta_con_pendientes" });
    expect(await listar()).toHaveLength(1);
  });

  it("una publicación fallida no impide quitarla", async () => {
    publicacion("fallida", versionLista());
    expect((await quitar("CA")).status).toBe(200);
  });

  it("una cuenta que no existe, o ya quitada, da 404", async () => {
    expect((await quitar("NO")).status).toBe(404);
    await quitar("CA");
    expect((await quitar("CA")).status).toBe(404);
  });
});
