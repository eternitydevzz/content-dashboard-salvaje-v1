// @vitest-environment jsdom
// F7-42: «Rehacer la ficha» gasta una llamada a Claude y trae una ficha nueva. Con cambios sin guardar en la ficha, la
// pantalla seguía enseñando la vieja y, al guardar, pisaba la nueva. Ahora el botón se bloquea hasta guardar.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir, type ClaveTexto } from "@/i18n/textos";
import type { CarruselPublico } from "@/contratos/tipos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/carruseles", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});
const llamadas: string[] = [];
vi.mock("@/lib/llamar", () => ({
  llamar: async (ruta: string, o?: { metodo?: string }) => {
    llamadas.push(`${o?.metodo ?? "GET"} ${ruta}`);
    if (ruta === "/api/carruseles/marca") return { datos: { marca: { handle: "@maria", azul: "#1F7AF5", angulo: "IA", ropa: "", tope_imagenes_dia: 60, fotos: [], estilos: [] }, completa: true, falta: [] }, error: null, estado: 200 };
    return { datos: null, error: { codigo: "no_previsto", mensaje: ruta }, estado: 404 };
  },
}));

const { DetalleCarrusel } = await import("@/componentes/KCarrusel");
const es = (k: ClaveTexto) => traducir("es", k);

// Un carrusel copiado de Instagram cuya ficha falló a medias: tiene ficha que editar y «Rehacer la ficha» a la vez.
const CARRUSEL: CarruselPublico = {
  id: "01CAR",
  titulo: "Errores con la IA",
  origen: "instagram",
  enlace_origen: "https://www.instagram.com/p/ABC/",
  slides: 2,
  cta: "GUÍA",
  fondo: "oscuro",
  fase: "fallido",
  ficha: { cabecera: { carrusel: "c_01car", slides: "2", cta: "GUÍA", fondo: "oscuro" }, slides: [{ titular: "El 90 % usa mal la IA", personaje: "si" }, { titular: "Comenta GUÍA" }] },
  avisos_ficha: [],
  imagenes: [],
  para_elegir: [],
  originales: [{ n: 1, url: "/api/carruseles/01CAR/original/1" }],
  descripcion: null,
  variaciones: [],
  trabajo: null,
  creado_en: "2026-12-14T10:00:00Z",
  actualizado_en: "2026-12-14T10:00:00Z",
};

let raiz: Root | null = null;
afterEach(() => {
  act(() => raiz?.unmount());
  raiz = null;
  llamadas.length = 0;
  document.body.innerHTML = "";
});

async function montar() {
  const caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(DetalleCarrusel, { carrusel: CARRUSEL, poner: () => undefined, recargar: async () => undefined })));
  return caja;
}
const rehacer = (c: HTMLElement) => c.querySelector("[data-car-rehacer-ficha]") as HTMLButtonElement;

describe("F7-42 · «Rehacer la ficha» con cambios sin guardar", () => {
  it("sin cambios, el botón está listo", async () => {
    const c = await montar();
    expect(rehacer(c).disabled).toBe(false);
  });

  it("con un cambio sin guardar en la ficha, se bloquea y dice que hay que guardar antes; no llega a pedir nada", async () => {
    const c = await montar();
    const campo = c.querySelector("#car-cab-cta") as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, "REGALO");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(rehacer(c).disabled).toBe(true);
    expect(rehacer(c).closest("div")!.textContent).toContain(es("car.guardar_antes_rehacer"));
    act(() => rehacer(c).click());
    expect(llamadas.filter((l) => l.includes("ficha-ia"))).toEqual([]);
  });
});
