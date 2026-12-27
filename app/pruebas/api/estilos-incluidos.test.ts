// Los estilos del equipo van en <raíz>/estilos-incluidos/ (en git desde el 23-dic). La app los carga una vez por marca al abrir Estilos, validados; uno que el cliente borra no vuelve.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as estilos from "@/app/api/estilos/route";
import * as carpetas from "@/app/api/estilos/carpetas/route";
import type Database from "better-sqlite3";
import { carpetaDatos } from "@/lib/base";

let db: Database.Database;
let cookie: string;
let raiz: string;

function paquete(nombreCarpeta: string, meta: Record<string, unknown>, archivos: Record<string, string> = {}): void {
  const dir = path.join(raiz, "estilos-incluidos", nombreCarpeta);
  fs.mkdirSync(path.join(dir, "referencia"), { recursive: true });
  fs.writeFileSync(path.join(dir, "estilo.json"), JSON.stringify(meta));
  fs.writeFileSync(path.join(dir, "spec.json"), JSON.stringify({ version: 1 }));
  fs.writeFileSync(path.join(dir, "referencia", "notas.txt"), "hola");
  for (const [rel, texto] of Object.entries(archivos)) fs.writeFileSync(path.join(dir, rel), texto);
}

const contar = () => (db.prepare("SELECT COUNT(*) n FROM estilo WHERE eliminado_en IS NULL").get() as { n: number }).n;

const raizAntes = process.env.MCLIPS_RAIZ;
afterEach(() => {
  // process.env se comparte con los archivos que corren después en el mismo hilo.
  if (raizAntes === undefined) delete process.env.MCLIPS_RAIZ;
  else process.env.MCLIPS_RAIZ = raizAntes;
});

