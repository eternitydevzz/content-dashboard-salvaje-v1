// @vitest-environment jsdom
// D.6 · Recorrido guiado: sale una vez a quien entra por primera vez, se relanza con el botón de ayuda, y nunca se queda colgado.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TEXTOS } from "@/i18n/textos";
import { PASOS_TUTORIAL, marcarTutorialVisto, tutorialVisto } from "@/lib/tutorial";

const nav = vi.hoisted(() => ({ ruta: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.ruta, useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {} }) }));
const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Cabecera, EVENTO_RECORRIDO } = await import("@/componentes/Cabecera");
const { Tutorial } = await import("@/componentes/Tutorial");
const { onboardingALaVista } = await import("@/componentes/OnboardingV2");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let caja: HTMLDivElement;
let sesion: Record<string, unknown>;
let onboarding: Record<string, unknown>;
/** Zonas que no se ven (sin tamaño), por selector. */
let ocultas: string[];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  nav.ruta = "/";
  sesion = { hay_cuenta: true, sesion_abierta: true, modo: "local", persona: { email: "a@b.c" } };
  onboarding = { mostrar: false, progreso: { plataforma: "mac", hechos: [], pospuesto: false }, pasos: [] };
  ocultas = [];
  // jsdom no mide: todo ocupa sitio salvo lo oculto.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return ocultas.some((s) => this.matches(s)) ? new DOMRect(0, 0, 0, 0) : new DOMRect(20, 20, 100, 40);
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL) => {
    const url = String(u);
    const c = url === "/api/sesion" ? sesion : url === "/api/central/formacion/onboarding" ? onboarding : url.startsWith("/api/marca") ? { nombre: "Ana", tiene_logo: false, color: null } : {};
    return new Response(JSON.stringify(c), { status: 200, headers: { "content-type": "application/json" } });
  }));
});
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  document.querySelectorAll(".capa").forEach((c) => c.remove());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const dormir = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));
async function espera(listo: () => unknown, que: string) {
  for (let i = 0; i < 200; i++) {
    if (listo()) return;
    await dormir(20);
  }
  throw new Error(`No llegó: ${que}`);
}
const globo = () => document.querySelector<HTMLElement>(".globo");
const paso = () => document.querySelector<HTMLElement>(".tour")?.dataset.paso ?? null;
const tecla = (key: string) => act(async () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const pulsar = (texto: string) => act(async () => [...globo()!.querySelectorAll("button")].find((b) => b.textContent === texto)!.click());

async function montar({ cartel = true } = {}) {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  const app = () => h(ProveedorIdioma, null, h(Cabecera, null, h("main", null, cartel && h("section", { className: "cartel" }))), h(Tutorial));
  await act(async () => raiz!.render(app()));
  return () => act(async () => raiz!.render(app()));
}

describe("los 8 pasos", () => {
  it("están en el orden de la maqueta, con título y texto en los dos idiomas", () => {
    expect(PASOS_TUTORIAL.map((p) => p.id)).toEqual(["inicio", "menu", "videos", "editar", "publicar", "calendario", "ajustes", "ayuda"]);
    for (const p of PASOS_TUTORIAL) for (const i of ["es", "en"] as const) for (const c of [p.titulo, p.texto]) expect(TEXTOS[i][c]?.trim(), `${i} ${c}`).toBeTruthy();
    for (const p of PASOS_TUTORIAL) expect(TEXTOS.en[p.texto]).not.toBe(TEXTOS.es[p.texto]);
  });
  it("tutorialVisto y marcarTutorialVisto usan «mclips_tutorial» y no lanzan sin almacén", () => {
    expect(tutorialVisto(localStorage)).toBe(false);
    marcarTutorialVisto(localStorage);
    expect(localStorage.getItem("mclips_tutorial")).not.toBeNull();
    expect(tutorialVisto(localStorage)).toBe(true);
    expect(tutorialVisto(null)).toBe(true);
    const roto = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } };
    expect(tutorialVisto(roto)).toBe(true);
    expect(() => marcarTutorialVisto(roto)).not.toThrow();
  });
});

