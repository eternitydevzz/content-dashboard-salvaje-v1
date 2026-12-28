// @vitest-environment jsdom
// E3 · Ajustes → «Conexiones de tu equipo» (V.ajustes de docs/maqueta-v2.html): 4 filas con su chip y «Reconectar»,
// que abre el flujo que ya había (probar sesión, guardar clave, programas que faltan). Lo demás de la
// tarjeta de claves de la v1 sigue en «Otras conexiones».
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import fs from "node:fs";
import path from "node:path";
import type { ConexionPublica, Servicio } from "@/contratos/tipos";
import { filasConexiones, type DatosConexiones } from "@/lib/conexiones-estado";

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { AjConexiones } = await import("@/componentes/AjConexiones");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const SERVICIOS: Servicio[] = ["claude", "codex", "zernio", "scrapecreators", "elevenlabs", "heygen", "voicestudio", "pexels", "blender", "pixabay"];
const con = (servicio: Servicio, estado: ConexionPublica["estado"] = "sin_configurar", ultimos4: string | null = null): ConexionPublica => ({
  servicio,
  estado,
  configurada: estado !== "sin_configurar",
  ultimos4,
  comprobada_en: null,
});
const req = (id: string, ok = true) => ({ id, ok, detalle: ok ? `${id} 1.0` : `${id} no está instalado`, detalle_en: ok ? `${id} 1.0` : `${id} is not installed`, como_arreglar: ok ? null : `brew install ${id}` });

function estado(o: { conexiones?: Partial<Record<Servicio, ConexionPublica>>; faltan?: string[] } = {}) {
  const conexiones = SERVICIOS.map((s) => o.conexiones?.[s] ?? con(s));
  const requisitos = ["ffmpeg", "ffprobe", "python", "claude"].map((id) => req(id, !(o.faltan ?? []).includes(id)));
  const d: DatosConexiones = { conexiones, requisitos };
  return { ...d, filas: filasConexiones(d) };
}
const TODO_BIEN = estado({
  conexiones: { claude: con("claude", "probada"), codex: con("codex", "probada"), zernio: con("zernio", "probada", "wxyz") },
});

let raiz: Root | null = null;
let caja: HTMLDivElement;
let pedidas: { url: string; metodo: string }[] = [];

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

const esperar = async () => {
  for (let i = 0; i < 20; i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
};

async function pintar(datos: ReturnType<typeof estado>, opciones: { probar?: (s: string) => Response } = {}) {
  pedidas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      pedidas.push({ url, metodo: init?.method ?? "GET" });
      if (url === "/api/conexiones/estado") return json(datos);
      if (url === "/api/sesion") return json({ hay_cuenta: true, sesion_abierta: true });
      const m = /^\/api\/conexiones\/(\w+)\/probar$/.exec(url);
      if (m && opciones.probar) return opciones.probar(m[1]);
      return json({ error: { codigo: "no_encontrado", mensaje: "no" } }, 404);
    }),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(AjConexiones))));
  await esperar();
}

const fila = (id: string) => caja.querySelector<HTMLElement>(`[data-fila="${id}"]`)!;
const chip = (id: string) => fila(id).querySelector<HTMLElement>("[data-semaforo]")!;
const reconectar = async (id: string) => {
  const b = [...fila(id).querySelectorAll("button")].find((x) => x.textContent === "Reconectar")!;
  await act(async () => b.click());
  await esperar();
};

