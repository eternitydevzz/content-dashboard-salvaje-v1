// @vitest-environment jsdom
// F7-33 (pantalla, modo local): una cuenta sin ID de Zernio lo recibe desde su tarjeta; una que ya lo tiene lo corrige en
// «Ajustes de la cuenta»; y cada cuenta tiene «Quitar cuenta», que pide confirmar y llama a DELETE /api/cuentas/:id.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir, type ClaveTexto } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});
const cuenta = (id: string, usuario: string, zernio: string | null) => ({ id, red: "instagram", usuario, zernio_cuenta_id: zernio, estado: "activa", ubicacion_id: null, meta_reels_dia: null, meta_trials_dia: null });
const DATOS: Record<string, unknown> = {
  "/api/cuentas": { cuentas: [cuenta("CA", "sin.id", null), cuenta("CB", "con.id", "id-mal-escrito")] },
  "/api/ubicaciones": { ubicaciones: [] },
  "/api/marca": { ubicacion_defecto_id: null },
};
/** `recargas`: lecturas que pasan por «cargando» (desmontan las tarjetas). `refrescos`: las que no (F7-41). */
let recargas = 0;
let refrescos = 0;
vi.mock("@/componentes/useCarga", () => ({
  useCarga: (ruta: string) => ({ carga: { cargando: false, datos: DATOS[ruta] ?? {} }, recargar: () => void recargas++, refrescar: () => void refrescos++ }),
}));
const llamadas: { ruta: string; metodo?: string; cuerpo?: unknown }[] = [];
let respuesta: { datos: unknown; error: { codigo: string; mensaje: string } | null } = { datos: {}, error: null };
vi.mock("@/lib/llamar", () => ({
  llamar: async (ruta: string, o?: { metodo?: string; cuerpo?: unknown }) => {
    llamadas.push({ ruta, metodo: o?.metodo, ...(o?.cuerpo === undefined ? {} : { cuerpo: o.cuerpo }) });
    return respuesta;
  },
}));

const { ACuentas } = await import("@/componentes/ACuentas");
let raiz: Root | null = null;

afterEach(() => {
  act(() => raiz?.unmount());
  raiz = null;
  llamadas.length = 0;
  recargas = 0;
  refrescos = 0;
  respuesta = { datos: {}, error: null };
  document.body.innerHTML = "";
});

