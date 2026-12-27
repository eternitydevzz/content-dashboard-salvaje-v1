// @vitest-environment jsdom
// F7-34: en el kit de marca del carrusel, subir una foto vuelve a leer el kit. Eso no puede borrar el color, la ropa o
// el usuario que se han escrito y aún no se han guardado.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir, type ClaveTexto } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});

const { FormularioMarca } = await import("@/componentes/KMarcaCarrusel");
let raiz: Root | null = null;
afterEach(() => {
  act(() => raiz?.unmount());
  raiz = null;
  document.body.innerHTML = "";
});

type Marca = { handle: string; azul: string; angulo: string; ropa: string; tope_imagenes_dia: number; fotos: { nombre: string; url: string }[]; estilos: { nombre: string; url: string }[] };
const marca = (cambios: Partial<Marca> = {}): Marca => ({ handle: "@maria", azul: "#1F7AF5", angulo: "IA", ropa: "", tope_imagenes_dia: 60, fotos: [], estilos: [], ...cambios });
const estado = (m: Marca) => ({ marca: m, completa: false, falta: [] }) as never;

function montar(m: Marca) {
  const caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  act(() => raiz!.render(createElement(FormularioMarca, { estado: estado(m), alCambiar: () => undefined })));
  return caja;
}
/** El kit se vuelve a leer (como tras subir o quitar una foto): llega un objeto nuevo. */
const releer = (m: Marca) => act(() => raiz!.render(createElement(FormularioMarca, { estado: estado(m), alCambiar: () => undefined })));
const escribir = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const campo = (c: HTMLElement, id: string) => c.querySelector(`#${id}`) as HTMLInputElement;

describe("F7-34 · subir una foto no borra lo escrito sin guardar", () => {
  it("ropa, usuario y color escritos siguen ahí cuando el kit se vuelve a leer con una foto más", () => {
    const c = montar(marca());
    act(() => escribir(campo(c, "car-m-ropa"), "camisa blanca"));
    act(() => escribir(campo(c, "car-m-handle"), "@nueva"));
    act(() => escribir(campo(c, "car-m-azul"), "#00AA00"));
    releer(marca({ fotos: [{ nombre: "f1.jpg", url: "/api/carruseles/marca/fotos/f1.jpg" }] }));
    expect(campo(c, "car-m-ropa").value).toBe("camisa blanca");
    expect(campo(c, "car-m-handle").value).toBe("@nueva");
    expect(campo(c, "car-m-azul").value).toBe("#00AA00");
    expect(c.querySelector('img[src="/api/carruseles/marca/fotos/f1.jpg"]')).not.toBeNull(); // y la foto nueva sí sale
  });

  it("un campo que no se ha tocado sí se pone al día con lo que diga el servidor", () => {
    const c = montar(marca());
    act(() => escribir(campo(c, "car-m-ropa"), "camisa blanca"));
    releer(marca({ handle: "@cambiada_fuera" }));
    expect(campo(c, "car-m-handle").value).toBe("@cambiada_fuera");
    expect(campo(c, "car-m-ropa").value).toBe("camisa blanca");
  });

  it("tras guardar (el servidor devuelve lo mismo que se escribió), no queda nada pendiente", () => {
    const c = montar(marca());
    act(() => escribir(campo(c, "car-m-ropa"), "camisa blanca"));
    releer(marca({ ropa: "camisa blanca" }));
    expect(campo(c, "car-m-ropa").value).toBe("camisa blanca");
    expect((c.querySelector("[data-car-marca-guardar]") as HTMLButtonElement).disabled).toBe(true);
  });
});
