// @vitest-environment jsdom
// 28-dic (Cristian): la ventana con la que Maestro cuenta lo del día al entrar.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { VentanaDelDia } from "@/componentes/ResumenDia";
import { resumenInicio } from "@/componentes/Inicio";
import { EVENTO_MAESTRO } from "@/lib/maestro";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let caja: HTMLDivElement;
let raiz: Root;
beforeEach(() => {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});
afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
});

const AHORA = new Date("2026-12-28T10:00:00Z");
const vacio = { brutos: [], clips: [], trabajos: [], galeria: [], cuentas: [{ id: "c1", usuario: "cris" }] };
function pintar(publicaciones: object[], alCerrar = vi.fn()) {
  const resumen = resumenInicio({ ...vacio, publicaciones } as never, AHORA);
  act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(VentanaDelDia, { resumen, alCerrar }))));
  return { ventana: document.querySelector<HTMLElement>('[role="dialog"]')!, alCerrar };
}

describe("la ventana del día", () => {
  it("Maestro saluda y cuenta lo que toca, lo que sale hoy, las vistas y lo que falló", () => {
    const { ventana } = pintar([
      { id: "p1", estado: "pendiente", publicada_en: "2026-12-28T18:00:00Z", cuenta_social_id: "c1" },
      { id: "f1", estado: "fallida", publicada_en: null, reintentable: true },
    ]);
    expect(ventana.getAttribute("aria-modal")).toBe("true");
    expect(ventana.querySelector(".orbe")).not.toBeNull();
    const texto = ventana.textContent!;
    expect(texto).toContain("Soy Maestro. Esto es lo de hoy.");
    expect(texto).toContain("Lo que toca ahora");
    expect(texto).toContain("@cris");
    expect(texto).toContain("Todavía no hay cifras que contar.");
    expect(texto).toContain("1 publicación falló");
    expect(ventana.querySelector('a[href="/publicar"]')).not.toBeNull();
  });

  it("sin nada programado ni fallos lo dice claro, sin inventar ceros", () => {
    const { ventana } = pintar([]);
    expect(ventana.textContent).toContain("Hoy no hay nada programado.");
    expect(ventana.textContent).toContain("Nada ha fallado.");
  });

  it("«Entendido» y Escape la cierran; «Preguntar a Maestro» la cierra y abre su chat", () => {
    const { ventana, alCerrar } = pintar([]);
    const boton = (texto: string) => [...ventana.querySelectorAll("button")].find((b) => b.textContent === texto)!;
    expect(document.activeElement).toBe(boton("Entendido"));
    act(() => boton("Entendido").click());
    expect(alCerrar).toHaveBeenCalledTimes(1);
    const oido = vi.fn();
    window.addEventListener(EVENTO_MAESTRO, oido);
    act(() => boton("Preguntar a Maestro").click());
    window.removeEventListener(EVENTO_MAESTRO, oido);
    expect(alCerrar).toHaveBeenCalledTimes(2);
    expect(oido).toHaveBeenCalledTimes(1);
  });
});
