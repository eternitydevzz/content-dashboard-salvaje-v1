// @vitest-environment jsdom
// D1 (pasada visual): en 375 px la cabecera dejaba ~100 px al texto (☰ + buscar + tema + campana), y la fecha y el saludo salían
// en 3 líneas cada uno. D.7: en la cabecera ya solo hay botones (una fila); el saludo y la fecha van debajo, fuera de ella, a todo el ancho.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => {
  const params = new URLSearchParams("");
  const router = { push: () => undefined, replace: () => undefined };
  return { useSearchParams: () => params, usePathname: () => "/", useRouter: () => router };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { CabeceraVista } = await import("@/componentes/Cabecera");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let caja: HTMLDivElement;

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

async function cabecera(ruta = "/"): Promise<HTMLElement> {
  const onboarding = { progreso: { plataforma: "mac", hechos: [], pospuesto: false }, pasos: [], mostrar: false };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      new Response(JSON.stringify(String(url).startsWith("/api/central/formacion/onboarding") ? onboarding : { clientes: [] }), { status: 200 }),
    ),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  const estado = { sesion: true, nombre: "John", email: "ana@prueba.local", errores: 0, rol: "clipper" as const, quien: "Ana" };
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta, estado }, null))));
  const c = caja.querySelector<HTMLElement>("header.cabecera");
  if (!c && ruta === "/") throw new Error("sin cabecera");
  return c!; // en el alta la cabecera es otra: allí solo se mira la mascota
}

const clases = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/);

describe("cabecera en 375 px (D1)", () => {
  it("la cabecera solo lleva botones: ☰, buscar, tema, campana y ayuda, en ese orden (la mascota de Maestro flota fuera)", async () => {
    const c = await cabecera();
    expect(c.querySelector("p, h1, .fecha, .titulo")).toBeNull();
    const nombres = [...c.querySelectorAll("button")].map((b) => clases(b).find((x) => ["boton-menu", "buscar", "boton-ayuda"].includes(x)) ?? b.getAttribute("aria-label")!.split(":")[0]);
    expect(nombres).toEqual(["boton-menu", "buscar", "Tema", "Avisos", "boton-ayuda"]);
  });

  it("la mascota de Maestro flota en la app, pero no sale durante el alta (/bienvenida) ni en su propia pantalla", async () => {
    await cabecera();
    expect(document.querySelector(".mascota")).not.toBeNull();
    for (const ruta of ["/bienvenida", "/maestro"]) {
      await act(async () => raiz!.unmount());
      caja.remove();
      await cabecera(ruta);
      expect(document.querySelector(".mascota"), ruta).toBeNull();
    }
  });

  it("el saludo y la fecha van debajo, fuera de la cabecera", async () => {
    const c = await cabecera();
    expect(c.nextElementSibling?.className).toBe("saludo");
    expect(c.nextElementSibling?.querySelector(".fecha")?.textContent).not.toBe("");
  });
});
