// Ganchos de pipeline.ts: lo que pasa en la base cuando termina un motor.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";
import { gancho } from "@/lib/pipeline";
import { nuevoId } from "@/lib/ulid";
import { fijarEspacioLibre } from "@/lib/sistema";

let db: Database.Database;
let datos: string;
let ids: { marca_id: string; persona_id: string };

beforeEach(() => {
  ({ db, datos } = prepararApp());
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: c.marca.id, persona_id: c.persona.id };
});

const t = "2026-12-01T00:00:00Z";

function bruto(url: string | null): string {
  const id = nuevoId();
  fs.mkdirSync(path.join(datos, "brutos", id), { recursive: true });
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, url, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, ids.marca_id, ids.persona_id, url ? "url" : "archivo", url, t, t);
  return id;
}

function videoCompetencia(url: string): string {
  const cuenta = nuevoId();
  const v = nuevoId();
  db.prepare("INSERT INTO cuenta_competencia (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, ?, ?)").run(cuenta, ids.marca_id, ids.persona_id, `rival_${cuenta}`, t, t);
  db.prepare("INSERT INTO video_competencia (id, marca_id, persona_id, cuenta_competencia_id, url, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)").run(v, ids.marca_id, ids.persona_id, cuenta, url, t, t);
  return v;
}

async function terminarTranscribir(brutoId: string, texto: string) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-pipe-"));
  const origen = path.join(carpeta, "transcripcion.json");
  fs.writeFileSync(origen, JSON.stringify({ idioma: "es", texto, palabras: [] }));
  const r = { estado: "ok" as const, archivos: [{ ruta: "transcripcion.json", ruta_absoluta: origen, tipo: "json" }], datos: {}, avisos: [], tiempos_s: {}, carpeta };
  await gancho("transcribir")!(db, { marca_id: ids.marca_id } as never, { bruto_id: brutoId }, r as never, ids);
}

const texto = (id: string) => (db.prepare("SELECT transcripcion FROM video_competencia WHERE id = ?").get(id) as { transcripcion: string | null }).transcripcion;

describe("gancho transcribir", () => {
  it("copia el texto a los vídeos de la competencia con la misma url del bruto", async () => {
    const url = "https://instagram.com/reel/ABC";
    const v = videoCompetencia(url);
    const otro = videoCompetencia("https://instagram.com/reel/OTRO");
    await terminarTranscribir(bruto(url), "hola maestria");
    expect(texto(v)).toBe("hola maestria");
    expect(texto(otro)).toBeNull();
  });

  it("un bruto sin url no toca a la competencia", async () => {
    const v = videoCompetencia("https://instagram.com/reel/ABC");
    await terminarTranscribir(bruto(null), "hola");
    expect(texto(v)).toBeNull();
  });
});

describe("gancho descargar (FR-046, H18)", () => {
  const GB = 1024 ** 3;
  // Archivo disperso de más de 5 GB (no ocupa disco) que no es un vídeo: si pasa el aviso de 5 GB, falla después al leerlo.
  async function descargarEnorme(dominio: Record<string, string>) {
    fijarEspacioLibre(() => 100 * GB);
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-desc-"));
    const enorme = path.join(carpeta, "video.mp4");
    fs.writeFileSync(enorme, "");
    fs.truncateSync(enorme, 5 * GB + 1);
    const r = { estado: "ok" as const, archivos: [{ ruta: "video.mp4", ruta_absoluta: enorme, tipo: "video" }], datos: {}, avisos: [], tiempos_s: {}, carpeta };
    try {
      await gancho("descargar")!(db, { marca_id: ids.marca_id } as never, { url: "https://ejemplo.com/v", ...dominio }, r as never, ids);
      return "sin error";
    } catch (e) {
      return (e as { codigo?: string }).codigo;
    } finally {
      fs.rmSync(carpeta, { recursive: true, force: true });
      fijarEspacioLibre(null);
    }
  }

  it("sin aceptar_grande, más de 5 GB falla con archivo_grande", async () => {
    expect(await descargarEnorme({})).toBe("archivo_grande");
  });

  it("P3-3: al fallar por archivo_grande o sin_espacio se borra la carpeta de ESE trabajo (la descarga de 5 GB), y solo esa", async () => {
    for (const [libre, esperado] of [[100 * GB, "archivo_grande"], [1 * GB, "sin_espacio"]] as const) {
      fijarEspacioLibre(() => libre);
      const trabajo = nuevoId();
      const carpeta = path.join(datos, "trabajos", trabajo);
      const vecina = path.join(datos, "trabajos", nuevoId());
      fs.mkdirSync(path.join(carpeta, "salida"), { recursive: true });
      fs.mkdirSync(vecina, { recursive: true });
      fs.writeFileSync(path.join(vecina, "otro.mp4"), "de otro trabajo");
      const enorme = path.join(carpeta, "salida", "video.mp4");
      fs.writeFileSync(enorme, "");
      fs.truncateSync(enorme, 5 * GB + 1);
      const r = { estado: "ok" as const, archivos: [{ ruta: "salida/video.mp4", ruta_absoluta: enorme, tipo: "video" }], datos: {}, avisos: [], tiempos_s: {}, carpeta };
      const e = await gancho("descargar")!(db, { marca_id: ids.marca_id, trabajo_id: trabajo } as never, { url: "https://ejemplo.com/v" }, r as never, ids).catch((x) => x);
      fijarEspacioLibre(null);
      expect(e.codigo).toBe(esperado);
      expect(fs.existsSync(carpeta)).toBe(false);
      expect(fs.existsSync(path.join(vecina, "otro.mp4"))).toBe(true);
    }
  });

  it("con aceptar_grande «si» en el dominio, el aviso de 5 GB no lo para", async () => {
    expect(await descargarEnorme({ aceptar_grande: "si" })).toBe("video_ilegible");
  });
});

