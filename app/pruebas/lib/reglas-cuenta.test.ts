// F4b (V2-FR-027): el aviso 6:1 (Trial Reels por cada Reel de feed) y la hora libre de la regla de 30–45 min.
import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import { crearCuenta, crearVersion, type Ids } from "../fixtura";
import { nuevoId } from "@/lib/ulid";
import { horaLibre } from "@/lib/hora-libre";
import { prepararPublicacion, avisoFeed } from "@/lib/publicaciones";

const T = "2026-12-01T00:00:00.000Z";
const ids: Ids = { marca_id: "M", persona_id: "P" };
let db: Database.Database;
let datos: string;
let cuenta: string;

const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

function publicada(p: { cuando: string; tipo?: "trial" | "normal"; carrusel?: boolean; estado?: string }): void {
  const version = p.carrusel ? null : crearVersion(db, datos, ids).version;
  let carrusel: string | null = null;
  if (p.carrusel) {
    carrusel = nuevoId();
    db.prepare("INSERT INTO carrusel (id, marca_id, persona_id, origen, fase, creado_en, actualizado_en) VALUES (?, 'M', 'P', 'guion', 'cerrado', ?, ?)").run(carrusel, p.cuando, p.cuando);
  }
  db.prepare(
    "INSERT INTO publicacion (id, marca_id, persona_id, version_id, carrusel_id, cuenta_social_id, tipo, estado, publicada_en, creado_en, actualizado_en) VALUES (?, 'M', 'P', ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(nuevoId(), version, carrusel, cuenta, p.tipo ?? "trial", p.estado ?? "publicada", p.cuando, p.cuando, p.cuando);
}

beforeEach(() => {
  ({ db, datos } = prepararApp());
  process.env.MCLIPS_SIMULAR = "1";
  db.prepare("INSERT INTO persona (id, email, hash_contrasena, hash_recuperacion, creado_en, actualizado_en) VALUES ('P', 'a@b.c', 'x', 'y', ?, ?)").run(T, T);
  db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES ('M', 'Maestria', ?, ?)").run(T, T);
  cuenta = crearCuenta(db, ids);
});

describe("avisoFeed (V2-FR-027): más de 6 Trial Reels por cada reel de feed avisa, sin bloquear", () => {
  const pubs = (trials: number, feed: number) => [...Array(trials).fill({ tipo: "trial" }), ...Array(feed).fill({ tipo: "feed" })];
  it("cuenta trials y feed y avisa solo por encima de 6:1", () => {
    expect(avisoFeed(pubs(7, 1))).toEqual({ trials: 7, feed: 1, aviso: true });
    expect(avisoFeed(pubs(6, 1))).toEqual({ trials: 6, feed: 1, aviso: false });
    expect(avisoFeed(pubs(7, 0)).aviso).toBe(true); // sin feed: max(feed, 1)
    expect(avisoFeed(pubs(13, 2)).aviso).toBe(true);
    expect(avisoFeed([{ tipo: "normal" }, { tipo: "trial" }])).toEqual({ trials: 1, feed: 1, aviso: false }); // «normal» = feed
  });

  it("con 6 trials y 1 feed en la cuenta, el 7.º trial avisa y deja publicar; un reel normal no avisa", () => {
    const { version } = crearVersion(db, datos, ids);
    for (let i = 0; i < 6; i++) publicada({ cuando: hace(60 * 24 * (i + 1) + 60) });
    publicada({ cuando: hace(60 * 24 * 8), tipo: "normal" });
    const p = prepararPublicacion(db, "M", { version_id: version, cuenta_social_id: cuenta, tipo: "trial" });
    expect(p.avisos.join(" ")).toMatch(/7 Trial Reels por 1 reel de feed/);
    expect(p.avisos_en.join(" ")).toMatch(/7 Trial Reels for 1 feed reel/);
    const n = prepararPublicacion(db, "M", { version_id: version, cuenta_social_id: cuenta, tipo: "normal" });
    expect(n.avisos.join(" ")).not.toMatch(/Trial Reels por/);
  });

  it("6 trials y 1 carrusel: el 7.º trial avisa (el carrusel no es un reel de feed)", () => {
    for (let i = 0; i < 6; i++) publicada({ cuando: hace(60 * 24 * (i + 1) + 60) });
    publicada({ cuando: hace(60 * 24 * 8), tipo: "normal", carrusel: true });
    const { version } = crearVersion(db, datos, ids);
    const p = prepararPublicacion(db, "M", { version_id: version, cuenta_social_id: cuenta, tipo: "trial" });
    expect(p.avisos.join(" ")).toMatch(/7 Trial Reels por 0 reeles de feed/);
  });
});

describe("horaLibre", () => {
  const ahora = new Date("2026-12-15T12:00:20.000Z");

  it("sin subidas cerca: ahora + 2 min, al minuto siguiente", () => {
    expect(horaLibre(db, cuenta, ahora).toISOString()).toBe("2026-12-15T12:03:00.000Z");
  });

  it("con una subida hace 10 min: esa subida + 31 a 45 min (según el azar)", () => {
    publicada({ cuando: "2026-12-15T11:50:00.000Z" });
    expect(horaLibre(db, cuenta, ahora, () => 0).toISOString()).toBe("2026-12-15T12:21:00.000Z");
    expect(horaLibre(db, cuenta, ahora, () => 1).toISOString()).toBe("2026-12-15T12:35:00.000Z");
  });

  it("salta también las pendientes programadas detrás; las fallidas no cuentan", () => {
    publicada({ cuando: "2026-12-15T11:50:00.000Z" });
    publicada({ cuando: "2026-12-15T12:30:00.000Z", estado: "pendiente" });
    publicada({ cuando: "2026-12-15T13:05:00.000Z", estado: "fallida" });
    expect(horaLibre(db, cuenta, ahora, () => 0).toISOString()).toBe("2026-12-15T13:01:00.000Z");
  });
});
