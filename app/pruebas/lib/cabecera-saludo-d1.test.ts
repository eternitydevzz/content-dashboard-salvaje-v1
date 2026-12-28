// @vitest-environment jsdom
// D1 (pasada visual): en Inicio, el marco saluda (D.7: debajo de la cabecera, en .saludo).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => {
  const params = new URLSearchParams("");
  const router = { push: () => undefined, replace: () => undefined };
  return { useSearchParams: () => params, usePathname: () => "/", useRouter: () => router };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { CabeceraVista, cargarEstadoCabecera } = await import("@/componentes/Cabecera");
type Estado = Parameters<typeof CabeceraVista>[0]["estado"];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let caja: HTMLDivElement;

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function tituloCon(estado: Estado, ruta = "/"): Promise<string> {
  // 16:00 en Mazatlán (UTC-7) = «Buenas tardes».
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T23:00:00Z"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 200 })),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta, estado }, null))));
  return caja.querySelector(".saludo .titulo")?.textContent ?? "";
}

const base = { sesion: true, nombre: "John", email: "mateo@prueba.local", errores: 0 };

describe("saludo de la cabecera (D1)", () => {
  it("«Buenas tardes» en Inicio", async () => {
    expect(await tituloCon(base)).toBe("Buenas tardes");
  });

  it("fuera de Inicio no hay saludo", async () => {
    await tituloCon(base, "/metricas");
    expect(caja.querySelector(".saludo")).toBeNull();
  });
});

describe("cargarEstadoCabecera", () => {
  const pedidasCon = async (sesion: Record<string, unknown>): Promise<string[]> => {
    const pedidas: string[] = [];
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        pedidas.push(String(url));
        return new Response(JSON.stringify(url === "/api/sesion" ? sesion : { nombre: "John", errores: [] }), { status: 200 });
      }),
    );
    await cargarEstadoCabecera();
    return pedidas;
  };
  it("con sesión pide /api/errores?estado=pendientes", async () => {
    expect(await pedidasCon({ hay_cuenta: true, sesion_abierta: true, persona: { email: "a@x.test" } })).toContain("/api/errores?estado=pendientes");
  });
});
