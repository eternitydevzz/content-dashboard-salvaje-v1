// F5-3: copia y restauración con una base de verdad en disco. F5-5: papelera. F1-9: clave nueva. F5-6: tope.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, CARPETA_MIGRACIONES } from "../ayuda";
import { abrirBase, fijarBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { aplicarRestauracion, crearCopia, listarCopias, pedirRestauracion } from "@/lib/copias";
import { borrarBruto, listarBrutos, listarPapelera, purgarPapelera, recuperarBruto } from "@/lib/brutos";
import * as sesion from "@/app/api/sesion/route";
import * as claveRec from "@/app/api/sesion/clave-recuperacion/route";
import { recuperarCuenta } from "@/lib/sesion";
import { fijarEjecutorIA, pedirJsonAClaude } from "@/lib/ia";
import { llamadasClaudeHoy } from "@/lib/ganchos-aprenden";
import { usuarioInstagram } from "@/componentes/OnboardingApp";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const video = () => path.join(datos, "brutos", "b1", "original.mp4");

beforeEach(async () => {
  ({ datos } = prepararApp());
  db = abrirBase(path.join(datos, "maestria.db"));
  aplicarMigraciones(db, CARPETA_MIGRACIONES);
  fijarBase(db);
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  fs.mkdirSync(path.dirname(video()), { recursive: true });
  fs.writeFileSync(video(), "video");
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, creado_en, actualizado_en) VALUES ('b1', ?, ?, 'archivo', 'brutos/b1/original.mp4', '2026-01-01', '2026-01-01')").run(ids.marca_id, ids.persona_id);
});
afterEach(() => {
  if (db.open) db.close();
  fijarEjecutorIA(null);
  process.env.MCLIPS_SIMULAR = "1";
});

describe("copia y restauración", () => {
  it("vuelve a la copia, con sus vídeos, y guarda aparte lo que había", async () => {
    const nombre = await crearCopia(db);
    db.prepare("UPDATE bruto SET nombre = 'despues'").run();
    fs.writeFileSync(video(), "cambiado");
    pedirRestauracion(nombre);
    expect(listarCopias().pendiente).toBe(nombre);
    db.close();
    expect(await aplicarRestauracion()).toBe(nombre);
    db = abrirBase(path.join(datos, "maestria.db"));
    expect(db.prepare("SELECT nombre FROM bruto").get()).toEqual({ nombre: null });
    expect(fs.readFileSync(video(), "utf8")).toBe("video");
    const { copias, pendiente } = listarCopias();
    expect(pendiente).toBeNull();
    const antes = copias.find((c) => c.startsWith("antes-de-restaurar-"))!;
    expect(fs.readFileSync(path.join(datos, "copias", antes, "brutos", "b1", "original.mp4"), "utf8")).toBe("cambiado");
    expect(await aplicarRestauracion()).toBeNull(); // no se repite
  });

  it("una copia rota no toca los datos, y un nombre raro no sale de copias/", async () => {
    const nombre = await crearCopia(db);
    pedirRestauracion(nombre);
    fs.writeFileSync(path.join(datos, "copias", nombre, "maestria.db"), "basura");
    expect(await aplicarRestauracion()).toBeNull();
    expect(listarCopias().fallo).toBe(nombre);
    expect(fs.readFileSync(video(), "utf8")).toBe("video");
    expect(() => pedirRestauracion("../..")).toThrow("No encuentro esa copia");
  });
});

describe("papelera de vídeos", () => {
  it("borrar aparta el archivo, recuperar lo devuelve y a los 30 días se quita", () => {
    borrarBruto(db, ids.marca_id, "b1");
    expect(fs.existsSync(video())).toBe(false);
    expect(listarBrutos(db, ids.marca_id)).toHaveLength(0);
    expect(recuperarBruto(db, "otra-marca", "b1")).toBeNull();
    expect(recuperarBruto(db, ids.marca_id, "b1")?.id).toBe("b1");
    expect(fs.readFileSync(video(), "utf8")).toBe("video");
    borrarBruto(db, ids.marca_id, "b1");
    purgarPapelera(db, Date.now() + 29 * 86_400_000);
    expect(listarPapelera(db, ids.marca_id)).toHaveLength(1);
    purgarPapelera(db, Date.now() + 31 * 86_400_000);
    expect(listarPapelera(db, ids.marca_id)).toHaveLength(0);
  });
});

