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
    expect(renderToStaticMarkup(createElement(Fondo))).toMatch(new RegExp(`^${LUCES}<div class="bandera [^"]*" aria-hidden="true"></div>$`));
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

describe("D.8 · fondo propio", () => {
  type C = [number, number, number];
  const lum = (c: C) => c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a: C, b: C) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as C;
  const sobre = (velo: C, k: number, imagen: number) => velo.map((v) => v * k + imagen * (1 - k)) as C;
  const token = (modo: string, v: string) => hex(leer("globals.css").match(new RegExp(`\\n${modo} \\{[^}]*?${v}: (#[0-9a-f]{6})`))![1]);
  const LETRAS = ["--texto", "--texto-2", "--texto-3", "--enfasis"];
  const velo = (texto: string, re: RegExp): [C, number] => {
    const [, r, g, b, a] = texto.match(re)!;
    return [[+r / 255, +g / 255, +b / 255], +a];
  };

  it("con imagen, el sitio de la bandera la lleva, también con marca propia", () => {
    for (const propia of [true, false]) expect(renderToStaticMarkup(createElement(Fondo, { propia, fondo: "/api/marca/fondo?v=1" }))).toContain('data-fondo="/api/marca/fondo?v=1"');
  });
  it("todo el texto llega a 4,5:1 sobre una imagen toda blanca y una toda negra, en los dos temas", () => {
    const pct = renderToStaticMarkup(createElement(Fondo)).match(/var\(--fondo\)_(\d+)%/)!;
    const oscuro: [C, number] = [token("\\.dark", "--fondo"), Number(pct[1]) / 100];
    const claro = velo(leer("marca.css").split("\n").find((l) => l.startsWith("html:not(.dark) .bandera {"))!, /rgb\((\d+) (\d+) (\d+) \/ ([.\d]+)\)/);
    for (const [modo, [color, k]] of [["\\.dark", oscuro], [":root", claro]] as const)
      for (const imagen of [0, 1]) for (const l of LETRAS) expect(contraste(token(modo, l), sobre(color, k, imagen)), `${modo} ${l} imagen ${imagen}`).toBeGreaterThanOrEqual(4.5);
  });
});
