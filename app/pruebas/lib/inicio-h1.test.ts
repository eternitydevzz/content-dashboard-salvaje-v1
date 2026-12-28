// @vitest-environment jsdom
// Inicio: el <h1> ya está mientras carga, y sin metas se ofrece ponerlas.
import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir } from "@/i18n/textos";

const ROUTER = { push: () => undefined, replace: () => undefined };
vi.mock("next/navigation", () => ({ useRouter: () => ROUTER, usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Inicio, InicioVista, resumenInicio } = await import("@/componentes/Inicio");

afterEach(() => vi.unstubAllGlobals());

it("sin metas: el botón a /cuentas", () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  const d = { brutos: [], clips: [], trabajos: [], publicaciones: [], cuentas: [{ id: "CA", usuario: "cuenta.a" }], versiones_listas: {} };
  const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(InicioVista, { resumen: resumenInicio(d, new Date("2026-12-19T15:00:00")) })));
  const s = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").querySelector('section[aria-labelledby="inicio-objetivos"]')!;
  expect(s.querySelector("a")?.getAttribute("href")).toBe("/cuentas");
});

it("el <h1> ya está con el esqueleto (QA)", () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(Inicio)));
  expect(html).toContain('aria-busy="true"');
  expect(html.startsWith(`<h1 class="sr-only">${traducir("es", "nav.bienvenida")}</h1>`)).toBe(true);
});
