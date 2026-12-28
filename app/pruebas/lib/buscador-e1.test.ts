// @vitest-environment jsdom
// E1: el buscador «Buscar… ⌘K» de la cabecera (docs/maqueta-v2.html) hecho paleta de órdenes accesible, y la tarjeta «yo» del pie
// de la barra lateral con el email de la persona.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

const empujar = vi.fn();
vi.mock("next/navigation", () => {
  const params = new URLSearchParams("");
  const router = { push: (h: string) => empujar(h), replace: () => undefined, refresh: () => undefined };
  return { useSearchParams: () => params, usePathname: () => "/", useRouter: () => router };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { CabeceraVista } = await import("@/componentes/Cabecera");
const { filtrarResultados, normalizarBusqueda } = await import("@/componentes/Buscador");
type Estado = Parameters<typeof CabeceraVista>[0]["estado"];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let caja: HTMLDivElement;
let pedidas: string[] = [];

beforeEach(() => {
  pedidas = [];
  empujar.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      pedidas.push(String(url));
      return new Response("{}", { status: 200 });
    }),
  );
});

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  document.body.innerHTML = "";
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function pintar(estado: Estado, ruta = "/"): Promise<HTMLDivElement> {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta, estado }, null))));
  return caja;
}

const base = { sesion: true, nombre: "John", email: "mateo@prueba.local", errores: 0 };
const boton = () => document.querySelector<HTMLButtonElement>(".cabecera button.buscar")!;
const dialogo = () => document.querySelector<HTMLElement>('[role="dialog"]');
const entrada = () => dialogo()!.querySelector<HTMLInputElement>("input")!;
const opciones = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
async function tecla(objetivo: EventTarget, key: string, extra: KeyboardEventInit = {}) {
  await act(async () => {
    objetivo.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...extra }));
  });
}
async function escribir(valor: string) {
  const i = entrada();
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    set.call(i, valor);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const esperar = () => act(async () => new Promise((r) => setTimeout(r, 0)));

describe("filtrarResultados", () => {
  const pantallas = [
    { texto: "Mi marca", href: "/marca" },
    { texto: "Métricas", href: "/metricas" },
    { texto: "Claude CLI y MCP", href: "/sistema" },
  ];

  it("sin consulta: todas las pantallas", () => {
    expect(filtrarResultados(pantallas, "")).toEqual(pantallas);
  });

  it("sin acentos ni mayúsculas, por palabras", () => {
    expect(normalizarBusqueda("  MÉtriCAS ")).toBe("metricas");
    expect(filtrarResultados(pantallas, "metricas").map((r) => r.texto)).toEqual(["Métricas"]);
    expect(filtrarResultados(pantallas, "mcp clau").map((r) => r.texto)).toEqual(["Claude CLI y MCP"]);
  });

  it("lo que empieza por la consulta va antes", () => {
    const r = filtrarResultados([{ texto: "Submarca", href: "/x" }, ...pantallas], "marca");
    expect(r[0].texto).toBe("Mi marca");
  });
});

describe("botón «Buscar… ⌘K» de la cabecera", () => {
  it("con sesión va en la cabecera antes del botón de tema", async () => {
    await pintar(base);
    const b = boton();
    expect(b).toBeTruthy();
    expect(b.textContent).toContain("Buscar…");
    expect(b.textContent).toContain("⌘K");
    expect(b.getAttribute("aria-haspopup")).toBe("dialog");
    const botones = [...document.querySelectorAll(".cabecera > button")];
    expect(botones.indexOf(b)).toBeLessThan(botones.findIndex((x) => x.getAttribute("aria-label")?.toLowerCase().includes("tema")));
  });

  it("sin sesión no hay buscador", async () => {
    await pintar({ sesion: false, nombre: null, email: null, errores: 0 }, "/bienvenida");
    expect(document.querySelector("button.buscar")).toBeNull();
  });
});

describe("paleta de órdenes", () => {
  it("se abre con clic: diálogo modal con el foco en la entrada; Esc cierra y devuelve el foco", async () => {
    await pintar(base);
    await act(async () => boton().click());
    const d = dialogo()!;
    expect(d).toBeTruthy();
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(entrada());
    expect(entrada().getAttribute("role")).toBe("combobox");
    await tecla(entrada(), "Escape");
    expect(dialogo()).toBeNull();
    expect(document.activeElement).toBe(boton());
  });

  it("se abre con ⌘K, Ctrl+K y «/» (pero «/» no mientras se escribe en un campo)", async () => {
    await pintar(base);
    await tecla(document.body, "k", { metaKey: true });
    expect(dialogo()).toBeTruthy();
    await tecla(entrada(), "Escape");
    await tecla(document.body, "k", { ctrlKey: true });
    expect(dialogo()).toBeTruthy();
    await tecla(entrada(), "Escape");
    await tecla(document.body, "/");
    expect(dialogo()).toBeTruthy();
    await tecla(entrada(), "Escape");
    const campo = document.createElement("input");
    document.body.appendChild(campo);
    await tecla(campo, "/");
    expect(dialogo()).toBeNull();
  });

  it("busca en las pantallas del menú; flechas y Enter abren la elegida", async () => {
    await pintar(base);
    await act(async () => boton().click());
    expect(opciones().some((o) => o.textContent?.includes("Métricas"))).toBe(true);
    await escribir("metricas");
    expect(opciones()[0].textContent).toContain("Métricas");
    expect(opciones()[0].getAttribute("aria-selected")).toBe("true");
    expect(entrada().getAttribute("aria-activedescendant")).toBe(opciones()[0].id);
    await escribir("");
    await tecla(entrada(), "ArrowDown");
    expect(opciones()[1].getAttribute("aria-selected")).toBe("true");
    await tecla(entrada(), "ArrowUp");
    await tecla(entrada(), "ArrowUp");
    expect(opciones().at(-1)!.getAttribute("aria-selected")).toBe("true");
    await escribir("metricas");
    await tecla(entrada(), "Enter");
    expect(empujar).toHaveBeenCalledWith("/metricas");
    expect(dialogo()).toBeNull();
  });

  it("Tab no sale del diálogo", async () => {
    await pintar(base);
    await act(async () => boton().click());
    const enfocables = [...dialogo()!.querySelectorAll<HTMLElement>("input, button")];
    enfocables.at(-1)!.focus();
    await tecla(enfocables.at(-1)!, "Tab");
    expect(document.activeElement).toBe(enfocables[0]);
    await tecla(enfocables[0], "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(enfocables.at(-1));
  });

  it("D.7: encuentra también las pantallas que no salen en el menú", async () => {
    await pintar(base);
    await act(async () => boton().click());
    const hrefs = async (q: string) => (await escribir(q), opciones().map((o) => o.querySelector("b")!.textContent));
    for (const nombre of ["Editar", "Reels", "Cuentas", "Mi marca", "Claude CLI y MCP", "Logs", "Errores"]) expect(await hrefs(nombre), nombre).toContain(nombre);
  });

  it("solo las pantallas, sin llamadas a la API", async () => {
    await pintar(base);
    await act(async () => boton().click());
    await esperar();
    expect(opciones().length).toBeGreaterThan(3);
    expect(pedidas.filter((u) => u === "/api/cuentas")).toEqual([]);
    await escribir("zzzz");
    expect(opciones()).toEqual([]);
    expect(dialogo()!.textContent).toContain("zzzz");
  });
});

describe("tarjeta «yo» del pie de la barra lateral", () => {
  const yo = () => document.querySelector<HTMLElement>(".lateral .yo")!;

  it("el email, con Ajustes y Salir", async () => {
    await pintar(base);
    expect(yo().querySelector("b")!.textContent).toBe("mateo@prueba.local");
    expect(yo().querySelector(".ava")!.textContent).toBe("M");
    expect(yo().querySelector("small")).toBeNull();
    expect(yo().querySelector('a[href="/ajustes"]')).toBeTruthy();
    expect(yo().querySelector('button[aria-label="Salir"]')).toBeTruthy();
  });
});
