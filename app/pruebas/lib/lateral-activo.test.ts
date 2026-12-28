// @vitest-environment jsdom
// A5: el menú lateral enseña entero el enlace activo.
import { describe, expect, it } from "vitest";
import { verEnlaceActivo } from "@/componentes/Cabecera";

function caja(top: number, bottom: number) {
  return () => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => null }) as DOMRect;
}

function menu(scrollTop: number) {
  const nav = document.createElement("nav");
  nav.getBoundingClientRect = caja(100, 500);
  Object.defineProperty(nav, "scrollTop", { value: scrollTop, writable: true });
  const a = document.createElement("a");
  a.className = "on";
  a.getBoundingClientRect = caja(560, 600); // «Ajustes», por debajo del hueco del menú
  nav.appendChild(a);
  return nav;
}

describe("verEnlaceActivo", () => {
  it("enseña el activo", () => {
    const nav = menu(0);
    verEnlaceActivo(nav);
    expect(nav.scrollTop).toBe(100);
  });

  it("sin menú no hace nada", () => {
    expect(() => verEnlaceActivo(null)).not.toThrow();
  });
});
