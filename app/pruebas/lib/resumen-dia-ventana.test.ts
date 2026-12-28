// @vitest-environment jsdom
// 28-dic (Cristian): el resumen del día, como el de la Academy: a pantalla completa, con cifras y lo pendiente.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { VentanaDelDia } from "@/componentes/ResumenDia";
import { resumenInicio } from "@/componentes/Inicio";
import { guardarMiNombre } from "@/lib/mi-nombre";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let caja: HTMLDivElement;
let raiz: Root;
beforeEach(() => {
  vi.useFakeTimers();
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});
afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
  vi.useRealTimers();
});

const AHORA = new Date("2026-12-28T10:00:00Z");
const T = "2026-12-20T10:00:00Z";
const clip = (id: string, estado: string) => ({ id, estado, ediciones: 0 });
function pintar(d: object, alCerrar = vi.fn()) {
  const resumen = resumenInicio({ brutos: [{ id: "b1", nombre: "charla", creado_en: T }], clips: [], trabajos: [], galeria: [], cuentas: [{ id: "c1", usuario: "cris" }], publicaciones: [], ...d } as never, AHORA);
  act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(VentanaDelDia, { resumen, alCerrar }))));
  act(() => void vi.advanceTimersByTime(2000));
  return { ventana: document.querySelector<HTMLElement>('[role="dialog"]')!, alCerrar };
}
const pasos = (v: HTMLElement) => [...v.querySelectorAll(".en-paso")].map((p) => [p.querySelector("b")!.textContent, p.querySelector("em")!.textContent, p.classList.contains("hecho")]);

describe("la ventana del día", () => {
  it("Maestro saluda (el saludo se escribe solo) y enseña cifras, lo que sale hoy y lo pendiente con su número", () => {
    const { ventana } = pintar({
      galeria: [{ id: "b1", nombre: "charla", creado_en: T, clips: [clip("k1", "sin_editar"), clip("k2", "versiones")] }, { id: "b2", nombre: "otro", creado_en: T, clips: [] }],
      brutos: [{ id: "b1", nombre: "charla", creado_en: T }, { id: "b2", nombre: "otro", creado_en: T }],
      publicaciones: [
        { id: "p1", estado: "pendiente", publicada_en: "2026-12-28T18:00:00Z", cuenta_social_id: "c1" },
        { id: "f1", estado: "fallida", publicada_en: null, reintentable: true },
      ],
    });
    expect(ventana.getAttribute("aria-modal")).toBe("true");
    expect(ventana.querySelector(".pz-flow")).not.toBeNull();
    expect(ventana.querySelector("h2")!.textContent).toBe("Hola. Esto es lo que tienes hoy.");
    expect(ventana.textContent).toContain("@cris");
    expect(pasos(ventana)).toEqual([
      ["Vídeos por cortar", "1", false],
      ["Clips por editar", "1", false],
      ["Clips listos para publicar", "1", false],
      ["Cosas que fallaron", "1", false],
    ]);
    expect(ventana.querySelector(".en-mision h3")!.textContent).toBe("Tienes 4 cosas pendientes.");
    expect(ventana.querySelector("a.en-luz")!.textContent).toBe("Ir a lo primero →");
  });

  it("sin nada pendiente: todo tachado, «Lo tienes todo al día» y sin «Ir a lo primero»", () => {
    const { ventana } = pintar({ galeria: [{ id: "b1", nombre: "charla", creado_en: T, clips: [clip("k1", "publicado")] }] });
    expect(ventana.querySelector(".en-mision h3")!.textContent).toBe("Lo tienes todo al día.");
    expect(pasos(ventana).every(([, , hecho]) => hecho)).toBe(true);
    expect(ventana.querySelector("a.en-luz")).toBeNull();
    expect(ventana.textContent).toContain("Hoy no hay nada programado.");
    expect(ventana.textContent).toContain("Todavía no hay cifras que contar.");
  });

  it("con el nombre de la persona, el saludo lo lleva", () => {
    guardarMiNombre(localStorage, "Cristian");
    const { ventana } = pintar({});
    localStorage.clear();
    expect(ventana.querySelector("h2")!.textContent).toBe("Hola, Cristian. Esto es lo que tienes hoy.");
  });

  it("«Cerrar» la cierra y «Preguntar a Maestro» lleva a su pantalla", () => {
    const { ventana, alCerrar } = pintar({});
    act(() => [...ventana.querySelectorAll("button")].find((b) => b.textContent === "Cerrar")!.click());
    expect(alCerrar).toHaveBeenCalledTimes(1);
    expect(ventana.querySelector('a[href="/maestro"]')!.textContent).toBe("Preguntar a Maestro");
  });
});
