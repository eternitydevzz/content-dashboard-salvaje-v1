// @vitest-environment jsdom
// F7-38: si pides las descripciones de un clip y abres otro antes de que lleguen, no pueden salir bajo el clip nuevo.
// (Guardarse, se guardaban bien en el suyo: el fallo era solo lo que enseñaba la pantalla.)
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir, type ClaveTexto } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});

type Respuesta = { datos: unknown; error: null } | { datos: null; error: { codigo: string; mensaje: string } };
/** Las peticiones de escribir descripciones quedan en espera hasta que la prueba las contesta. */
const pendientes = new Map<string, (r: Respuesta) => void>();
vi.mock("@/lib/llamar", () => ({
  llamar: (ruta: string, o?: { metodo?: string }) => {
    if (o?.metodo === "POST") return new Promise<Respuesta>((ok) => pendientes.set(ruta, ok));
    return Promise.resolve({ datos: { versiones: [] }, error: null });
  },
}));

const { PDescripciones } = await import("@/componentes/PDescripciones");
let raiz: Root | null = null;
let caja: HTMLElement;
afterEach(() => {
  act(() => raiz?.unmount());
  raiz = null;
  pendientes.clear();
  document.body.innerHTML = "";
});

async function pintar(clipId: string) {
  if (!raiz) {
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
  }
  await act(async () => raiz!.render(createElement(PDescripciones, { clipId })));
}
const pedir = () => act(async () => (caja.querySelector("form") as HTMLFormElement).requestSubmit());
const contestar = (clip: string, texto: string) =>
  act(async () => pendientes.get(`/api/clips/${clip}/descripciones`)!({ datos: { versiones: [{ id: "V1", formato: "base", gancho: `Gancho de ${clip}`, descripcion: texto }], hashtags: [] }, error: null }));

describe("F7-38 · descripciones que llegan tarde", () => {
  it("las del clip que sigue abierto se enseñan, como siempre", async () => {
    await pintar("A");
    await pedir();
    await contestar("A", "Texto del clip A");
    expect(caja.textContent).toContain("Texto del clip A");
  });

  it("si cambias de clip antes de que lleguen, no salen bajo el clip nuevo", async () => {
    await pintar("A");
    await pedir();
    await pintar("B"); // se abre otro clip mientras Claude escribe las del A
    await contestar("A", "Texto del clip A");
    expect(caja.textContent).not.toContain("Texto del clip A");
    expect(caja.textContent).not.toContain("Gancho de A");
  });

  it("y un error de las del clip anterior tampoco sale bajo el nuevo; el botón vuelve a estar listo", async () => {
    await pintar("A");
    await pedir();
    await pintar("B");
    await act(async () => pendientes.get("/api/clips/A/descripciones")!({ datos: null, error: { codigo: "claude_fallo", mensaje: "Claude falló con el clip A" } }));
    expect(caja.textContent).not.toContain("Claude falló con el clip A");
    expect((caja.querySelector("form button") as HTMLButtonElement).disabled).toBe(false);
  });
});