beforeEach(async () => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-raiz-"));
  process.env.MCLIPS_RAIZ = raiz;
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

describe("estilos incluidos en la entrega", () => {
  it("sin la carpeta estilos-incluidos no se crea nada", async () => {
    expect((await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos).toEqual([]);
  });

  it("GET /api/estilos los carga validados, con nombre, carpeta del menú, canción y todos sus archivos", async () => {
    paquete("01", { nombre: "Estilo 01", carpeta_menu: "Motion", cancion_original: "Canción — Autor" });
    paquete("02", { nombre: "Estilo 02" });
    const cuerpo = await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json();
    expect(cuerpo.estilos.map((e: { nombre: string }) => e.nombre).sort()).toEqual(["Estilo 01", "Estilo 02"]);
    const fila = db.prepare("SELECT * FROM estilo WHERE nombre = 'Estilo 01'").get() as Record<string, string>;
    expect(fila).toMatchObject({ estado: "validado", motor: "reelkit", origen: "local", carpeta_menu: "Motion", cancion_original: "Canción — Autor" });
    const dir = path.join(carpetaDatos(), fila.carpeta);
    expect(fs.readFileSync(path.join(dir, "referencia", "notas.txt"), "utf8")).toBe("hola");
    expect(fs.existsSync(path.join(dir, "estilo.json"))).toBe(false);
    expect((db.prepare("SELECT carpeta_menu FROM estilo WHERE nombre = 'Estilo 02'").get() as { carpeta_menu: string }).carpeta_menu).toBe("Viral");
  });

  it("solo una vez: otra llamada (también a /carpetas) no los duplica, y uno borrado no vuelve", async () => {
    paquete("01", { nombre: "Estilo 01" });
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    await carpetas.GET(peticion("GET", "/api/estilos/carpetas", { cookie }));
    expect(contar()).toBe(1);
    db.prepare("UPDATE estilo SET eliminado_en = '2026-12-22T00:00:00Z'").run();
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    expect(contar()).toBe(0);
  });

  it("F1-10: al que ya lo tenía con el nombre viejo se le cambia el nombre, sin duplicarlo; borrado, no vuelve", async () => {
    paquete("01", { nombre: "Estilo 01 · DhK" });
    paquete("02", { nombre: "Estilo 02 · DhL" });
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    db.prepare("UPDATE estilo SET eliminado_en = '2026-12-22T00:00:00Z' WHERE nombre = 'Estilo 02 · DhL'").run();
    paquete("01", { nombre: "01 · Marco negro", nombre_anterior: "Estilo 01 · DhK" });
    paquete("02", { nombre: "02 · Charla", nombre_anterior: "Estilo 02 · DhL" });
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    expect(db.prepare("SELECT nombre FROM estilo WHERE eliminado_en IS NULL").all()).toEqual([{ nombre: "01 · Marco negro" }]);
    expect((db.prepare("SELECT COUNT(*) n FROM estilo").get() as { n: number }).n).toBe(2);
  });

  it("no pisa un estilo propio con el mismo nombre (sin distinguir mayúsculas)", async () => {
    paquete("01", { nombre: "Estilo 01" });
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    db.prepare("UPDATE estilo SET nombre = 'ESTILO 01'").run();
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    expect(contar()).toBe(1);
  });

  it("/api/estilos/carpetas también los carga (es lo primero que abre la pantalla Estilos)", async () => {
    paquete("01", { nombre: "Estilo 01" });
    expect((await carpetas.GET(peticion("GET", "/api/estilos/carpetas", { cookie }))).status).toBe(200);
    expect(contar()).toBe(1);
  });

  it("se salta los que no valen: sin estilo.json, nombre vacío o spec roto, y deja cargar los demás", async () => {
    paquete("bueno", { nombre: "Bueno" });
    paquete("sin-nombre", { nombre: "  " });
    paquete("spec-roto", { nombre: "Roto" }, { "spec.json": "{ no es json" });
    fs.mkdirSync(path.join(raiz, "estilos-incluidos", "sin-meta"));
    fs.writeFileSync(path.join(raiz, "estilos-incluidos", "suelto.txt"), "x");
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    expect((db.prepare("SELECT nombre FROM estilo").all() as { nombre: string }[]).map((f) => f.nombre)).toEqual(["Bueno"]);
    expect(fs.readdirSync(path.join(carpetaDatos(), "estilos")).filter((n) => !n.startsWith("."))).toHaveLength(1);
  });
});

// Fase 5.1 (F2-21): dos grupos de estilos, «Hablando a cámara» y «Escena con frase». Los propios, en «Mis estilos».
describe("F2-21 · grupos de estilos", () => {
  it("los 23 estilos del repo tienen grupo: 5 «camara» y 18 «escena»", () => {
    const dir = path.join(__dirname, "..", "..", "..", "estilos-incluidos");
    const grupos = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "estilo.json"))).map((d) => JSON.parse(fs.readFileSync(path.join(dir, d, "estilo.json"), "utf8")).grupo);
    expect(grupos).toHaveLength(23);
    expect(grupos.filter((g) => g === "camara")).toHaveLength(5);
    expect(grupos.filter((g) => g === "escena")).toHaveLength(18);
  });

  it("la lista devuelve el grupo de cada estilo incluido; uno propio (o con un grupo que no existe) va sin grupo", async () => {
    paquete("01", { nombre: "A cámara", grupo: "camara" });
    paquete("02", { nombre: "De escena", grupo: "escena" });
    paquete("03", { nombre: "Raro", grupo: "otro" });
    await estilos.GET(peticion("GET", "/api/estilos", { cookie }));
    const ids = db.prepare("SELECT marca_id, persona_id FROM estilo LIMIT 1").get() as { marca_id: string; persona_id: string };
    db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en, carpeta_menu) VALUES ('PROPIO', ?, ?, 'El mío', 'estilos/PROPIO', 'reelkit', 'borrador', '2026-12-27', '2026-12-27', 'Viral')").run(ids.marca_id, ids.persona_id);
    const { estilos: lista } = await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json();
    const grupo = (nombre: string) => lista.find((e: { nombre: string }) => e.nombre === nombre).grupo;
    expect([grupo("A cámara"), grupo("De escena"), grupo("Raro"), grupo("El mío")]).toEqual(["camara", "escena", null, null]);
  });
});
