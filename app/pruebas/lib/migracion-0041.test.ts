// Tarea 6.3: la migración 0041 apunta con qué versión de la API de Zernio se envió cada publicación y cada fijado.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { API_ZERNIO } from "@/integraciones/zernio/cliente";
import { puedeReenviarse } from "@/lib/publicaciones";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

describe("migración 0041 · versión de la API de Zernio", () => {
  it("v1 en todas las publicaciones y en los fijados ya enviados; NULL en los solo generados", () => {
    const antes = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0041-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0041")) fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(antes, f));
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, antes);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const m = c.marca.id, p = c.persona.id;
    db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES ('C1', ?, ?, 'instagram', 'ana', ?, ?)").run(m, p, T, T);
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES ('B1', ?, ?, 'archivo', ?, ?)").run(m, p, T, T);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES ('K1', ?, ?, 'B1', 0, 30, ?, ?)").run(m, p, T, T);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, creado_en, actualizado_en) VALUES ('V1', ?, ?, 'K1', 'base', ?, ?)").run(m, p, T, T);
    const pub = db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'V1', 'C1', 'trial', ?, ?, ?)");
    for (const e of ["pendiente", "publicada", "fallida"]) pub.run(e, m, p, e, T, T);
    const fij = db.prepare("INSERT INTO fijado (id, marca_id, persona_id, trabajo_id, n, frase, ruta, estado, zernio_post_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'T', ?, 'f', 'r', ?, ?, ?, ?)");
    ["generado", "en_zernio", "dudoso", "publicada", "fallida"].forEach((e, i) => fij.run(e, m, p, i + 1, e, null, T, T));
    fij.run("con_id", m, p, 6, "generado", "ZP", T, T);

    expect(aplicarMigraciones(db, CARPETA_MIGRACIONES)[0]).toBe("0041_publicacion_zernio_api.sql");
    const api = (tabla: string) => Object.fromEntries((db.prepare(`SELECT id, zernio_api FROM ${tabla}`).all() as { id: string; zernio_api: string | null }[]).map((f) => [f.id, f.zernio_api]));
    expect(api("publicacion")).toEqual({ pendiente: "v1", publicada: "v1", fallida: "v1" });
    expect(api("fijado")).toEqual({ generado: null, en_zernio: "v1", dudoso: "v1", publicada: "v1", fallida: "v1", con_id: "v1" });
    for (const tabla of ["publicacion", "fijado"]) {
      db.prepare(`UPDATE ${tabla} SET zernio_api = 'v2'`).run();
      expect(() => db.prepare(`UPDATE ${tabla} SET zernio_api = 'v3'`).run()).toThrow(/CHECK/);
    }
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });

  it("puedeReenviarse: solo se bloquea lo dudoso de otra versión; la app envía por v2", () => {
    expect(API_ZERNIO).toBe("v2");
    expect(puedeReenviarse({ zernio_api: "v1", dudosa: true }, "v2")).toBe(false);
    expect(puedeReenviarse({ zernio_api: null, dudosa: true }, "v2")).toBe(false);
    expect(puedeReenviarse({ zernio_api: "v1", dudosa: true }, "v1")).toBe(true);
    expect(puedeReenviarse({ zernio_api: "v2", dudosa: true }, "v2")).toBe(true);
    expect(puedeReenviarse({ zernio_api: "v1", dudosa: false }, "v2")).toBe(true);
  });
});
