// Opción d) del prompt 25 (2026-12-11): contraste AA (4,5:1 para texto normal) de los colores que axe-core y la medida por
// píxeles dieron por malos. Lee globals.css (solo lectura). Los fondos de referencia son los medidos en la app:
// #a8c3e8 es el punto más oscuro del fondo claro con bandera (5B.3), calculado de marca.css y bandera.webp en 6 ventanas (sale en 375×812).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");

function regla(selector: string): string {
  const m = css.match(new RegExp(`(?:^|[}\\s])${selector.replace(/[.:[\]"=]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`falta la regla ${selector}`);
  return m[1];
}
const token = (bloque: string, v: string) => {
  const m = bloque.match(new RegExp(`${v}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!m) throw new Error(`falta ${v}`);
  return m[1];
};
const CLARO = regla(":root");
const OSCURO = regla(".dark");

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const L = ([r, g, b]: RGB) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contraste = (a: RGB, b: RGB) => {
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** Un color con transparencia encima de otro opaco. */
const encima = (c: RGB, alfa: number, fondo: RGB): RGB => c.map((v, i) => v * alfa + fondo[i] * (1 - alfa)) as RGB;

/** Color de `propiedad` en una regla; si es var(--x), el token de ese modo. */
function colorDe(selector: string, modo: string): RGB {
  const valor = regla(selector).match(/(?:^|[;\s])color:\s*([^;]+)/)?.[1].trim() ?? "";
  const v = valor.match(/^var\((--[\w-]+)\)$/);
  return rgb(v ? token(modo, v[1]) : valor);
}

const AA = 4.5;

describe("contraste AA en claro", () => {
  const FONDO_MAS_OSCURO = rgb("#a8c3e8");
  it("--texto-3, --texto-2 y --enfasis sobre el fondo más oscuro calculado", () => {
    expect(contraste(rgb(token(CLARO, "--texto-3")), FONDO_MAS_OSCURO)).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(CLARO, "--texto-2")), FONDO_MAS_OSCURO)).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(CLARO, "--enfasis")), FONDO_MAS_OSCURO)).toBeGreaterThanOrEqual(AA);
  });
  it("--ok, --mal y --aviso sobre un panel (blanco al 55 %) en ese mismo punto", () => {
    for (const v of ["--ok", "--mal", "--aviso"]) expect(contraste(rgb(token(CLARO, v)), encima([255, 255, 255], 0.55, FONDO_MAS_OSCURO)), v).toBeGreaterThanOrEqual(AA);
  });
  it("chips verde (.chip.ok) y rojo (.chip.mal)", () => {
    expect(contraste(rgb(token(CLARO, "--ok")), rgb(token(CLARO, "--ok-suave")))).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(CLARO, "--mal")), rgb(token(CLARO, "--mal-suave")))).toBeGreaterThanOrEqual(AA);
  });
});

describe("contraste AA en oscuro", () => {
  it("chips verde y rojo (ya pasaban: que no empeoren)", () => {
    expect(contraste(rgb(token(OSCURO, "--ok")), rgb(token(OSCURO, "--ok-suave")))).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(OSCURO, "--mal")), rgb(token(OSCURO, "--mal-suave")))).toBeGreaterThanOrEqual(AA);
  });
  it("botón activo de .periodos sobre --primario-suave", () => {
    const color = colorDe('.dark .periodos button[aria-pressed="true"]', OSCURO);
    expect(contraste(color, rgb(token(OSCURO, "--primario-suave")))).toBeGreaterThanOrEqual(AA);
  });
  it("números de los pasos (.paso i: blanco al 10 % sobre el panel más claro)", () => {
    const fondo = encima([255, 255, 255], 0.1, encima([40, 54, 100], 0.4, rgb(token(OSCURO, "--fondo-2"))));
    expect(contraste(colorDe(".dark .paso i", OSCURO), fondo)).toBeGreaterThanOrEqual(AA);
  });
});

