// @vitest-environment jsdom
// D.7 · Métricas como docs/maqueta-nueva.html: tres cifras de 7 días, «Lo que mejor te va» solo con los datos que hay, el
// camino a /reels en la pestaña «Mis reels», un solo botón azul y lo demás plegado.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { CMetricas } from "@/componentes/CMetricas";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const hace = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

let raiz: Root | null = null;
let caja: HTMLDivElement;
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

async function pintar(rutas: Record<string, unknown>) {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL) => (String(u) in rutas ? json(rutas[String(u)]) : json({ error: { codigo: "no_encontrado", mensaje: "" } }, 404))));
  localStorage.setItem("mclips_idioma", "es");
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CMetricas))));
  for (let i = 0; i < 20; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
}

const lectura = (id: string, vistas: number) => ({ id: `L${id}`, publicacion_id: id, leida_en: hace(1), vistas, likes: 10, comentarios: 0, compartidos: 0, guardados: 0, retencion: null });
const pub = (id: string, gancho: string) => ({ id, estado: "publicada", version_id: `V${id}`, cuenta_social_id: "A", publicada_en: hace(3), creado_en: hace(4), gancho });
const BASE = {
  "/api/metricas": { metricas: [lectura("P1", 900), lectura("P2", 100)] },
  "/api/publicaciones": { publicaciones: [pub("P1", "El que más"), pub("P2", "El otro")] },
  "/api/cuentas": { cuentas: [{ id: "A", usuario: "uno", red: "instagram" }] },
};

describe("Métricas (D.7)", () => {
  it("cifras de 7 días, el mejor vídeo por su gancho y, sin hora ni gancho medidos, nada de ellos", async () => {
    await pintar(BASE);
    expect([...caja.querySelectorAll(".cifra")].map((e) => e.textContent!.replace(/\s/g, " "))).toEqual(["1.000", "20", "2 %"]);
    const mejor = caja.querySelector('[aria-labelledby="titulo-mejor"]')!;
    expect(mejor.querySelectorAll("li")).toHaveLength(1);
    expect(mejor.textContent).toContain("El que más");
    expect(mejor.textContent).toContain(ES("d7.publicar.met_mejor_video", { n: "900" }));
  });

  it("«Mis reels» lleva a /reels; un solo botón azul; tabla, gráficos y umbral, plegados", async () => {
    await pintar(BASE);
    const enlace = [...caja.querySelectorAll("nav a")].find((a) => a.textContent === ES("d7.publicar.met_mis_reels"))!;
    expect(enlace.getAttribute("href")).toBe("/reels");
    expect([...caja.querySelectorAll(".btn-primario")].map((b) => b.textContent)).toEqual([ES("d7.publicar.met_actualizar")]);
    const plegados = [...caja.querySelectorAll("details.mas")] as HTMLDetailsElement[];
    expect(plegados.length).toBeGreaterThanOrEqual(4);
    expect(plegados.some((d) => d.open)).toBe(false);
    expect(caja.querySelector("table")!.closest("details")).not.toBeNull();
  });

  it("si la lectura falla lo dice a la vista con Reintentar, no dentro de un plegado", async () => {
    await pintar({ ...BASE, "/api/metricas": undefined });
    const boton = [...caja.querySelectorAll("button")].find((b) => b.textContent?.includes(ES("app.reintentar")) && !b.closest("details"));
    expect(boton).toBeTruthy();
    expect(caja.querySelector(".cifra")).toBeNull();
  });
});
