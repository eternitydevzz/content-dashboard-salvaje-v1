// @vitest-environment jsdom
// 28-dic (Cristian): un clip sin fotograma devuelve una imagen de relleno diminuta y lisa; el cartel la enseñaba como una caja gris.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { Upload } from "lucide-react";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { Cartel } from "@/componentes/Inicio";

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

const pintar = (fotos: string[]) =>
  act(() => raiz.render(createElement(ProveedorIdioma, null, createElement(Cartel, { titulo: "T", texto: "x", boton: "b", href: "/videos", icono: Upload, fotos }))));
const cargar = (img: HTMLImageElement, ancho: number) =>
  act(() => {
    Object.defineProperty(img, "naturalWidth", { value: ancho, configurable: true });
    img.dispatchEvent(new Event("load"));
  });

describe("el cartel de Inicio y las imágenes de relleno", () => {
  it("una imagen de relleno (16 px) no se enseña: desaparece el hueco de las fotos", () => {
    pintar(["/api/clips/c1/poster"]);
    cargar(caja.querySelector("img")!, 16);
    expect(caja.querySelector(".abanico")).toBeNull();
  });

  it("una foto de verdad (720 px) se queda", () => {
    pintar(["/api/clips/c1/poster"]);
    cargar(caja.querySelector("img")!, 720);
    expect(caja.querySelector(".abanico img")).not.toBeNull();
  });

  it("una foto que no carga desaparece, y las demás se quedan", () => {
    pintar(["/a.jpg", "/b.jpg"]);
    const [a] = [...caja.querySelectorAll("img")];
    act(() => { a.dispatchEvent(new Event("error")); });
    expect([...caja.querySelectorAll(".abanico img")].map((i) => i.getAttribute("src"))).toEqual(["/b.jpg"]);
  });
});