describe("contraste AA de la etiqueta «IG» (.red.ig, igual en claro y en oscuro)", () => {
  it("el texto de .red llega a 4,5:1 contra cada color del degradado de .red.ig", () => {
    const hex = regla(".red").match(/(?:^|[;\s])color:\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/i)?.[1] ?? "";
    expect(hex, "falta el color del texto de .red").not.toBe("");
    const texto = rgb(hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex);
    const paradas = regla(".red.ig").match(/#[0-9a-f]{6}/gi) ?? [];
    expect(paradas.length, "el degradado de .red.ig tiene que tener sus colores en hex").toBeGreaterThanOrEqual(2);
    for (const p of paradas) expect(contraste(texto, rgb(p)), `blanco sobre ${p}`).toBeGreaterThanOrEqual(AA);
  });
});

describe.each([
  // --panel es blanco al 55 % en claro y rgb(22 32 64) al 48 % en oscuro.
  ["claro", CLARO, encima([255, 255, 255], 0.55, rgb(token(CLARO, "--fondo")))],
  ["oscuro", OSCURO, encima([22, 32, 64], 0.48, rgb(token(OSCURO, "--fondo")))],
] as const)("5B.2 · contraste AA de la marca en %s", (_modo, modo, panel) => {
  const de = (v: string) => rgb(token(modo, v));
  it("--texto sobre --fondo y blanco sobre el relleno --primario", () => {
    expect(contraste(de("--texto"), de("--fondo"))).toBeGreaterThanOrEqual(AA);
    expect(contraste([255, 255, 255], de("--primario"))).toBeGreaterThanOrEqual(AA);
  });
  it("--enfasis (el azul de letra) sobre --fondo, --panel y --primario-suave", () => {
    for (const fondo of [de("--fondo"), panel, de("--primario-suave")]) expect(contraste(de("--enfasis"), fondo)).toBeGreaterThanOrEqual(AA);
  });
});

describe("5B.2 · el relleno y la letra no se mezclan", () => {
  it("--primario y --primario-2 no son color de letra, y --primario-2 no va debajo de texto blanco", () => {
    expect(css).not.toMatch(/(?:^|[;{\s])color:\s*var\(--primario(-2)?\)/);
    for (const [, cuerpo] of css.matchAll(/\{([^{}]*)\}/g)) if (/background:[^;]*--primario-2/.test(cuerpo)) expect(cuerpo).not.toMatch(/color:\s*#fff/);
  });
  it("el botón primario mantiene el relleno al pasar el ratón, en claro y en oscuro", () => {
    expect(regla(".btn-primario:hover:not(:disabled)".replace(/[()]/g, "\\$&"))).not.toMatch(/background/);
    expect(css).not.toMatch(/\.dark \.btn-primario/);
  });
});

describe("texto encima del verde --ok (pasos hechos y .btn-ok)", () => {
  const VERDES = [".btn-ok", ".paso.hecho i", ".gui3-recorrido button.hecho i", ".pub3-recorrido button.hecho i", ".est3-recorrido li.hecho i"];
  it("lista completa: toda regla con fondo --ok y letra", () => {
    const reglas = [...css.matchAll(/\n([^\n{}]+) \{ background: var\(--ok\); color: #fff; \}/g)].map((m) => m[1]);
    expect(reglas).toEqual(VERDES);
  });
  it("en claro, blanco; en oscuro, letra oscura: los dos llegan a 4,5:1", () => {
    expect(contraste([255, 255, 255], rgb(token(CLARO, "--ok")))).toBeGreaterThanOrEqual(AA);
    const oscura = css.match(/\n([^\n{}]+) \{ color: (#06210f); \}/);
    expect(oscura?.[1].split(", ")).toEqual(VERDES.map((s) => `.dark ${s}`));
    expect(contraste(rgb(oscura![2]), rgb(token(OSCURO, "--ok")))).toBeGreaterThanOrEqual(AA);
    expect(css).not.toMatch(/\.dark \.btn-ok \{ background/);
  });
});