function montar() {
  const caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  act(() => raiz!.render(createElement(ACuentas)));
  return caja;
}
const tarjeta = (c: HTMLElement, id: string) => c.querySelector(`[data-cuenta="${id}"]`) as HTMLElement;
const boton = (c: HTMLElement, texto: string) => [...c.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto) as HTMLButtonElement | undefined;
const escribir = (el: HTMLInputElement, v: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const campoZernio = (t: HTMLElement) => t.querySelector("input[data-zernio]") as HTMLInputElement;

describe("Cuentas (local) · poner y corregir el ID de Zernio", () => {
  it("la cuenta sin ID tiene un campo en su tarjeta: al guardarlo llama a PUT con el ID sin espacios y avisa", async () => {
    const c = montar();
    const t = tarjeta(c, "CA");
    expect(t.textContent).toContain("Falta conectarla para publicar");
    expect(boton(t, "Conectar")!.disabled).toBe(true); // vacío no se manda
    act(() => escribir(campoZernio(t), "  66b2e19d8c3f5a7e9d0b1c2d "));
    await act(async () => (campoZernio(t).closest("form") as HTMLFormElement).requestSubmit());
    expect(llamadas).toEqual([{ ruta: "/api/cuentas/CA", metodo: "PUT", cuerpo: { zernio_cuenta_id: "66b2e19d8c3f5a7e9d0b1c2d" } }]);
    expect(c.textContent).toContain("Id de Zernio guardado.");
    expect([recargas, refrescos]).toEqual([0, 1]); // F7-41: se pone al día sin desmontar las tarjetas
  });

  it("la cuenta que ya tiene ID lo enseña en sus ajustes y deja corregirlo; sin cambios, «Guardar» está apagado", async () => {
    const c = montar();
    const t = tarjeta(c, "CB");
    expect(campoZernio(t).value).toBe("id-mal-escrito");
    expect(boton(t, "Guardar")!.disabled).toBe(true);
    act(() => escribir(campoZernio(t), "66b2e19d8c3f5a7e9d0b1c2d"));
    await act(async () => (campoZernio(t).closest("form") as HTMLFormElement).requestSubmit());
    expect(llamadas).toEqual([{ ruta: "/api/cuentas/CB", metodo: "PUT", cuerpo: { zernio_cuenta_id: "66b2e19d8c3f5a7e9d0b1c2d" } }]);
  });

  it("si el servidor lo rechaza (envío pendiente), enseña su mensaje y no dice que se guardó", async () => {
    respuesta = { datos: null, error: { codigo: "cuenta_con_pendientes", mensaje: "Esta cuenta tiene una publicación enviándose o programada." } };
    const c = montar();
    const t = tarjeta(c, "CB");
    act(() => escribir(campoZernio(t), "otro"));
    await act(async () => (campoZernio(t).closest("form") as HTMLFormElement).requestSubmit());
    expect(c.textContent).toContain("Esta cuenta tiene una publicación enviándose o programada.");
    expect(c.textContent).not.toContain("Id de Zernio guardado.");
    expect([recargas, refrescos]).toEqual([0, 0]);
  });
});

describe("Cuentas (local) · quitar una cuenta", () => {
  it("pide confirmar en la tarjeta, dice que las publicaciones se conservan y llama a DELETE", async () => {
    const c = montar();
    const t = tarjeta(c, "CB");
    act(() => boton(t, "Quitar cuenta")!.click());
    expect(t.textContent).toContain("¿Quitar @con.id? Sus publicaciones y sus métricas se conservan.");
    expect(llamadas).toEqual([]);
    await act(async () => boton(t, "Sí, quitar")!.click());
    expect(llamadas).toEqual([{ ruta: "/api/cuentas/CB", metodo: "DELETE" }]);
    expect(c.textContent).toContain("@con.id quitada.");
    expect([recargas, refrescos]).toEqual([0, 1]); // F7-41: se pone al día sin desmontar las tarjetas
  });

  it("«Cancelar» vuelve atrás sin quitar nada", () => {
    const c = montar();
    const t = tarjeta(c, "CA");
    act(() => boton(t, "Quitar cuenta")!.click());
    act(() => boton(t, "Cancelar")!.click());
    expect(boton(t, "Sí, quitar")).toBeUndefined();
    expect(llamadas).toEqual([]);
  });
});

describe("F7-56 · la ayuda describe bien el ID de Zernio", () => {
  it("no dice que empieza por «acc_» y enseña un ejemplo como los de la documentación de Zernio, en los dos idiomas", () => {
    for (const idioma of ["es", "en"] as const) {
      const ayuda = traducir(idioma, "cue.donde_ayuda");
      expect(ayuda).not.toContain("acc_");
      expect(ayuda).toContain("66b2e19d8c3f5a7e9d0b1c2d");
    }
  });

  it("ningún campo del ID sugiere «acc_…»", () => {
    const c = montar();
    act(() => (c.querySelector("button[data-conectar]") as HTMLButtonElement).click());
    const sugerencias = [...document.querySelectorAll("input")].map((i) => i.getAttribute("placeholder") ?? "");
    expect(sugerencias.filter((s) => s.includes("acc_"))).toEqual([]);
    expect((document.querySelector("#conectar-zernio") as HTMLInputElement).placeholder).toBe("66b2e19d8c3f5a7e9d0b1c2d");
  });
});

describe("F7-41 · Cuentas (local): el ID a medio escribir de una cuenta no se pierde al tocar otra", () => {
  it("quitar una cuenta no borra lo que se está escribiendo en la tarjeta de otra", async () => {
    const c = montar();
    act(() => escribir(campoZernio(tarjeta(c, "CA")), "66b2e19d8c3f"));
    act(() => boton(tarjeta(c, "CB"), "Quitar cuenta")!.click());
    await act(async () => boton(tarjeta(c, "CB"), "Sí, quitar")!.click());
    expect(recargas).toBe(0); // ninguna lectura que desmonte las tarjetas
    expect(campoZernio(tarjeta(c, "CA")).value).toBe("66b2e19d8c3f");
  });
});
