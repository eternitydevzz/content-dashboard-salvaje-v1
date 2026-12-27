// F7-37: al subir un vídeo en Editar, la cadena transcribir → recortar la lleva el servidor. Antes la encadenaba la
// pantalla: si salías mientras se preparaba, el paso siguiente no se lanzaba y nadie avisaba.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";
import { nuevoId } from "@/lib/ulid";
import { encolarPreparar, encolarRecorte, encolarSiguientePaso } from "@/lib/cadena-preparar";

let db: Database.Database;
let datos: string;
let ids: { marca_id: string; persona_id: string };
const t = "2026-12-27T00:00:00Z";

beforeEach(() => {
  ({ db, datos } = prepararApp());
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: c.marca.id, persona_id: c.persona.id };
});

/** Una cola de pega: apunta lo que se le pide encolar y no lanza ningún motor. */
function colaDePega(fallar: Error | null = null) {
  const encolados: { tipo: string; entrada: { entradas: Record<string, string>; opciones: Record<string, unknown>; dominio: Record<string, string> } }[] = [];
  return {
    encolados,
    encolar(d: { marca_id: string; persona_id: string; tipo: string; entrada: unknown }) {
      if (fallar) throw fallar;
      encolados.push({ tipo: d.tipo, entrada: d.entrada as (typeof encolados)[number]["entrada"] });
      return { id: `T${encolados.length}` } as never;
    },
  };
}

function bruto(conTranscripcion: boolean): string {
  const id = nuevoId();
  const carpeta = path.join(datos, "brutos", id);
  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(path.join(carpeta, "v.mp4"), "video");
  if (conTranscripcion) fs.writeFileSync(path.join(carpeta, "transcripcion.json"), "{}");
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, `brutos/${id}/v.mp4`, conTranscripcion ? `brutos/${id}/transcripcion.json` : null, t, t,
  );
  return id;
}

describe("F7-37 · la cadena «preparar» en el servidor", () => {
  it("encolarPreparar encola la transcripción marcada para seguir con el recorte", () => {
    const cola = colaDePega();
    const b = bruto(false);
    expect(encolarPreparar(db, cola, ids, b).id).toBe("T1");
    expect(cola.encolados).toHaveLength(1);
    expect(cola.encolados[0]).toMatchObject({ tipo: "transcribir", entrada: { dominio: { bruto_id: b, preparar: "si" } } });
    expect(cola.encolados[0].entrada.entradas.video).toBe(path.join(datos, "brutos", b, "v.mp4"));
  });

  it("al acabar la descarga con «preparar», se encola la transcripción y se dice cuál es el trabajo siguiente", async () => {
    const cola = colaDePega();
    const b = bruto(false);
    const resultado: Record<string, unknown> = { bruto_id: b };
    await encolarSiguientePaso(db, cola, ids, "descargar", { url: "https://x/v.mp4", preparar: "si" }, resultado);
    expect(cola.encolados.map((e) => e.tipo)).toEqual(["transcribir"]);
    expect(cola.encolados[0].entrada.dominio).toEqual({ bruto_id: b, preparar: "si" });
    expect(resultado.siguiente_trabajo_id).toBe("T1");
  });

  it("al acabar la transcripción con «preparar», se encola el recorte (la misma entrada que el botón «En clips»)", async () => {
    const cola = colaDePega();
    const b = bruto(true);
    const resultado: Record<string, unknown> = {};
    await encolarSiguientePaso(db, cola, ids, "transcribir", { bruto_id: b, preparar: "si" }, resultado);
    expect(cola.encolados.map((e) => e.tipo)).toEqual(["recortar"]);
    expect(cola.encolados[0].entrada).toEqual({
      entradas: { video: path.join(datos, "brutos", b, "v.mp4"), transcripcion: path.join(datos, "brutos", b, "transcripcion.json") },
      opciones: {},
      dominio: { bruto_id: b },
    });
    expect(resultado.siguiente_trabajo_id).toBe("T1");
    // la misma entrada que pide la ruta POST /api/brutos/:id/recortar: así la cola no repite el recorte con un doble clic
    const manual = colaDePega();
    await encolarRecorte(db, manual, ids, b);
    expect(manual.encolados[0].entrada).toEqual(cola.encolados[0].entrada);
  });

  it("el recorte es el último paso: al acabar no se encola nada más", async () => {
    const cola = colaDePega();
    const resultado: Record<string, unknown> = {};
    await encolarSiguientePaso(db, cola, ids, "recortar", { bruto_id: bruto(true) }, resultado);
    expect(cola.encolados).toEqual([]);
    expect(resultado.siguiente_trabajo_id).toBeUndefined();
  });

  it("sin «preparar», una transcripción suelta no lanza el recorte", async () => {
    const cola = colaDePega();
    const resultado: Record<string, unknown> = {};
    await encolarSiguientePaso(db, cola, ids, "transcribir", { bruto_id: bruto(true) }, resultado);
    expect(cola.encolados).toEqual([]);
  });

  it("sin «preparar», la descarga sigue transcribiéndose sola como antes; con transcribir «no» (encargos del central), no", async () => {
    const cola = colaDePega();
    const b = bruto(false);
    await encolarSiguientePaso(db, cola, ids, "descargar", { url: "https://x/v.mp4" }, { bruto_id: b });
    expect(cola.encolados.map((e) => [e.tipo, e.entrada.dominio])).toEqual([["transcribir", { bruto_id: b }]]);
    const otra = colaDePega();
    await encolarSiguientePaso(db, otra, ids, "descargar", { url: "https://x/v.mp4", transcribir: "no" }, { bruto_id: b });
    expect(otra.encolados).toEqual([]);
  });

  it("si el paso siguiente no se puede encolar (sin espacio), el trabajo hecho no falla y se dice por qué no siguió", async () => {
    const sinEspacio = Object.assign(new Error("No queda espacio en el disco para preparar el vídeo."), { codigo: "sin_espacio" });
    const cola = colaDePega(sinEspacio);
    const resultado: Record<string, unknown> = {};
    await encolarSiguientePaso(db, cola, ids, "transcribir", { bruto_id: bruto(true), preparar: "si" }, resultado);
    expect(resultado.siguiente_trabajo_id).toBeUndefined();
    expect(resultado.siguiente_fallo).toEqual({ codigo: "sin_espacio", mensaje: "No queda espacio en el disco para preparar el vídeo." });
  });
});