describe("recorrido", () => {
  it("persona nueva: sale solo, recorre los 8 pasos con Siguiente, flecha y Enter, y no vuelve a salir", async () => {
    await montar();
    await espera(globo, "el globo");
    expect(paso()).toBe("inicio");
    expect(globo()!.getAttribute("role")).toBe("dialog");
    expect(document.getElementById(globo()!.getAttribute("aria-labelledby")!)!.textContent).toBe("Empieza siempre aquí");
    expect(document.activeElement?.textContent).toBe("Siguiente");
    expect(onboardingALaVista()).toBe(true); // el aviso de la meta espera
    await pulsar("Siguiente");
    expect(paso()).toBe("menu");
    await tecla("ArrowRight");
    expect(paso()).toBe("videos");
    await tecla("ArrowLeft");
    expect(paso()).toBe("menu");
    await act(async () => (document.activeElement as HTMLElement).blur());
    await tecla("Enter");
    const vistos = [paso()];
    for (let i = 0; i < 5; i++) {
      await tecla("ArrowRight");
      vistos.push(paso());
    }
    expect(vistos).toEqual(["videos", "editar", "publicar", "calendario", "ajustes", "ayuda"]);
    expect(globo()!.querySelectorAll(".puntos .si")).toHaveLength(8);
    await pulsar("Empezar");
    expect(globo()).toBeNull();
    expect(onboardingALaVista()).toBe(false);
    expect(tutorialVisto(localStorage)).toBe(true);
    await act(async () => raiz!.unmount());
    raiz = null;
    await montar();
    await dormir(700);
    expect(globo()).toBeNull();
  });

  it("Escape y «Saltar» lo cierran y lo dan por visto", async () => {
    await montar();
    await espera(globo, "el globo");
    await tecla("Escape");
    expect(globo()).toBeNull();
    expect(tutorialVisto(localStorage)).toBe(true);
    await act(async () => void window.dispatchEvent(new Event(EVENTO_RECORRIDO)));
    await pulsar("Saltar");
    expect(globo()).toBeNull();
  });

  it("ya visto, el botón de ayuda de la cabecera lo relanza", async () => {
    marcarTutorialVisto(localStorage);
    await montar();
    await espera(() => caja.querySelector(".boton-ayuda"), "el botón de ayuda");
    expect(document.documentElement.hasAttribute("data-recorrido")).toBe(true);
    expect(globo()).toBeNull();
    await act(async () => caja.querySelector<HTMLElement>(".boton-ayuda")!.click());
    expect(paso()).toBe("inicio");
  });

  it("salta lo que no está en la página o no se ve, y si desaparece a mitad, sigue", async () => {
    ocultas = ['a[href="/estilos"]'];
    await montar({ cartel: false });
    await espera(globo, "el globo sin cartel");
    expect(paso()).toBe("menu");
    expect(globo()!.textContent).toContain("1 de 6");
    ocultas.push('a[href="/videos"]', 'a[href="/publicar"]');
    await tecla("ArrowRight");
    expect(paso()).toBe("calendario");
    ocultas.push("a", "button", ".nav");
    await tecla("ArrowRight");
    expect(globo()).toBeNull();
  });

  it("sin ninguna zona a la vista no sale ni se queda colgado", async () => {
    ocultas = ["*"];
    await montar();
    await dormir(700);
    expect(document.querySelector(".tour")).toBeNull();
    await act(async () => void window.dispatchEvent(new Event(EVENTO_RECORRIDO)));
    expect(document.querySelector(".tour")).toBeNull();
  });

  it("no sale en la entrada, ni sin sesión", async () => {
    nav.ruta = "/bienvenida";
    const otraVez = await montar();
    await dormir(700);
    expect(globo()).toBeNull();
    sesion = { hay_cuenta: true, sesion_abierta: false, modo: "local" };
    nav.ruta = "/";
    await otraVez();
    await dormir(700);
    expect(globo()).toBeNull();
    expect(tutorialVisto(localStorage)).toBe(false);
  });

  it("en el central espera a que se cierre el onboarding", async () => {
    sesion = { ...sesion, modo: "central", rol: "usuario" };
    onboarding = { ...onboarding, mostrar: true };
    await montar();
    await espera(() => document.querySelector("#onb-v2-titulo"), "el onboarding");
    await dormir(700);
    expect(globo()).toBeNull();
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((b) => b.textContent === TEXTOS.es["v2.f9.onb_luego"])!.click());
    await espera(globo, "el globo tras el onboarding");
    expect(paso()).toBe("inicio");
  });
});
