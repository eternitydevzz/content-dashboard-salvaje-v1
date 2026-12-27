// @vitest-environment jsdom
// F7-41 (Vídeos): cuando la lista se pone al día (se sube otro vídeo, termina un trabajo), no se pierde lo que se está
// escribiendo en una fila, como el número de clips. Antes la lista pasaba por «cargando», las filas se desmontaban y el
// campo volvía a estar vacío.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BVideos } from "@/componentes/BVideos";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bruto = (id: string, nombre: string) => ({ id, origen: "archivo", url: null, nombre, creado_en: "2026-12-12T10:00:00Z", duracion_s: 40, transcripcion_ruta: `brutos/${id}/transcripcion.json`, guion_id: null, guion_tema: null });
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);

let raiz: Root;
let caja: HTMLDivElement;
let lista: ReturnType<typeof bruto>[];
/** La respuesta de la lista se puede dejar esperando, para mirar la pantalla MIENTRAS se vuelve a leer. */
let soltarLista: (() => void) | null = null;
let retenerLista = false;

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 200; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}`);
}
const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto) ?? null;
async function escribir(selector: string, valor: string) {
  const campo = caja.querySelector(selector) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, valor);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  localStorage.setItem("mclips_idioma", "es");
  lista = [bruto("B1", "uno.mp4")];
  retenerLista = false;
  soltarLista = null;
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      if (url === "/api/brutos" && init?.method === "POST") {
        lista = [...lista, bruto("B2", "dos.mp4")];
        return json({ bruto: lista[1] }, 201);
      }
      if (url === "/api/brutos") {
        if (retenerLista) await new Promise<void>((ok) => (soltarLista = ok));
        return json({ brutos: lista });
      }
      return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }),
  );
  history.replaceState(null, "", "/videos");
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(BVideos))));
  await esperar(() => caja.querySelector("#cuantos-B1"), "la fila del vídeo");
});

afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

describe("F7-41 · Vídeos: lo escrito en una fila sigue ahí cuando la lista se pone al día", () => {
  it("el número de clips escrito no se pierde al subir otro vídeo, ni mientras se vuelve a leer la lista ni después", async () => {
    await escribir("#cuantos-B1", "7");
    retenerLista = true; // la lectura de la lista se queda esperando
    await escribir("#vid-ruta", "/Users/ana/Movies/dos.mp4");
    await act(async () => boton(ES("b.vid.subir_boton"))!.click());
    await esperar(() => soltarLista, "que se vuelva a pedir la lista");
    // mientras se lee: la fila sigue montada, con lo escrito
    expect((caja.querySelector("#cuantos-B1") as HTMLInputElement | null)?.value).toBe("7");
    await act(async () => soltarLista!());
    await esperar(() => caja.querySelector("#cuantos-B2"), "la fila del vídeo nuevo");
    expect((caja.querySelector("#cuantos-B1") as HTMLInputElement).value).toBe("7");
  });
});
