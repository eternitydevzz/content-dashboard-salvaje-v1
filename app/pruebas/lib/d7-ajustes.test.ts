// @vitest-environment jsdom
// D.7 · Ajustes es la puerta a Cuentas, Mi marca, Este ordenador y Actividad: el índice las abre con un clic, según el rol.
import { afterEach, expect, it, vi } from "vitest";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => ({ usePathname: () => "/ajustes", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {} }) }));
const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { GAjustes, temaDeAncla } = await import("@/componentes/GAjustes");
const { temasDe } = await import("@/componentes/MarcoAjustes");
const { EVENTO_RECORRIDO } = await import("@/componentes/Cabecera");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root;
let caja: HTMLDivElement;
afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});
async function montar(ancla = "") {
  window.history.replaceState(null, "", `/ajustes${ancla}`);
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL) => (String(u) === "/api/sesion" ? Response.json({ modo: "local", sesion_abierta: true }) : Response.json({ error: { codigo: "x", mensaje: "x" } }, { status: 500 }))));
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz.render(h(ProveedorIdioma, null, h(GAjustes))));
  await act(async () => new Promise((r) => setTimeout(r, 20)));
}
const aLaVista = () => [...caja.querySelectorAll<HTMLElement>("[data-tema-ajustes]")].filter((e) => !e.hidden).map((e) => e.dataset.temaAjustes);

it("el índice lleva a los 7 temas, y elegir uno de Ajustes lo abre sin salir", async () => {
  await montar();
  const enlaces = [...caja.querySelectorAll<HTMLAnchorElement>(".aj-nav a")];
  expect(enlaces.map((a) => a.getAttribute("href"))).toEqual(["/ajustes", "/cuentas", "/marca", "/ajustes#reglas", "/ajustes#perfil", "/sistema", "/logs"]);
  expect(aLaVista()).toEqual(["conexiones"]);
  enlaces[3].addEventListener("click", (e) => e.preventDefault());
  await act(async () => enlaces[3].click());
  expect(aLaVista()).toEqual(["reglas"]);
  expect(enlaces[3].getAttribute("aria-current")).toBe("page");
});

it("los enlaces antiguos abren su tema, también si la dirección cambia después", async () => {
  expect(["", "#reglas", "#perfil", "#contrasena", "#mi-perfil"].map(temaDeAncla)).toEqual(["conexiones", "reglas", "perfil", "perfil", "perfil"]);
  await montar("#contrasena");
  expect(aLaVista()).toEqual(["perfil"]);
  window.history.replaceState(null, "", "#reglas");
  await act(async () => void window.dispatchEvent(new Event("hashchange")));
  expect(aLaVista()).toEqual(["reglas"]);
});

it("«Repetir el recorrido» lo pide con el mismo aviso que el botón de ayuda", async () => {
  await montar("#perfil");
  const oido = vi.fn();
  window.addEventListener(EVENTO_RECORRIDO, oido);
  await act(async () => [...caja.querySelectorAll("button")].find((b) => b.textContent === "Repetir el recorrido")!.click());
  window.removeEventListener(EVENTO_RECORRIDO, oido);
  expect(oido).toHaveBeenCalledTimes(1);
});

it("con rol, solo salen las pantallas que ese rol puede abrir", async () => {
  await montar();
  expect(temasDe(null)).toHaveLength(7);
  expect(temasDe("superadmin")).toHaveLength(7);
  expect(temasDe("admin")).not.toContain("sistema");
  expect(temasDe("director")).toEqual(["conexiones", "cuentas", "marca", "reglas", "perfil"]);
  expect(temasDe("clipper")).toEqual(["conexiones", "cuentas", "reglas", "perfil"]);
});
