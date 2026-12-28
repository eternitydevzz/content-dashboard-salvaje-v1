// @vitest-environment jsdom
// C5 (v2), rehecho en el front fácil (Fase 5, maqueta v3): copiar el estilo de un reel va siempre arriba; subir archivos de
// estilo va en «Más opciones», al final.
// También: mientras «Tus estilos» carga, se dice con texto visible (no solo tarjetas vacías).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { EEstilos } from "@/componentes/EEstilos";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ES = (k: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", k, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

const ESTILO = { id: "E1", nombre: "Explosivo", motor: "reelkit", estado: "validado", validado_en: "2026-12-10T10:00:00Z" };

function falso({ listaLenta = false } = {}) {
  return vi.fn(async (url: string) => {
    if (url.endsWith("/api/estilos")) {
      if (listaLenta) return new Promise<Response>(() => {});
      return json({ estilos: [ESTILO] });
    }
    return json({});
  });
}

let raiz: Root;
let caja: HTMLDivElement;
async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 150; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}`);
}
const titulo = (texto: string) => [...caja.querySelectorAll("h2")].find((h) => h.textContent?.trim() === texto) ?? null;
/** a va antes que b en el documento. */
const antes = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

async function pintar(f: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", f);
  await act(async () => {
    raiz.render(createElement(ProveedorIdioma, null, createElement(EEstilos)));
  });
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

describe("EEstilos (front fácil, Fase 5): copiar arriba, la galería y «Opciones avanzadas» al final", () => {
  const galeria = () => caja.querySelector("[data-grupo-estilos]");
  const copiarReel = () => caja.querySelector("[data-copiar-reel]");
  const masOpciones = () => caja.querySelector("details[data-mas-opciones]");
  it("copiar un reel arriba y subir archivos de estilo en «Opciones avanzadas»", async () => {
    await pintar(falso());
    await esperar(() => copiarReel() && caja.querySelector("[data-estilo-enlace]") && titulo(ES("e.add_titulo")), "los dos bloques");
    await esperar(galeria, "la galería");
    expect(masOpciones()!.contains(titulo(ES("e.add_titulo")))).toBe(true);
    expect(antes(copiarReel()!, galeria()!)).toBe(true);
    expect(antes(galeria()!, masOpciones()!)).toBe(true);
  });
});

describe("EEstilos: carga de «Tus estilos»", () => {
  it("mientras carga lo dice con texto visible, no solo con tarjetas vacías", async () => {
    await pintar(falso({ listaLenta: true }));
    await esperar(() => caja.querySelector("[role=status]"), "la carga");
    const estado = caja.querySelector("[role=status]")!;
    const visible = [...estado.querySelectorAll("*")].find((n) => n.textContent === ES("v2.c5.cargando") && !n.className.includes("sr-only"));
    expect(visible).toBeTruthy();
    // En móvil (375 px) no se apilan tres tarjetas vacías: las otras dos solo salen desde sm.
    const esqueletos = [...estado.querySelectorAll(".esqueleto")];
    expect(esqueletos.filter((n) => !n.className.includes("hidden")).length).toBe(1);
  });
});
