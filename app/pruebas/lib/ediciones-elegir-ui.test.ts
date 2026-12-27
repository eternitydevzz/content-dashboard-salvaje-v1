// @vitest-environment jsdom
// Mejoras 19-dic: «Elige una edición» (VEdiciones). Cada edición hecha enseña su estilo, «Elegir esta» (devuelve su clip
// editado) y «Guardar como estilo» (POST /api/ediciones/:id/guardar-estilo con el nombre por defecto o el escrito).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { VEdiciones } from "@/componentes/VEdiciones";
import { traducir } from "@/i18n/textos";
import type { EdicionVista } from "@/lib/galeria-vista";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ed = (id: string, numero: number, estado: string, clip_id: string | null, estilo: string): EdicionVista => ({
  id, numero, padre_id: null, origen: "estilo", pedido: null, estado, clip_id, estilo: { id: `S${numero}`, nombre: estilo }, creado_en: "2026-12-19T10:00:00Z", fallo: null,
});

let raiz: Root;
let caja: HTMLDivElement;
let cuerpos: unknown[];
const boton = (texto: string, dentro: ParentNode = caja) => [...dentro.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto) ?? null;

beforeEach(() => {
  localStorage.setItem("mclips_idioma", "es");
  cuerpos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const cuerpo = JSON.parse(String(init?.body));
      cuerpos.push(cuerpo);
      return json({ estilo: { id: "N1", nombre: cuerpo.nombre } }, 201);
    }),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});

afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

describe("VEdiciones · F2-23: una edición fallida dice por qué y deja reintentar", () => {
  const fallida = (fallo: unknown, conEstilo = true): EdicionVista => ({ ...ed("E3", 3, "fallida", null, "Motion"), fallo, ...(conEstilo ? {} : { estilo: null }) });
  async function pintar(e: EdicionVista, alReintentar = vi.fn(async () => null as string | null)) {
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(VEdiciones, { ediciones: [e], bloqueado: false, alElegir: vi.fn(), alReintentar }))));
    return alReintentar;
  }

  it("enseña el motivo guardado (no solo «falló») y, antes de repetir, avisa de que puede volver a llamar a Claude", async () => {
    const alReintentar = await pintar(fallida({ error: "No queda espacio en el disco.", codigo: "sin_espacio" }));
    expect(caja.textContent).toContain("No queda espacio en el disco.");
    await act(async () => boton(ES("v2.reintentar"))!.click());
    expect(alReintentar).not.toHaveBeenCalled(); // primero se dice qué pasará
    expect(caja.textContent).toContain(ES("v2.reintentar_aviso"));
    await act(async () => boton(ES("v2.reintentar_si"))!.click());
    expect(alReintentar).toHaveBeenCalledTimes(1);
    expect(alReintentar).toHaveBeenCalledWith("S3");
  });

  it("cancelar no reintenta; si el reintento no arranca, se dice por qué", async () => {
    const alReintentar = await pintar(fallida({ error: "x" }), vi.fn(async () => "Este clip ya se está editando."));
    await act(async () => boton(ES("v2.reintentar"))!.click());
    await act(async () => boton(ES("b.vid.cancelar"))!.click());
    expect(alReintentar).not.toHaveBeenCalled();
    await act(async () => boton(ES("v2.reintentar"))!.click());
    await act(async () => boton(ES("v2.reintentar_si"))!.click());
    expect(caja.querySelector("[role=alert]")!.textContent).toContain("Este clip ya se está editando.");
  });

  it("sin motivo guardado dice «falló»; sin estilo (un cambio del chat) no hay botón de reintentar", async () => {
    await pintar(fallida(null, false));
    expect(caja.textContent).toContain(ES("v2.historial_fallida"));
    expect(boton(ES("v2.reintentar"))).toBeNull();
  });
});

describe("VEdiciones · fase 5.4: una edición montada (vista rápida) se ve, se renderiza o se descarta", () => {
  const montada: EdicionVista = { ...ed("E4", 4, "hecha", null, "Motion"), compuesta: true };

  it("pinta el reproductor con lo montado, los saltos al 10, 50 y 90 % y los dos botones; no ofrece «Elegir esta»", async () => {
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(VEdiciones, { ediciones: [montada], bloqueado: false, alElegir: vi.fn() }))));
    expect(caja.querySelector("hyperframes-player")!.getAttribute("src")).toBe("/api/ediciones/E4/vista/index.html");
    for (const p of [10, 50, 90]) expect(boton(ES("v2.vista_ir", { p }))).not.toBeNull();
    expect(boton(ES("v2.vista_renderizar"))).not.toBeNull();
    expect(boton(ES("v2.vista_descartar"))).not.toBeNull();
    expect(boton(ES("v2.elegir_esta"))).toBeNull();
    expect(caja.textContent).toContain(ES("v2.vista_renderizar_ayuda"));
  });

  it("«Renderizar» y «Descartar» llaman a su ruta una vez y avisan para volver a leer la lista", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
      urls.push(String(url));
      return json({ trabajo_id: "T1" }, 202);
    }));
    const alCambiar = vi.fn();
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(VEdiciones, { ediciones: [montada], bloqueado: false, alElegir: vi.fn(), alCambiar }))));
    await act(async () => boton(ES("v2.vista_renderizar"))!.click());
    for (let i = 0; i < 50 && !alCambiar.mock.calls.length; i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(urls).toEqual(["/api/ediciones/E4/renderizar"]);
    expect(alCambiar).toHaveBeenCalledTimes(1);
    await act(async () => boton(ES("v2.vista_descartar"))!.click());
    for (let i = 0; i < 50 && alCambiar.mock.calls.length < 2; i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(urls[1]).toBe("/api/ediciones/E4/descartar");
  });
});

describe("VEdiciones", () => {
  it("cada edición con su estilo; «Elegir esta» solo en las hechas y devuelve su clip; «Guardar como estilo» manda el nombre por defecto", async () => {
    const alElegir = vi.fn();
    await act(async () =>
      raiz.render(createElement(ProveedorIdioma, null, createElement(VEdiciones, { ediciones: [ed("E2", 2, "en_curso", null, "Motion"), ed("E1", 1, "hecha", "K1", "Viral")], bloqueado: false, alElegir }))),
    );
    const [enCurso, hecha] = [...caja.querySelectorAll("li")];
    expect(enCurso.textContent).toContain("Motion");
    expect(boton(ES("v2.elegir_esta"), enCurso)).toBeNull();
    expect(hecha.textContent).toContain("Viral");
    await act(async () => boton(ES("v2.elegir_esta"), hecha)!.click());
    expect(alElegir).toHaveBeenCalledWith("K1");

    await act(async () => boton(ES("v2.guardar_estilo"), hecha)!.click());
    expect((caja.querySelector("#gest-E1") as HTMLInputElement).value).toBe(ES("v2.copia_de_edicion", { estilo: "Viral" }));
    await act(async () => boton(ES("v2.guardar_estilo_si"), hecha)!.click());
    for (let i = 0; i < 50 && !caja.textContent?.includes(ES("v2.guardar_estilo_ok", { nombre: "Viral (copia de edición)" })); i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(cuerpos).toEqual([{ nombre: "Viral (copia de edición)" }]);
    expect(caja.textContent).toContain(ES("v2.guardar_estilo_ok", { nombre: "Viral (copia de edición)" }));
  });
});