// F7-6: volver a pulsar «En clips» no puede esconder los clips que ya tienen trabajo hecho.
describe("gancho recortar · F7-6", () => {
  const clipEn = (b: string, inicio: number): string => {
    const id = nuevoId();
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(id, ids.marca_id, ids.persona_id, b, inicio, inicio + 20, t, t);
    return id;
  };
  /** Como si el motor de recorte acabara de dejar `n` clips nuevos. */
  async function recortarOtraVez(b: string, n: number) {
    const carpeta = path.join(datos, "trabajos", nuevoId());
    fs.mkdirSync(carpeta, { recursive: true });
    const clips = Array.from({ length: n }, (_, i) => {
      fs.writeFileSync(path.join(carpeta, `clip_${i}.mp4`), "clip");
      return { inicio: 100 + i * 30, fin: 120 + i * 30, puntuacion: 0.5, archivo: `clip_${i}.mp4` };
    });
    const r = { estado: "ok" as const, archivos: [], datos: { clips }, avisos: [], tiempos_s: {}, carpeta };
    await gancho("recortar")!(db, { marca_id: ids.marca_id } as never, { bruto_id: b }, r as never, ids);
  }
  const vivos = (b: string) => (db.prepare("SELECT id FROM clip WHERE bruto_id = ? AND eliminado_en IS NULL").all(b) as { id: string }[]).map((c) => c.id);
  const edicion = (origen: string, estado: string, salida: string | null) =>
    db.prepare("INSERT INTO edicion (id, marca_id, persona_id, clip_origen_id, numero, carpeta, origen, clip_id, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 1, 'ediciones/x', 'estilo', ?, ?, ?, ?)").run(
      nuevoId(), ids.marca_id, ids.persona_id, origen, salida, estado, t, t,
    );

  it("se quedan el clip original con una edición hecha y el que tiene versiones sin publicar; el que no tiene nada se sustituye", async () => {
    const b = bruto(null);
    const [editado, conVersiones, sinNada] = [clipEn(b, 0), clipEn(b, 30), clipEn(b, 60)];
    edicion(editado, "hecha", null);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'base', ?, ?)").run(nuevoId(), ids.marca_id, ids.persona_id, conVersiones, t, t);

    await recortarOtraVez(b, 1);

    const quedan = vivos(b);
    expect(quedan).toHaveLength(3); // los dos con trabajo + el nuevo
    expect(quedan).toEqual(expect.arrayContaining([editado, conVersiones]));
    expect(quedan).not.toContain(sinNada);
  });

  it("también se queda el clip con una edición en cola o en curso; con solo ediciones fallidas o borradas, no", async () => {
    const b = bruto(null);
    const [enCola, enCurso, fallida, borrada] = [clipEn(b, 0), clipEn(b, 30), clipEn(b, 60), clipEn(b, 90)];
    edicion(enCola, "en_cola", null);
    edicion(enCurso, "en_curso", null);
    edicion(fallida, "fallida", null);
    edicion(borrada, "hecha", null);
    db.prepare("UPDATE edicion SET eliminado_en = ? WHERE clip_origen_id = ?").run(t, borrada);

    await recortarOtraVez(b, 1);

    const quedan = vivos(b);
    expect(quedan).toEqual(expect.arrayContaining([enCola, enCurso]));
    expect(quedan).not.toContain(fallida);
    expect(quedan).not.toContain(borrada);
    expect(quedan).toHaveLength(3);
  });

  it("las versiones borradas no salvan al clip", async () => {
    const b = bruto(null);
    const c = clipEn(b, 0);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, 'base', ?, ?, ?)").run(nuevoId(), ids.marca_id, ids.persona_id, c, t, t, t);
    await recortarOtraVez(b, 1);
    expect(vivos(b)).not.toContain(c);
  });

  it("los clips de otro vídeo no se tocan", async () => {
    const [b, otro] = [bruto(null), bruto(null)];
    const ajeno = clipEn(otro, 0);
    clipEn(b, 0);
    await recortarOtraVez(b, 1);
    expect(vivos(otro)).toEqual([ajeno]);
  });
});
