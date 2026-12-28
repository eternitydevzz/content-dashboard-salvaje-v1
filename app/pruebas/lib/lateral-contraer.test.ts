// D.7 · Menú fijo: 236 px con los nombres siempre a la vista desde 1024 px (sustituye al flotante de 72 px de la 5B.4: lo aprobó
// Cristian con la maqueta, 28-dic). Por debajo de 1024 px es el cajón. No hay botón de plegarlo ni memoria.
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { CabeceraVista, type EstadoCabecera } from "@/componentes/Cabecera";
import { ENLACES_MENU, type EnlaceNav } from "@/componentes/navegacion";
import { enlacesDe, menuDe } from "@/componentes/navegacion-v2";
import { ROLES } from "@/lib/central/tipos";
import { TEXTOS } from "@/i18n/textos";

afterEach(() => vi.unstubAllGlobals());

const raiz = path.resolve(__dirname, "../..");
const leer = (r: string) => fs.readFileSync(path.join(raiz, r), "utf8");

const estado: EstadoCabecera = { sesion: true, nombre: "Marca", email: "a@b.test", errores: 3 };
const pintar = (e: EstadoCabecera = estado) => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  return renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta: "/", estado: e }, createElement("p", null, "C"))));
};
const menu = (html: string) => html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));

describe("menú fijo · enlaces", () => {
  const conNombre = (html: string, enlaces: EnlaceNav[]) => {
    const pintados = [...menu(html).matchAll(/<a [^>]*>.*?<\/a>/g)].map((m) => m[0]);
    expect(pintados.map((a) => a.match(/href="([^"]*)"/)![1].replaceAll("&amp;", "&"))).toEqual(enlaces.map((e) => e.href));
    enlaces.forEach((e, i) => expect(pintados[i]).toContain(`<span class="txt">${TEXTOS.es[e.clave]}</span>`));
  };
  it("modo local: todos los de navegacion.ts, cada uno con su nombre escrito", () => conNombre(pintar(), ENLACES_MENU));
  it.each(ROLES)("modo central, %s: todos los de su menú, con su nombre", (rol) => conNombre(pintar({ ...estado, rol, quien: "Ana" }), enlacesDe(menuDe(rol))));

  it("el logo lleva el nombre de la marca y el menú, «by Maestria» en el pie", () => {
    const html = pintar();
    expect(html.slice(html.indexOf('class="marca"'), html.indexOf("<nav"))).toMatch(/<a [^>]*aria-label="Marca"/);
    expect(html.slice(html.indexOf("</nav>"), html.indexOf("</aside>"))).toMatch(/<p class="firma">by Maestria<\/p>/);
  });
  it("cada grupo es un botón que dice si está abierto y qué lista abre", () => {
    const html = menu(pintar());
    const botones = [...html.matchAll(/<button type="button" id="([^"]+)" class="grupo" aria-expanded="true" aria-controls="([^"]+)"/g)];
    expect(botones).toHaveLength(3);
    for (const [, id, lista] of botones) {
      expect(html).toContain(`role="group" aria-labelledby="${id}"`);
      expect(html).toContain(`id="${lista}"`);
    }
  });
});

describe("menú fijo · sin botón de plegar ni memoria", () => {
  it("no queda el botón, ni lateral.ts, ni su script en el <head>", () => {
    expect(pintar()).not.toMatch(/plegar|Contraer el menú/);
    expect(fs.existsSync(path.join(raiz, "src/lib/lateral.ts"))).toBe(false);
    for (const r of ["src/app/layout.tsx", "src/componentes/Cabecera.tsx", "src/app/globals.css"]) expect(leer(r), r).not.toMatch(/SCRIPT_LATERAL|lib\/lateral|plegar|plegado/i);
  });
});

describe("menú fijo · globals.css", () => {
  const css = leer("src/app/globals.css");
  const fijo = css.slice(css.indexOf("/* D.7 · Menú fijo"), css.indexOf("/* datos */"));
  it("desde 1024 px mide 236 px y va en la fila del contenido (que deja su hueco), pegado al bajar", () => {
    expect(fijo).toMatch(/^\/\* D\.7[\s\S]*?\*\/\s*@media \(min-width: 1024px\) \{/);
    expect(fijo).toMatch(/\n\.lateral \{ position: sticky;[^}]* flex: none;[^}]* width: 236px;/);
    expect(css).toMatch(/\n\.app \{ display: flex;/);
    expect(css).toMatch(/\n\.principal \{[^}]*max-width: 1200px;/);
  });
  it("los nombres no se esconden nunca: ni con el ratón fuera ni con opacidad", () => {
    expect(css).not.toMatch(/\.lateral:(not|is)\(/);
    expect(css).not.toMatch(/\.txt[^{]*\{[^}]*opacity/);
  });
  it("por debajo de 1024 px es el cajón, también en el matchMedia de la Cabecera", () => {
    expect(css).toMatch(/@media \(max-width: 1023px\) \{\s*\.lateral \{ position: fixed;/);
    expect(leer("src/componentes/Cabecera.tsx")).toContain('matchMedia("(min-width: 1024px)")');
  });
  it("la cabecera va pegada arriba, y lo que se enfoca no queda debajo de ella", () => {
    expect(css).toMatch(/\n\.cabecera \{[^}]*position: sticky; top: 0;/);
    expect(css).toMatch(/\nhtml \{ scroll-padding-top: /);
  });
});
