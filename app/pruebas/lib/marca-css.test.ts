// 5B.1 · Las piezas de la marca Maestria viven en el repo (public/marca y marca.css) y no se carga nada de internet.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const APP = path.resolve(__dirname, "../..");
const leer = (ruta: string) => fs.readFileSync(path.join(APP, ruta), "utf8");
const variables = (css: string) => new Set([...css.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map((m) => m[1]));

const FIRMAS: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  woff2: (b) => b.toString("latin1", 0, 4) === "wOF2",
};

describe("5B.1 · piezas de la marca", () => {
  it.each(["logo.png", "bandera.webp", "login-fondo.webp", "dm-sans.woff2", "jetbrains-mono.woff2"])("%s existe y es de su formato", (nombre) => {
    const ruta = path.join(APP, "public/marca", nombre);
    expect(fs.existsSync(ruta)).toBe(true);
    expect(FIRMAS[nombre.split(".")[1]](fs.readFileSync(ruta))).toBe(true);
  });

  it("marca.css no carga nada de internet (el xmlns del grano no carga nada)", () => {
    const css = leer("src/app/marca.css").replaceAll("xmlns='http://www.w3.org/2000/svg'", "");
    expect(css).not.toMatch(/https?:\/\/|url\(\s*["']?\/\//);
  });

  it("todo archivo que pide marca.css está en public/", () => {
    const rutas = [...leer("src/app/marca.css").matchAll(/url\(["']?(\/[^"')]+)/g)].map((m) => m[1]);
    expect(rutas).toHaveLength(5);
    for (const r of rutas) expect(fs.existsSync(path.join(APP, "public", r)), r).toBe(true);
  });

  it("trae las letras, las variables y las clases acordadas", () => {
    const css = leer("src/app/marca.css");
    for (const letra of ["DM Sans", "JetBrains Mono"]) expect(css).toMatch(new RegExp(`@font-face \\{ font-family: "${letra}"`));
    for (const v of ["--logo", "--bandera", "--login", "--curva"]) expect(variables(css)).toContain(v);
    for (const c of ["fondo", "bandera", "carga"]) expect(css).toMatch(new RegExp(`^\\.${c} \\{`, "m"));
  });

  it("no pisa ninguna variable de globals.css", () => {
    const deGlobals = variables(leer("src/app/globals.css"));
    expect(deGlobals).toContain("--primario");
    expect([...variables(leer("src/app/marca.css"))].filter((v) => deGlobals.has(v))).toEqual([]);
  });

  it("layout.tsx la carga después de globals.css, que fija el orden de las capas", () => {
    const layout = leer("src/app/layout.tsx");
    expect(layout).toContain('import "./marca.css";');
    expect(layout.indexOf('"./marca.css"')).toBeGreaterThan(layout.indexOf('"./globals.css"'));
  });
});

describe("5B.2 · los colores y las letras de la marca en globals.css", () => {
  const css = leer("src/app/globals.css");
  const bloque = (s: string) => css.match(new RegExp(`(?:^|\\n)${s} \\{([^}]*)\\}`))![1];
  const COMUNES = { "--primario": "#006ae9", "--primario-2": "#0070f8" };
  it.each([
    [":root", { ...COMUNES, "--fondo": "#cfdff6", "--solido": "#ffffff", "--texto": "#0b1a33", "--texto-2": "#3d4f6b", "--ok": "#0a7a4d", "--mal": "#b4232f", "--aviso": "#8a5a00", "--enfasis": "#004ba8" }],
    ["\\.dark", { ...COMUNES, "--fondo": "#05080f", "--solido": "#0a1020", "--texto": "#eef2f8", "--ok": "#3ddc97", "--mal": "#ff6b81", "--aviso": "#f5b942", "--enfasis": "#4da3ff" }],
  ])("%s trae cada valor", (selector, valores) => {
    for (const [v, color] of Object.entries(valores)) expect(bloque(selector)).toContain(`${v}: ${color};`);
  });
  it("DM Sans para el texto y JetBrains Mono (--mono) para el código", () => {
    expect(bloque(":root")).toMatch(/--sans: "DM Sans",/);
    expect(css).toContain("--font-mono: var(--mono);");
    expect(css).not.toMatch(/ui-monospace|Menlo/);
  });
});
