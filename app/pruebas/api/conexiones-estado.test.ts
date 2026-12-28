// E3 · GET /api/conexiones/estado: lo que necesita la tarjeta «Conexiones de tu equipo» de Ajustes, en una llamada.
// Solo lectura: las conexiones guardadas (sin claves), los programas del equipo (--version). Nunca lanza `claude -p`, Codex ni nada que gaste, y nunca escribe en Zernio.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import { fijarEjecutorRequisitos } from "@/lib/requisitos";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";
import * as sesion from "@/app/api/sesion/route";
import * as conexion from "@/app/api/conexiones/[servicio]/route";
import * as estado from "@/app/api/conexiones/estado/route";

const SECRETO = "zr_prueba_ABCDEFGH12345678wxyz";
let llamadas: string[] = [];

/** Todo instalado salvo lo que se pida; anota qué se ejecuta. */
function ejecutor(faltan: string[] = []): Ejecutor {
  return async (programa, args) => {
    const nombre = path.basename(programa);
    llamadas.push([nombre, ...args].join(" "));
    if (faltan.includes(nombre)) return { codigo: null, salida: "", fallo: "no_instalado" };
    if (nombre === "ffmpeg" || nombre === "ffprobe") return { codigo: 0, salida: `${nombre} version 7.1.1` };
    if (nombre.startsWith("python")) return args[0] === "--version" ? { codigo: 0, salida: "Python 3.12.4" } : { codigo: 0, salida: "faltan:" };
    if (nombre === "claude") return { codigo: 0, salida: "2.1.0 (Claude Code)" };
    return { codigo: 0, salida: "1.0" };
  };
}

const pedir = (cookie?: string) => estado.GET(peticion("GET", "/api/conexiones/estado", { cookie }));

beforeEach(() => {
  llamadas = [];
});
afterEach(() => {
  fijarEjecutorRequisitos(null);
});

describe("GET /api/conexiones/estado · modo local", () => {
  let cookie: string;
  beforeEach(async () => {
    prepararApp();
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
    cookie = cookieDe(r);
  });

  it("sin sesión → 401", async () => {
    expect((await pedir()).status).toBe(401);
  });

  it("todo instalado: conexiones, los 4 programas de la tarjeta", async () => {
    fijarEjecutorRequisitos(ejecutor());
    const r = await pedir(cookie);
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.conexiones.map((c: { servicio: string }) => c.servicio)).toContain("zernio");
    expect(d.requisitos.map((x: { id: string }) => x.id)).toEqual(["ffmpeg", "ffprobe", "python", "claude"]);
    expect(d.filas.map((f: { id: string; semaforo: string }) => [f.id, f.semaforo])).toEqual([
      ["claude", "aviso"],
      ["codex", "aviso"],
      ["zernio", "aviso"],
      ["sistema", "ok"],
    ]);
  });

  it("nunca lanza nada con coste: solo --version y el script de paquetes de Python", async () => {
    fijarEjecutorRequisitos(ejecutor());
    await pedir(cookie);
    expect(llamadas.some((l) => l.startsWith("claude -p") || l.startsWith("codex"))).toBe(false);
    expect(llamadas.filter((l) => l.startsWith("claude"))).toEqual(["claude --version"]);
  });

  it("con la clave de Zernio guardada dice «clave guardada» y nunca la devuelve", async () => {
    fijarEjecutorRequisitos(ejecutor());
    await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }));
    const texto = await (await pedir(cookie)).text();
    expect(texto).not.toContain(SECRETO);
    expect(texto).not.toContain("secreto_cifrado");
    expect(JSON.parse(texto).filas.find((f: { id: string }) => f.id === "zernio")).toMatchObject({ semaforo: "ok", motivo: "clave_guardada" });
  });

  it("si falta ffmpeg o Python, la fila «sistema» va en rojo y dice cuáles", async () => {
    fijarEjecutorRequisitos(ejecutor(["ffmpeg", "python3"]));
    const d = await (await pedir(cookie)).json();
    expect(d.filas.find((f: { id: string }) => f.id === "sistema")).toMatchObject({ semaforo: "mal", faltan: ["ffmpeg", "python"] });
  });
});
