// F5 · Cuentas, Publicar, Métricas, Mi marca, Ajustes, Sistema y Logs con el aspecto de la maqueta v1:
// el <h1> solo para lectores de pantalla (el título se ve en la cabecera azul), el subtítulo visible
// y la carga con la pieza `esqueleto` sin perder el «Cargando…» para lectores de pantalla.
import { describe, expect, it, vi } from "vitest";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, SelectorIdioma: () => null, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, marca: MARCA_MAESTRIA, ponerMarca: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});

import { MARCA_MAESTRIA } from "@/lib/marca-app";
import { ACuentas } from "@/componentes/ACuentas";
import { CPublicar } from "@/componentes/CPublicar";
import { CMetricas } from "@/componentes/CMetricas";
import { GMarca } from "@/componentes/GMarca";
import { GAjustes } from "@/componentes/GAjustes";
import { GSistema } from "@/componentes/GSistema";
import { Logs } from "@/componentes/Logs";

const pantallas: [string, ComponentType, ClaveTexto, ClaveTexto][] = [
  ["Cuentas", ACuentas, "nav.ajustes", "cue.tus_cuentas_sub"],
  ["Publicar", CPublicar, "c.titulo_publicar", "c.pub_sub"],
  ["Métricas", CMetricas, "c.titulo_metricas", "c.met_sub"],
  ["Mi marca", GMarca, "nav.ajustes", "g.mar_sub"],
  ["Ajustes", GAjustes, "nav.ajustes", "g.aju_sub"],
  ["Sistema", GSistema, "nav.ajustes", "g.sis_sub"],
  ["Logs", Logs, "nav.ajustes", "logs.sub"],
];

/** D.7: las que cuelgan de Ajustes llevan el título a la vista y el índice (MarcoAjustes); la frase va bajo el título. */
const DE_AJUSTES = new Set(["Cuentas", "Mi marca", "Ajustes", "Sistema", "Logs"]);

describe("F5 · pantallas con el aspecto de la maqueta", () => {
  for (const [nombre, Pantalla, titulo, sub] of pantallas) {
    it(`${nombre}: título, subtítulo visible y carga con esqueleto`, () => {
      const h = renderToStaticMarkup(createElement(Pantalla));
      const h1 = /<h1([^>]*)>([^<]*)<\/h1>/.exec(h);
      expect(h1, h.slice(0, 300)).not.toBeNull();
      if (DE_AJUSTES.has(nombre)) expect(h).toMatch(/<nav class="aj-nav"[\s\S]*aria-current="page"/);
      else expect(h1![1]).toMatch(/class="sr-only"/);
      expect(h1![2]).toBe(traducir("es", titulo));
      expect(h).toContain(`<p${DE_AJUSTES.has(nombre) ? "" : ' class="sub"'}>${traducir("es", sub)}</p>`);
      // Mientras carga: la pieza esqueleto (decorativa) y el texto «Cargando…» en una región de estado.
      expect(h).toMatch(/class="esqueleto[^"]*"/);
      expect(h).toMatch(/aria-hidden="true" class="esqueleto/);
      expect(h).toContain(`<div role="status" class="flex flex-col gap-2"><span class="sr-only">${traducir("es", "app.cargando")}</span>`);
    });
  }

  it("Logs mantiene las pestañas ARIA (role=tab, ids pestana-*/panel-*) tras el cambio de aspecto", () => {
    const h = renderToStaticMarkup(createElement(Logs));
    expect(h).toMatch(/role="tablist"/);
    expect(h).toMatch(/id="pestana-actividad"/);
    expect(h).toMatch(/id="pestana-errores"/);
    expect(h).toMatch(/role="tabpanel" id="panel-actividad" aria-labelledby="pestana-actividad"/);
  });
});