describe("F7-23 · borrar un vídeo cuando el disco no deja", () => {
  it("si el archivo no se puede mover a la papelera, se dice y el vídeo NO se marca como borrado", () => {
    const carpeta = path.dirname(video());
    fs.chmodSync(carpeta, 0o555); // el disco no deja mover el archivo
    let fallo: { codigo?: string; message?: string } = {};
    try {
      borrarBruto(db, ids.marca_id, "b1");
    } catch (e) {
      fallo = e as typeof fallo;
    } finally {
      fs.chmodSync(carpeta, 0o755);
    }
    expect(fallo.codigo).toBe("no_se_pudo_borrar");
    expect(fallo.message).toMatch(/no se pudo mover a la papelera/i);
    expect(listarBrutos(db, ids.marca_id)).toHaveLength(1); // sigue en la lista
    expect(fs.readFileSync(video(), "utf8")).toBe("video"); // y su archivo, entero
    expect(listarPapelera(db, ids.marca_id)).toHaveLength(0);
    // sin el problema, se borra con normalidad
    borrarBruto(db, ids.marca_id, "b1");
    expect(listarBrutos(db, ids.marca_id)).toHaveLength(0);
    expect(listarPapelera(db, ids.marca_id)).toHaveLength(1);
  });

  it("un vídeo cuyo archivo ya no existe se sigue pudiendo borrar de la lista", () => {
    fs.rmSync(video());
    borrarBruto(db, ids.marca_id, "b1");
    expect(listarBrutos(db, ids.marca_id)).toHaveLength(0);
  });
});

describe("otros arreglos de la fase 6", () => {
  it("la clave de recuperación nueva pide la contraseña y sirve para entrar", async () => {
    const pedir = (contrasena: string) => claveRec.POST(peticion("POST", "/api/sesion/clave-recuperacion", { cookie, cuerpo: { contrasena } }));
    expect((await pedir("otra-cosa")).status).toBe(403);
    const { clave_recuperacion } = await (await pedir("contrasena-larga")).json();
    expect(recuperarCuenta(db, "ana@ejemplo.com", clave_recuperacion, "contrasena-nueva")).not.toBeNull();
  });

  it("las llamadas de la edición suman en el tope de Claude; sin sesión, no", async () => {
    process.env.MCLIPS_SIMULAR = "0";
    let sesionIniciada = true;
    fijarEjecutorIA(async (_p, args) => {
      if (args.includes("--version")) return { codigo: 0, salida: "2.1.353 (Claude Code)" };
      if (args.includes("-p")) return { codigo: 0, salida: '{"frase": "hola"}' };
      return sesionIniciada ? { codigo: 0, salida: '{"loggedIn": true}' } : { codigo: 1, salida: '{"loggedIn": false}' };
    });
    await pedirJsonAClaude(db, ids, "estilos.rotulo", "x");
    expect(llamadasClaudeHoy(db, ids.marca_id)).toBe(1);
    await pedirJsonAClaude(db, ids, "edicion.chat", "x");
    expect(llamadasClaudeHoy(db, ids.marca_id)).toBe(2);
    sesionIniciada = false;
    await expect(pedirJsonAClaude(db, ids, "estilos.broll", "x")).rejects.toThrow();
    expect(llamadasClaudeHoy(db, ids.marca_id)).toBe(2);
  });

  it("el usuario de Instagram se acepta pegando el enlace del perfil", () => {
    expect(usuarioInstagram("https://www.instagram.com/Mi.Cuenta/")).toBe("mi.cuenta");
    expect(usuarioInstagram("@Mi.Cuenta ")).toBe("mi.cuenta");
    expect(usuarioInstagram("no vale")).toBeNull();
  });
});
