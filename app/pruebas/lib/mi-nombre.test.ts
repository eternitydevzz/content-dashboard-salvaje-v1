// @vitest-environment jsdom
// 28-dic (Cristian): «Tu nombre» en Ajustes, para que Maestro salude por el nombre también en modo local.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { TuNombre } from "@/componentes/TuNombre";
import { VentanaDelDia } from "@/componentes/ResumenDia";
import { resumenInicio } from "@/componentes/Inicio";
import { guardarMiNombre, leerMiNombre, MAX_NOMBRE } from "@/lib/mi-nombre";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("leerMiNombre / guardarMiNombre", () => {
  beforeEach(() => localStorage.clear());
  it("guarda el nombre recortado y lo devuelve; vacío lo borra", () => {
    expect(leerMiNombre(localStorage)).toBeNull();
    expect(guardarMiNombre(localStorage, "  Cristian  ")).toBe("Cristian");
    expect(leerMiNombre(localStorage)).toBe("Cristian");
    expect(guardarMiNombre(localStorage, "   ")).toBeNull();
    expect(leerMiNombre(localStorage)).toBeNull();
  });
  it("no pasa del máximo de letras, y sin almacén no rompe", () => {
    expect(guardarMiNombre(localStorage, "a".repeat(MAX_NOMBRE + 20))).toHaveLength(MAX_NOMBRE);
    expect(leerMiNombre(null)).toBeNull();
    expect(leerMiNombre({ getItem: () => { throw new Error("privado"); } })).toBeNull();
  });
});

describe("en pantalla", () => {
  let caja: HTMLDivElement;
  let raiz: Root;
  const sesion = (modo?: string) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ hay_cuenta: true, sesion_abierta: true, ...(modo ? { modo } : {}) }), { status: 200, headers: { "content-type": "application/json" } })));
  const esperar = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  beforeEach(() => {
    localStorage.clear();
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
  });
  afterEach(() => {
    act(() => raiz.unmount());
    caja.remove();
    vi.unstubAllGlobals();
  });

  it("«Tu nombre» en Ajustes: enseña el guardado, y «Guardar» lo guarda y lo confirma", async () => {
    sesion();
    guardarMiNombre(localStorage, "Cris");
    act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(TuNombre))));
    await esperar();
    const campo = caja.querySelector("input")!;
    expect(campo.value).toBe("Cris");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, "Cristian");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => void caja.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(leerMiNombre(localStorage)).toBe("Cristian");
    expect(caja.querySelector('[role="status"]')!.textContent).toBe("Guardado.");
  });

  it("en modo equipo no sale: allí el nombre es el del perfil", async () => {
    sesion("central");
    act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(TuNombre))));
    await esperar();
    expect(caja.querySelector("input")).toBeNull();
  });

  it("el resumen del día saluda con ese nombre; el del perfil de equipo manda si lo hay", () => {
    vi.useFakeTimers();
    try {
      guardarMiNombre(localStorage, "Cristian");
      const resumen = resumenInicio({ brutos: [], clips: [], trabajos: [], galeria: [], cuentas: [], publicaciones: [] } as never, new Date("2026-12-28T10:00:00Z"));
      const pintar = (quien?: string) => {
        act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(VentanaDelDia, { resumen, quien, alCerrar: () => {} }))));
        act(() => void vi.advanceTimersByTime(2000));
        return document.querySelector('[role="dialog"] h2')!.textContent;
      };
      expect(pintar()).toBe("Hola, Cristian. Esto es lo que tienes hoy.");
      expect(pintar("Ana")).toBe("Hola, Ana. Esto es lo que tienes hoy.");
    } finally {
      vi.useRealTimers();
    }
  });
});
