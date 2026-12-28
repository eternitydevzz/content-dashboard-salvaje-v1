// POST /api/maestro (28-dic, Cristian): Maestro, el tutor de la app, contesta dudas de uso con Claude.
// Siempre con el ejecutor falso (fijarEjecutorIA): nunca `claude -p` de verdad.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as maestro from "@/app/api/maestro/route";
import { fijarEjecutorIA } from "@/lib/ia";
import { MAX_PREGUNTA, TOPE_MAESTRO } from "@/lib/maestro";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";

let cookie: string;

function claudeFalso(opciones: { conectado?: boolean; respuesta?: string } = {}) {
  const prompts: string[] = [];
  const ejecutor: Ejecutor = async (_programa, args) => {
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: opciones.conectado === false ? 1 : 0, salida: JSON.stringify({ loggedIn: opciones.conectado !== false }) };
    prompts.push(args[args.indexOf("-p") + 1]);
    return { codigo: 0, salida: opciones.respuesta ?? JSON.stringify({ respuesta: "Ve a Vídeos y pulsa «Subir vídeo»." }) };
  };
  fijarEjecutorIA(ejecutor);
  return prompts;
}

beforeEach(async () => {
  prepararApp();
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});
afterEach(() => fijarEjecutorIA(null));

const preguntar = (cuerpo: unknown, conCookie = true) => maestro.POST(peticion("POST", "/api/maestro", conCookie ? { cookie, cuerpo } : { cuerpo }));

describe("POST /api/maestro", () => {
  it("contesta con lo que dice Claude; el prompt lleva la pregunta, la conversación y la guía de la app", async () => {
    const prompts = claudeFalso();
    const r = await preguntar({ pregunta: "  ¿Cómo subo un vídeo?  ", historial: [{ rol: "persona", texto: "Hola" }, { rol: "maestro", texto: "Hola, ¿en qué te ayudo?" }] });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ respuesta: "Ve a Vídeos y pulsa «Subir vídeo».", usados: 1, tope: TOPE_MAESTRO });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("¿Cómo subo un vídeo?");
    expect(prompts[0]).toContain("Hola, ¿en qué te ayudo?");
    expect(prompts[0]).toContain("Calendario");
    expect(prompts[0]).toContain('{"respuesta"');
  });

  it("del historial solo viajan los últimos mensajes, y los que no son texto se descartan", async () => {
    const prompts = claudeFalso();
    const historial = [...Array.from({ length: 10 }, (_, i) => ({ rol: "persona", texto: `mensaje ${i}` })), { rol: "otro", texto: "colado" }, { rol: "maestro", texto: 7 }];
    expect((await preguntar({ pregunta: "¿Y ahora?", historial })).status).toBe(200);
    expect(prompts[0]).not.toContain("mensaje 3");
    expect(prompts[0]).toContain("mensaje 9");
    expect(prompts[0]).not.toContain("colado");
  });

  it("sin pregunta o con una demasiado larga → 400, sin llamar a Claude", async () => {
    const prompts = claudeFalso();
    for (const pregunta of ["", "   ", 7, "a".repeat(MAX_PREGUNTA + 1)]) {
      const r = await preguntar({ pregunta });
      expect(r.status).toBe(400);
      expect((await r.json()).error.codigo).toBe("pregunta_invalida");
    }
    expect(prompts).toHaveLength(0);
  });

  it("tope del día: 10 preguntas contestadas; la siguiente → 429 sin llamar a Claude, y GET dice cuántas van", async () => {
    const prompts = claudeFalso();
    const usos = async () => (await (await maestro.GET(peticion("GET", "/api/maestro", { cookie }))).json()) as { usados: number; tope: number };
    expect(await usos()).toEqual({ usados: 0, tope: TOPE_MAESTRO });
    for (let i = 0; i < TOPE_MAESTRO; i++) expect((await preguntar({ pregunta: `¿Duda ${i}?` })).status).toBe(200);
    expect(await usos()).toEqual({ usados: TOPE_MAESTRO, tope: TOPE_MAESTRO });
    const r = await preguntar({ pregunta: "¿Una más?" });
    expect(r.status).toBe(429);
    expect((await r.json()).error.codigo).toBe("tope_maestro");
    expect(prompts).toHaveLength(TOPE_MAESTRO);
  });

  it("una pregunta que falla no gasta uso", async () => {
    claudeFalso({ respuesta: JSON.stringify({ respuesta: "" }) });
    expect((await preguntar({ pregunta: "¿Hola?" })).status).toBe(502);
    expect(await (await maestro.GET(peticion("GET", "/api/maestro", { cookie }))).json()).toMatchObject({ usados: 0 });
  });

  it("sin sesión → 401", async () => {
    claudeFalso();
    expect((await preguntar({ pregunta: "¿Hola?" }, false)).status).toBe(401);
  });

  it("con Claude sin conectar → 409 claude_no_conectado", async () => {
    claudeFalso({ conectado: false });
    const r = await preguntar({ pregunta: "¿Hola?" });
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("claude_no_conectado");
  });

  it("si Claude no devuelve una respuesta de texto → 502", async () => {
    claudeFalso({ respuesta: JSON.stringify({ respuesta: "" }) });
    expect((await preguntar({ pregunta: "¿Hola?" })).status).toBe(502);
  });
});
