// Fase 2 de la auditoría (23-dic): la frase del rótulo la escribe Claude. Con un ejecutor falso: nunca de verdad.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import { fijarEjecutorIA } from "@/lib/ia";
import { limpiarFraseRotulo, planificarRotulo } from "@/lib/rotulo";
import { specParaEstilo } from "@/lib/guardar-estilo";

const DICHO = "18.875 dólares es lo que hice en siete días con mi agencia de AI";

describe("limpiarFraseRotulo", () => {
  it("admite una frase corta y rechaza las cortadas, largas o con cifras que no dice", () => {
    expect(limpiarFraseRotulo("  Hice 18.875 dólares\nen siete días ", DICHO)).toBe("Hice 18.875 dólares en siete días");
    for (const mala of ["Hice 18.875 dólares en…", "Hice dinero...", "Hice 20.000 dólares", "Hola", "a ".repeat(40), 3, null]) expect(limpiarFraseRotulo(mala, DICHO)).toBeNull();
  });
});

describe("planificarRotulo", () => {
  let db: Database.Database;
  let ruta: string;
  let tr: string;
  let respuesta: string;
  let llamadas: number;
  const ids = { marca_id: "M", persona_id: "P" };
  const T = "2026-12-01T00:00:00.000Z";
  const poner = (spec: object) => fs.writeFileSync(ruta, JSON.stringify(spec));
  const leer = () => JSON.parse(fs.readFileSync(ruta, "utf8")) as Record<string, unknown>;

  beforeEach(() => {
    let datos: string;
    ({ db, datos } = prepararApp());
    db.prepare("INSERT INTO persona (id, email, hash_contrasena, hash_recuperacion, creado_en, actualizado_en) VALUES ('P', 'a@b.c', 'x', 'y', ?, ?)").run(T, T);
    db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES ('M', 'Maestria', ?, ?)").run(T, T);
    ruta = path.join(datos, "spec.json");
    tr = path.join(datos, "transcripcion.json");
    fs.writeFileSync(tr, JSON.stringify({ palabras: DICHO.split(" ").map((texto, i) => ({ texto, inicio: i, fin: i + 0.5 })) }));
    llamadas = 0;
    respuesta = JSON.stringify({ frase: "Hice 18.875 dólares en siete días" });
    fijarEjecutorIA(async (_p, args) => {
      if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
      if (args[0] === "auth") return { codigo: 0, salida: JSON.stringify({ loggedIn: true }) };
      llamadas++;
      return { codigo: 0, salida: respuesta, stdout: respuesta };
    });
  });
  afterEach(() => fijarEjecutorIA(null));

  it("escribe la frase en el spec con una sola llamada; al reeditar ya no gasta", async () => {
    poner({ rotulo: { y: 300 } });
    expect(await planificarRotulo(db, ids, ruta, tr)).toBeNull();
    expect(leer()).toEqual({ rotulo: { y: 300 }, rotulo_frase: "Hice 18.875 dólares en siete días" });
    await planificarRotulo(db, ids, ruta, tr);
    expect(llamadas).toBe(1);
  });

  it("sin rótulo no llama a Claude", async () => {
    poner({ look: {} });
    expect(await planificarRotulo(db, ids, ruta, tr)).toBeNull();
    expect(llamadas).toBe(0);
  });

  it("si Claude inventa una cifra, no se usa y se avisa", async () => {
    respuesta = JSON.stringify({ frase: "Hice 50.000 dólares en siete días" });
    poner({ formato: "texto_musica" });
    expect(await planificarRotulo(db, ids, ruta, tr)).toContain("no pudo escribir el rótulo");
    expect(leer()).not.toHaveProperty("rotulo_frase");
  });

  it("la frase y la cara de un clip no pasan al estilo que se guarda", () => {
    expect(specParaEstilo({ rotulo: { y: 300 }, rotulo_frase: "x", cara: [1, 2] })).toEqual({ rotulo: { y: 300 } });
  });
});
