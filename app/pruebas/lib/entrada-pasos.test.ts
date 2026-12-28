// La entrada: dice que se crea la cuenta local y enseña los pasos.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { FormCuenta, IntroEntrada } from "@/componentes/Onboarding";

function pintar(e: ReactElement) {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  return renderToStaticMarkup(createElement(ProveedorIdioma, null, e));
}
const nada = () => {};

describe("la entrada", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("dice «se crea tu cuenta local»", () => {
    expect(pintar(createElement(FormCuenta, { alEntrar: nada, alOlvidar: nada }))).toContain("cuenta local");
  });

  it("enseña los pasos y «Se guarda solo en este equipo»", () => {
    const h = pintar(createElement("div", null, createElement(IntroEntrada, { paso: "cuenta" }), createElement(FormCuenta, { alEntrar: nada, alOlvidar: nada })));
    expect(h).toContain("Clave de recuperación");
    expect(h).toContain("Se guarda solo en este equipo");
  });
});
