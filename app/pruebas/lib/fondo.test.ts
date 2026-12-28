// 5B.3 · Fondo de la marca: las luces van siempre; la bandera, solo con la marca Maestria (la 5B.8 conecta `propia`).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Fondo } from "@/componentes/Fondo";

const leer = (ruta: string) => fs.readFileSync(path.resolve(__dirname, "../../src/app", ruta), "utf8");
const LUCES = '<div class="fondo" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';

describe("5B.3 · Fondo", () => {
  it("con la marca Maestria lleva las 4 luces y la bandera, ocultas a los lectores de pantalla", () => {
    expect(renderToStaticMarkup(createElement(Fondo))).toBe(`${LUCES}<div class="bandera" aria-hidden="true"></div>`);
  });
  it("con marca propia lleva las luces, pero no la bandera", () => {
    expect(renderToStaticMarkup(createElement(Fondo, { propia: true }))).toBe(LUCES);
  });
  it("layout.tsx lo pone como primer hijo de <body>", () => {
    expect(leer("layout.tsx")).toMatch(/<body>\s*<ProveedorIdioma>\s*<FondoMarca \/>/);
  });
  it("las luces tardan 22, 26, 30 y 32 s y la bandera no alarga la página en ventanas bajas", () => {
    const css = leer("marca.css");
    const segundos = [...css.matchAll(/animation: luz-\w (\d+)s/g)].map((m) => Number(m[1])).sort();
    expect(segundos).toEqual([22, 26, 30, 32]);
    expect(css).toMatch(/\n\.bandera \{[^}]*max-height: 100%;/);
  });
});
