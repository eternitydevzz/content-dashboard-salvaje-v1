// @vitest-environment jsdom
// 28-dic (Cristian): Maestro como el de la Academy: la mascota flotante con sus accesos y su pantalla. Con fetch falso.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { MascotaMaestro, PantallaMaestro } from "@/componentes/Maestro";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let caja: HTMLDivElement;
let raiz: Root;
let posts: { pregunta: string; historial: unknown[] }[];
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
function preparar(respuesta: () => Response, usados = 0) {
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") return json({ usados, tope: 10 });
    posts.push(JSON.parse(String(init.body)));
    return respuesta();
  }));
}
beforeEach(() => {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});
afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});
const esperar = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

describe("la mascota de Maestro", () => {
  const pintar = (hrefs: string[]) => act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(MascotaMaestro, { hrefs }))));
  const boton = () => caja.querySelector<HTMLButtonElement>(".mascota-boton")!;

  it("cerrada es solo la esfera; al pulsarla abre sus accesos, con «Pregúntale a Maestro» el primero", () => {
    pintar(["/videos", "/publicar", "/calendario", "/metricas"]);
    expect(boton().querySelector(".pz-flow")).not.toBeNull();
    expect(boton().getAttribute("aria-expanded")).toBe("false");
    expect(caja.querySelector(".mascota-panel")).toBeNull();
    act(() => boton().click());
    expect(boton().getAttribute("aria-expanded")).toBe("true");
    expect([...caja.querySelectorAll(".mascota-panel a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Pregúntale a Maestro", "/maestro"],
      ["Subir un vídeo", "/videos"],
      ["Publicar", "/publicar"],
      ["Calendario", "/calendario"],
      ["Métricas", "/metricas"],
    ]);
  });

  it("solo ofrece las pantallas que el rol puede abrir, y Escape la cierra", () => {
    pintar(["/publicar"]);
    act(() => boton().click());
    expect([...caja.querySelectorAll(".mascota-panel a")].map((a) => a.getAttribute("href"))).toEqual(["/maestro", "/publicar"]);
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(caja.querySelector(".mascota-panel")).toBeNull();
  });
});

describe("la pantalla de Maestro", () => {
  const pintar = async () => { act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(PantallaMaestro)))); await esperar(); };
  async function enviar(texto: string) {
    const campo = caja.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, texto);
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => void caja.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    await esperar();
  }
  const charla = () => [...caja.querySelectorAll(".charla-maestro > p")].map((p) => p.textContent);

  it("saluda, propone tres preguntas y dice cuántos usos quedan hoy", async () => {
    preparar(() => json({}), 3);
    await pintar();
    expect(caja.querySelector("h1")!.textContent).toBe("¿En qué te ayudo hoy?");
    expect([...caja.querySelectorAll(".maestro-sug span")].map((s) => s.textContent)).toEqual(["¿Qué tengo que hacer hoy?", "¿Cómo subo un vídeo?", "¿Cómo programo una publicación?"]);
    expect(caja.querySelector(".maestro-usos")!.textContent).toContain("7 de 10 te quedan.");
  });

  it("pregunta, enseña la respuesta, baja el contador y la siguiente pregunta lleva la conversación", async () => {
    preparar(() => json({ respuesta: "Ve a Vídeos.", usados: 1, tope: 10 }));
    await pintar();
    await enviar("¿Cómo subo un vídeo?");
    expect(posts[0]).toMatchObject({ pregunta: "¿Cómo subo un vídeo?", historial: [] });
    expect(charla()).toEqual(["¿Cómo subo un vídeo?", "Ve a Vídeos."]);
    expect(caja.querySelector(".maestro-usos")!.textContent).toContain("9 de 10");
    await enviar("¿Y luego?");
    expect(posts[1].historial).toEqual([{ rol: "persona", texto: "¿Cómo subo un vídeo?" }, { rol: "maestro", texto: "Ve a Vídeos." }]);
  });

  it("si la API falla enseña su mensaje; sin usos, no deja preguntar", async () => {
    preparar(() => json({ error: { codigo: "claude_no_conectado", mensaje: "Conecta Claude en Ajustes." } }, 409));
    await pintar();
    await enviar("¿Hola?");
    expect(caja.querySelector('[role="alert"]')!.textContent).toBe("Conecta Claude en Ajustes.");
    act(() => raiz.unmount());
    raiz = createRoot(caja);
    preparar(() => json({}), 10);
    await pintar();
    expect(caja.querySelector("input")!.disabled).toBe(true);
    expect([...caja.querySelectorAll<HTMLButtonElement>(".maestro-sug button")].every((b) => b.disabled)).toBe(true);
  });

  // Visto en el navegador el 28-dic: en Chrome scrollIntoView devuelve una promesa; si el efecto la devolvía, React rompía la página.
  it("no rompe aunque scrollIntoView devuelva una promesa, como en Chrome", async () => {
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as never;
    try {
      preparar(() => json({ respuesta: "Ve a Vídeos.", usados: 1, tope: 10 }));
      await pintar();
      await enviar("¿Cómo subo un vídeo?");
      expect(charla()).toEqual(["¿Cómo subo un vídeo?", "Ve a Vídeos."]);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});
