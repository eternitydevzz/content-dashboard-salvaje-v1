// @vitest-environment jsdom
// La carpeta de un estilo nuevo: va en el formulario solo si se da; la pantalla no la pide.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { EAnadirEstilo } from "@/componentes/EAnadirEstilo";
import { traducir } from "@/i18n/textos";
import { formularioEstilo } from "@/lib/edicion-ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ES = (k: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", k, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

let raiz: Root;
let caja: HTMLDivElement;
let pedidos: { url: string; init?: RequestInit }[];
async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 150; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}`);
}
const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(texto)) ?? null;
const poner = (el: HTMLInputElement | HTMLSelectElement, valor: string) =>
  act(async () => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, valor);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
const elegirArchivo = (el: HTMLInputElement, f: File) =>
  act(async () => {
    Object.defineProperty(el, "files", { value: [f], configurable: true });
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });

async function pintar(hijo: ReactElement, otras: (url: string, init?: RequestInit) => Response | null = () => null) {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
      const url = String(u);
      pedidos.push({ url, init });
      return otras(url, init) ?? json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }),
  );
  await act(async () => {
    raiz.render(createElement(ProveedorIdioma, null, hijo));
  });
}

beforeEach(() => {
  localStorage.setItem("mclips_idioma", "es");
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});
afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

describe("formularioEstilo · carpeta", () => {
  it("añade «carpeta» solo si se da", () => {
    const f = new File(["{}"], "x");
    expect([...formularioEstilo({ nombre: "a", spec: f, muestra: f, transcripcion: null, capturas: [], carpeta: "Motion" }).entries()].find(([k]) => k === "carpeta")?.[1]).toBe("Motion");
    expect([...formularioEstilo({ nombre: "a", spec: f, muestra: f, transcripcion: null, capturas: [] }).keys()]).not.toContain("carpeta");
  });
});

describe("EAnadirEstilo · carpeta al crear", () => {
  async function rellenar() {
    await act(async () => caja.querySelector<HTMLButtonElement>("button[data-anadir-estilo]")!.click());
    await poner(caja.querySelector("input#estilo-nombre") as HTMLInputElement, "Nuevo");
    await elegirArchivo(caja.querySelector("input#estilo-spec") as HTMLInputElement, new File(["{}"], "spec.json", { type: "application/json" }));
    await elegirArchivo(caja.querySelector("input#estilo-muestra") as HTMLInputElement, new File(["x"], "m.mp4", { type: "video/mp4" }));
  }
  const crearOk = (url: string) => (url === "/api/estilos" ? json({ estilo: { id: "N1", nombre: "Nuevo", motor: "reelkit", estado: "borrador", validado_en: null, creado_en: "x" } }, 201) : null);

  it("no hay desplegable y no manda carpeta", async () => {
    await pintar(createElement(EAnadirEstilo, { alCambiar: () => {} }), crearOk);
    await rellenar();
    expect(caja.querySelector("select#estilo-carpeta")).toBeNull();
    await act(async () => boton(ES("e.add_boton"))!.click());
    await esperar(() => pedidos.some((p) => p.url === "/api/estilos"), "el POST");
    expect((pedidos.find((p) => p.url === "/api/estilos")!.init!.body as FormData).has("carpeta")).toBe(false);
  });
});
