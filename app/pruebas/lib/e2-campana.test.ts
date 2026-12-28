// @vitest-environment jsdom
// E2 · la campana de avisos de la cabecera (docs/maqueta-v2.html): botón con el número, panel desplegable con un enlace
// al aviso; Esc y clic fuera cierran. No pregunta nada: los errores los lee la cabecera.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => {
  const params = new URLSearchParams("");
  const router = { push: () => undefined, replace: () => undefined, prefetch: () => undefined };
  return { useSearchParams: () => params, usePathname: () => "/", useRouter: () => router };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Campana } = await import("@/componentes/Campana");
const { CabeceraVista } = await import("@/componentes/Cabecera");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let caja: HTMLDivElement;
let pedidas: string[];

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function simularFetch(respuesta: (url: string) => Response) {
  pedidas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      pedidas.push(String(url));
      return respuesta(String(url));
    }),
  );
}
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });

async function pintar(props: { ruta: string; errores?: number }) {
  const el = createElement(ProveedorIdioma, null, createElement("header", null, createElement(Campana, props)), createElement("p", { id: "fuera" }, "fuera"));
  if (!raiz) {
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
  }
  await act(async () => raiz!.render(el));
}
const boton = () => caja.querySelector<HTMLButtonElement>("button[aria-controls='campana-panel']");
const panel = () => caja.querySelector<HTMLElement>("#campana-panel");

describe("Campana (E2)", () => {
  it("sin errores leídos (sin sesión): no se pinta ni pregunta nada", async () => {
    simularFetch(() => json({}));
    await pintar({ ruta: "/" });
    expect(boton()).toBeNull();
    expect(pedidas).toEqual([]);
  });

  it("D.7: con los errores que leyó la cabecera: los enseña con su enlace, sin preguntar nada", async () => {
    simularFetch(() => json({}));
    await pintar({ ruta: "/", errores: 2 });
    expect(boton()!.getAttribute("aria-label")).toBe("Avisos: 2");
    await act(async () => boton()!.click());
    expect([...panel()!.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/logs?pestana=errores"]);
    await pintar({ ruta: "/videos", errores: 0 });
    expect(boton()!.textContent).toBe("");
    await act(async () => boton()!.click());
    expect(panel()!.textContent).toContain("no hay avisos");
    expect(pedidas).toEqual([]);
  });

  it("Esc cierra y devuelve el foco al botón; un clic fuera también cierra", async () => {
    simularFetch(() => json({}));
    await pintar({ ruta: "/", errores: 1 });
    await act(async () => boton()!.click());
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(boton());
    await act(async () => boton()!.click());
    expect(panel()).not.toBeNull();
    await act(async () => caja.querySelector("#fuera")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
    expect(panel()).toBeNull();
  });

  it("al cambiar de ruta cierra el panel", async () => {
    simularFetch(() => json({}));
    await pintar({ ruta: "/", errores: 1 });
    await act(async () => boton()!.click());
    expect(panel()).not.toBeNull();
    await pintar({ ruta: "/metricas", errores: 1 });
    expect(panel()).toBeNull();
  });

  it("va en la cabecera justo después del botón de tema", async () => {
    simularFetch(() => json({}));
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    const estado = { sesion: true, nombre: "John", email: "pacheco@prueba.local", errores: 0 };
    await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta: "/", estado }, null))));
    const botones = [...caja.querySelectorAll(".cabecera > button, .cabecera > * > button")];
    const i = botones.findIndex((b) => b.getAttribute("aria-controls") === "campana-panel");
    expect(i).toBeGreaterThan(0);
    expect(botones[i - 1].getAttribute("aria-label")).toMatch(/tema/i);
  });
});
