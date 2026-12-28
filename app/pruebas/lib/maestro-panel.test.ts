// @vitest-environment jsdom
// 28-dic (Cristian): el chat de Maestro. Con fetch falso: nunca se llama a la API de verdad.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { Maestro, BotonMaestro } from "@/componentes/Maestro";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let caja: HTMLDivElement;
let raiz: Root;
let llamadas: { url: string; cuerpo: { pregunta: string; historial: unknown[] } }[];
function preparar(respuesta: () => Response) {
  llamadas = [];
  vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    llamadas.push({ url: String(url), cuerpo: JSON.parse(String(init!.body)) });
    return respuesta();
  }));
}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(BotonMaestro), createElement(Maestro))));
});
afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
const abrir = () => act(() => caja.querySelector<HTMLButtonElement>(".boton-maestro")!.click());
async function escribirYEnviar(texto: string) {
  const campo = panel()!.querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, texto);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    panel()!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
  });
}

describe("el chat de Maestro", () => {
  // Visto en el navegador el 28-dic: en Chrome scrollIntoView devuelve una promesa; si el efecto la devolvía, React rompía la página.
  it("no rompe aunque scrollIntoView devuelva una promesa, como en Chrome", async () => {
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as never;
    const errores = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      preparar(() => json({ respuesta: "Ve a Vídeos." }));
      abrir();
      await escribirYEnviar("¿Cómo subo un vídeo?");
      expect(panel()!.textContent).toContain("Ve a Vídeos.");
      expect(errores).not.toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = original;
      errores.mockRestore();
    }
  });

  it("el botón de la barra lo abre: saluda, propone preguntas y el foco va al campo", () => {
    expect(panel()).toBeNull();
    abrir();
    expect(panel()!.textContent).toContain("Hola, soy Maestro. ¿En qué te ayudo hoy?");
    expect(panel()!.textContent).toContain("¿Cómo subo un vídeo?");
    expect(document.activeElement).toBe(panel()!.querySelector("input"));
  });

  it("pregunta a /api/maestro y enseña la respuesta; la siguiente pregunta lleva la conversación", async () => {
    preparar(() => json({ respuesta: "Ve a Vídeos." }));
    abrir();
    await escribirYEnviar("¿Cómo subo un vídeo?");
    expect(llamadas[0].url).toBe("/api/maestro");
    expect(llamadas[0].cuerpo).toMatchObject({ pregunta: "¿Cómo subo un vídeo?", historial: [] });
    expect([...panel()!.querySelectorAll(".charla > p")].map((p) => p.textContent).slice(1)).toEqual(["¿Cómo subo un vídeo?", "Ve a Vídeos."]);
    await escribirYEnviar("¿Y luego?");
    expect(llamadas[1].cuerpo.historial).toEqual([{ rol: "persona", texto: "¿Cómo subo un vídeo?" }, { rol: "maestro", texto: "Ve a Vídeos." }]);
  });

  it("si la API falla, enseña su mensaje y la pregunta no se pierde", async () => {
    preparar(() => json({ error: { codigo: "claude_no_conectado", mensaje: "Conecta Claude en Ajustes." } }, 409));
    abrir();
    await escribirYEnviar("¿Hola?");
    expect(panel()!.querySelector('[role="alert"]')!.textContent).toBe("Conecta Claude en Ajustes.");
    expect(panel()!.querySelector(".de-persona")!.textContent).toBe("¿Hola?");
  });

  it("al cerrar y volver a abrir, la conversación sigue ahí", async () => {
    preparar(() => json({ respuesta: "Ve a Vídeos." }));
    abrir();
    await escribirYEnviar("¿Cómo subo un vídeo?");
    act(() => panel()!.querySelector<HTMLButtonElement>(".cerrar")!.click());
    expect(panel()).toBeNull();
    abrir();
    expect(panel()!.textContent).toContain("Ve a Vídeos.");
  });
});