describe("Ajustes · Conexiones de tu equipo", () => {
  it("las 4 filas de la maqueta, con su chip y su «Reconectar», con todo bien", async () => {
    await pintar(TODO_BIEN);
    // D.7: lo imprescindible, separado de lo opcional.
    expect([...caja.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Para que la app funcione", "Cuando las necesites"]);
    const filas = [...caja.querySelectorAll<HTMLElement>("[data-fila]")];
    expect(filas.map((f) => f.querySelector("b")!.textContent)).toEqual(["Claude", "Zernio", "ffmpeg y Python", "Codex (ChatGPT)"]);
    expect(filas.map((f) => f.querySelector("[data-semaforo]")!.textContent)).toEqual([
      "Conectado con tu suscripción",
      "Clave guardada",
      "Instalados",
      "Conectado",
    ]);
    expect(filas.every((f) => f.querySelector("[data-semaforo]")!.className.includes("chip ok"))).toBe(true);
    expect(filas.map((f) => [...f.querySelectorAll("button")].filter((b) => b.textContent === "Reconectar").length)).toEqual([1, 1, 1, 1]);
    expect(fila("zernio").querySelector("button")!.getAttribute("aria-label")).toBe("Reconectar Zernio");
  });

  it("chips aviso y mal según el estado real", async () => {
    await pintar(estado({ conexiones: { claude: con("claude", "error"), zernio: con("zernio", "sin_configurar") }, faltan: ["ffmpeg", "python"] }));
    expect(chip("claude").className).toContain("chip mal");
    expect(chip("claude").textContent).toBe("Hay que volver a conectar");
    expect(chip("codex").className).toContain("chip aviso");
    expect(chip("codex").textContent).toBe("Sin comprobar");
    expect(chip("zernio").textContent).toBe("Sin clave");
    expect(chip("sistema").className).toContain("chip mal");
    expect(chip("sistema").textContent).toBe("Falta: ffmpeg, Python");
  });

  it("Reconectar Zernio: el formulario de la clave de la v1, sin enseñar la clave", async () => {
    await pintar(TODO_BIEN);
    expect(fila("zernio").querySelector("input")).toBeNull();
    await reconectar("zernio");
    const entrada = fila("zernio").querySelector<HTMLInputElement>("input")!;
    expect(entrada.type).toBe("password");
    expect(entrada.value).toBe("");
    expect(fila("zernio").textContent).toContain("Guardar");
    expect(fila("zernio").textContent).toContain("Probar");
    expect(fila("zernio").querySelector("button")!.getAttribute("aria-expanded")).toBe("true");
    await reconectar("zernio");
    expect(fila("zernio").querySelector("input")).toBeNull();
  });

  it("Reconectar Claude: «Probar» comprueba la sesión (POST …/probar, nunca otra cosa) y el chip cambia al momento", async () => {
    await pintar(estado(), { probar: (s) => json(con(s as Servicio, "probada")) });
    expect(chip("claude").textContent).toBe("Sin comprobar");
    await reconectar("claude");
    const probar = [...fila("claude").querySelectorAll("button")].find((b) => b.textContent === "Probar")!;
    await act(async () => probar.click());
    await esperar();
    expect(pedidas.filter((p) => p.metodo !== "GET").map((p) => `${p.metodo} ${p.url}`)).toEqual(["POST /api/conexiones/claude/probar"]);
    expect(chip("claude").textContent).toBe("Conectado con tu suscripción");
    expect(chip("claude").className).toContain("chip ok");
  });

  it("Reconectar Codex: la misma prueba de sesión de Codex", async () => {
    await pintar(estado());
    await reconectar("codex");
    expect([...fila("codex").querySelectorAll("button")].some((b) => b.textContent === "Probar")).toBe(true);
  });

  it("Reconectar ffmpeg y Python: qué falta, cómo instalarlo y «Volver a comprobar»", async () => {
    await pintar(estado({ faltan: ["ffprobe"] }));
    await reconectar("sistema");
    expect(fila("sistema").textContent).toContain("brew install ffprobe");
    const n = pedidas.filter((p) => p.url === "/api/conexiones/estado").length;
    const otraVez = [...fila("sistema").querySelectorAll("button")].find((b) => b.textContent === "Comprobar otra vez")!;
    await act(async () => otraVez.click());
    await esperar();
    expect(pedidas.filter((p) => p.url === "/api/conexiones/estado").length).toBe(n + 1);
  });

  it("no pierde nada de la v1: «Otras conexiones» con ScrapeCreators, Pexels, Blender y Pixabay (sin las de fuera de la v1)", async () => {
    await pintar(TODO_BIEN);
    const otras = caja.querySelector("details")!;
    expect(otras.querySelector("summary")!.textContent).toContain("Otras conexiones");
    const nombres = [...otras.querySelectorAll("li b")].map((b) => b.textContent);
    expect(nombres).toEqual(["ScrapeCreators", "Pexels", "Blender", "Pixabay"]);
  });

  it("si la ruta falla, aviso con reintentar", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { codigo: "x", mensaje: "x" } }, 500)));
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(AjConexiones))));
    await esperar();
    expect(caja.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("GAjustes monta la tarjeta nueva a la izquierda y ya no la de claves de la v1", () => {
    const g = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/GAjustes.tsx"), "utf8");
    expect(g).toMatch(/<AjConexiones \/>/);
    expect(g).not.toMatch(/function Conexiones\(/);
  });
});
