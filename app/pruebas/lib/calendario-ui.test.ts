// @vitest-environment jsdom
// D.2 · Calendario en pantalla: mes y semana, cuentas con su color, estados, «+N más», ficha, vacío y fallos.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir } from "@/i18n/textos";
import { colorDeCuenta } from "@/lib/calendario";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/calendario", useRouter: () => ({ push: () => undefined }) }));
const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { CalCalendario } = await import("@/componentes/CalCalendario");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);
const AHORA = new Date(2026, 11, 9, 10, 0); // miércoles 9 de diciembre de 2026

let raiz: Root | null = null;
let caja: HTMLDivElement;
type Llamada = { url: URL; metodo: string; cuerpo: unknown };
let llamadas: Llamada[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AHORA);
});
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  llamadas = [];
});

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 100; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}\n${caja.innerHTML}`);
}

type Pub = { id: string; estado: string; publicada_en: string | null; cuenta_social_id: string; [k: string]: unknown };
const pub = (id: string, cuando: Date, extra: Partial<Pub> = {}): Pub => ({
  id, estado: "publicada", tipo: "normal", version_id: "V", carrusel_id: null, cuenta_social_id: "A1", publicada_en: cuando.toISOString(), creado_en: "2026-12-01T00:00:00Z", url: null, gancho: `Gancho ${id}`, retirada_en: null, error: null, reintentable: false, ...extra,
});

async function pintar(publicaciones: Pub[], o: { responder?: (l: Llamada) => Response | undefined } = {}) {
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const l = { url: new URL(String(entrada), "http://x"), metodo: init?.method ?? "GET", cuerpo: init?.body ? JSON.parse(String(init.body)) : null };
    llamadas.push(l);
    const propia = o.responder?.(l);
    if (propia) return propia;
    if (l.url.pathname === "/api/cuentas") return json({ cuentas: [{ id: "A1", usuario: "uno", red: "instagram", estado: "activa" }, { id: "A2", usuario: "dos", red: "tiktok", estado: "activa" }] });
    if (l.url.pathname === "/api/publicaciones") {
      const [desde, hasta] = [l.url.searchParams.get("desde")!, l.url.searchParams.get("hasta")!].map(Date.parse);
      return json({ publicaciones: publicaciones.filter((p) => { const t = Date.parse(p.publicada_en ?? (p.creado_en as string)); return t >= desde && t < hasta; }), siguiente: null });
    }
    return json({ error: { codigo: "no_encontrado", mensaje: l.url.pathname } }, 404);
  }));
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CalCalendario))));
}
const listo = () => esperar(() => caja.querySelector("[data-dia]"), "el calendario");
const dia = (k: string) => caja.querySelector<HTMLElement>(`[data-dia="${k}"]`)!;
const ids = () => [...caja.querySelectorAll("[data-publicacion]")].map((e) => e.getAttribute("data-publicacion"));
const boton = (texto: string, donde: ParentNode = document) => [...donde.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto || b.getAttribute("aria-label") === texto) ?? null;
const pulsar = async (b: Element | null) => {
  expect(b).not.toBeNull();
  await act(async () => (b as HTMLElement).click());
};

describe("Calendario · ver", () => {
  it("cada publicación sale en su día con su hora, su gancho y su estado; hoy va marcado", async () => {
    await pintar([
      pub("P1", new Date(2026, 11, 9, 23, 30)),
      pub("P2", new Date(2026, 11, 12, 18, 0), { estado: "pendiente" }),
      pub("P3", new Date(2026, 11, 3, 9, 5), { estado: "fallida" }),
    ]);
    await listo();
    expect(dia("2026-12-09").textContent).toContain("23:30");
    expect(dia("2026-12-09").textContent).toContain("Gancho P1");
    expect(dia("2026-12-09").textContent).toContain(ES("c.pub_estado_publicada"));
    expect(dia("2026-12-09").getAttribute("aria-current")).toBe("date");
    expect(dia("2026-12-12").textContent).toContain(ES("cal.estado_programada"));
    expect(dia("2026-12-03").textContent).toContain(ES("c.pub_estado_fallida"));
    expect(caja.textContent).toContain("diciembre de 2026");
  });

  it("«Todas» enseña todas con el color de su cuenta; una cuenta, solo las suyas", async () => {
    await pintar([pub("P1", new Date(2026, 11, 9, 9)), pub("P2", new Date(2026, 11, 9, 11), { cuenta_social_id: "A2" })]);
    await listo();
    expect(ids()).toEqual(["P1", "P2"]);
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
    const color = (id: string) => caja.querySelector<HTMLElement>(`[data-publicacion=${id}] time`)!.style.background;
    expect([color("P1"), color("P2")]).toEqual([rgb(colorDeCuenta(0)), rgb(colorDeCuenta(1))]);
    expect(boton("@dos")!.querySelector("i")!.style.background).toBe(color("P2")); // la leyenda
    await pulsar(boton("@dos"));
    expect(ids()).toEqual(["P2"]);
    await pulsar(boton(ES("cal.todas")));
    expect(ids()).toEqual(["P1", "P2"]);
  });

  it("un día con 12 no se desborda: las primeras y «+9 más», que las abre", async () => {
    await pintar(Array.from({ length: 12 }, (_, i) => pub(`P${i}`, new Date(2026, 11, 9, 8 + i))));
    await listo();
    expect(ids()).toEqual(["P0", "P1", "P2"]);
    await pulsar(boton(ES("cal.mas", { n: 9 })));
    expect(ids()).toHaveLength(12);
  });

  it("las de una cuenta que ya no está siguen saliendo, con «cuenta quitada»", async () => {
    await pintar([pub("P1", new Date(2026, 11, 9, 9), { cuenta_social_id: "VIEJA" })]);
    await listo();
    expect(dia("2026-12-09").textContent).toContain(ES("cal.cuenta_quitada"));
  });

  it("un mes sin publicaciones lo dice y ofrece crear", async () => {
    await pintar([]);
    await listo();
    expect(caja.textContent).toContain(ES("cal.vacio_mes"));
    expect([...caja.querySelectorAll("a")].find((a) => a.textContent === ES("cal.crear"))!.getAttribute("href")).toBe("/publicar");
  });

  it("mes anterior, siguiente y «Hoy»; la vista de semana enseña sus 7 días y pide solo esas fechas", async () => {
    await pintar([pub("E1", new Date(2027, 0, 20, 9))]);
    await listo();
    await pulsar(boton(ES("cal.mes_siguiente")));
    await esperar(() => ids().includes("E1"), "enero");
    expect(caja.textContent).toContain("enero de 2027");
    await pulsar(boton(ES("cal.hoy")));
    await pulsar(boton(ES("cal.semana")));
    await listo();
    expect([...caja.querySelectorAll("[data-dia]")].map((d) => d.getAttribute("data-dia"))).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    const q = llamadas.filter((l) => l.url.pathname === "/api/publicaciones").at(-1)!.url.searchParams;
    expect([q.get("desde"), q.get("hasta")]).toEqual([new Date(2026, 11, 7).toISOString(), new Date(2026, 11, 14).toISOString()]);
    await pulsar(boton(ES("cal.semana_anterior")));
    await esperar(() => caja.querySelector('[data-dia="2026-11-30"]'), "la semana anterior");
  });

  it("la lista va por páginas: sigue `siguiente` hasta el final", async () => {
    await pintar([], { responder: (l) => (l.url.pathname !== "/api/publicaciones" ? undefined : l.url.searchParams.get("antes") === "P2" ? json({ publicaciones: [pub("P1", new Date(2026, 11, 8, 9))], siguiente: null }) : json({ publicaciones: [pub("P2", new Date(2026, 11, 9, 9))], siguiente: "P2" })) });
    await listo();
    expect(ids()).toEqual(["P1", "P2"]);
  });

  it("la ficha dice cuenta, hora, estado y enlace; Escape la cierra", async () => {
    await pintar([pub("P1", new Date(2026, 11, 9, 9, 15), { url: "https://www.instagram.com/reel/x/" })]);
    await listo();
    await pulsar(caja.querySelector("[data-publicacion=P1]"));
    const ficha = document.querySelector("[role=dialog]")!;
    expect(ficha.textContent).toContain("@uno");
    expect(ficha.textContent).toContain("9:15");
    expect(ficha.textContent).toContain(ES("c.pub_estado_publicada"));
    expect(ficha.querySelector("a")!.getAttribute("href")).toBe("https://www.instagram.com/reel/x/");
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("mientras carga lo dice; si falla, avisa y «Reintentar» vuelve a leer", async () => {
    let falla = true;
    await pintar([pub("P1", new Date(2026, 11, 9, 9))], { responder: (l) => (falla && l.url.pathname === "/api/publicaciones" ? json({ error: { codigo: "x", mensaje: "x" } }, 500) : undefined) });
    await esperar(() => caja.querySelector("[role=alert]"), "el aviso");
    falla = false;
    await pulsar(boton(ES("app.reintentar")));
    await listo();
    expect(ids()).toEqual(["P1"]);
  });
});

describe("Calendario · crear (D.3)", () => {
  it("el «+» de un día lleva a Publicar con la fecha y la cuenta elegida; un día pasado no lo tiene", async () => {
    await pintar([]);
    await listo();
    const mas = (k: string) => dia(k).querySelector("a");
    expect(mas("2026-12-12")!.getAttribute("href")).toBe("/publicar?fecha=2026-12-12T09%3A00");
    expect(mas("2026-12-12")!.getAttribute("aria-label")).toContain("12");
    expect(mas("2026-12-09")!.getAttribute("href")).toBe("/publicar?fecha=2026-12-09T11%3A00");
    expect(mas("2026-12-08")).toBeNull();
    await pulsar(boton("@dos"));
    expect(mas("2026-12-12")!.getAttribute("href")).toBe("/publicar?fecha=2026-12-12T09%3A00&cuenta=A2");
  });
});

describe("Calendario · mover una programada (D.4)", () => {
  const programada = () => pub("P1", new Date(2026, 11, 12, 18, 0), { estado: "pendiente" });
  const cambios = () => llamadas.filter((l) => l.metodo !== "GET");
  const dialogo = () => document.querySelector("[role=dialog]")!;
  const texto = (d: Date) => d.toLocaleString("es-ES", { dateStyle: "full", timeStyle: "short" });
  const abrir = () => pulsar(caja.querySelector("[data-publicacion=P1]"));
  async function proponer(valor: string) {
    const campo = dialogo().querySelector<HTMLInputElement>("input[type=datetime-local]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, valor);
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await pulsar(boton(ES("cal.cambiar"), dialogo()));
  }
  async function arrastrar(a: string) {
    const datos = new Map<string, string>();
    const suceso = (tipo: string) => Object.assign(new Event(tipo, { bubbles: true, cancelable: true }), { dataTransfer: { setData: (k: string, v: string) => datos.set(k, v), getData: (k: string) => datos.get(k) ?? "" } });
    let admite = false;
    await act(async () => {
      caja.querySelector("[data-publicacion=P1]")!.dispatchEvent(suceso("dragstart"));
      admite = !dia(a).dispatchEvent(suceso("dragover"));
      if (admite) dia(a).dispatchEvent(suceso("drop"));
    });
    return admite;
  }

  it("desde la ficha: pide confirmar «Pasar de X a Y» y solo entonces envía UN cambio, con la hora que se veía; luego recarga", async () => {
    const p = programada();
    await pintar([p], { responder: (l) => {
      if (l.metodo !== "PATCH") return undefined;
      p.publicada_en = (l.cuerpo as { programada_para: string }).programada_para;
      return json({ publicacion: p, avisos: ["Ojo: 40 minutos"], avisos_en: ["Mind: 40 minutes"] });
    } });
    await listo();
    await abrir();
    await proponer("2026-12-15T09:30");
    expect(dialogo().textContent).toContain(ES("cal.pasar", { de: texto(new Date(2026, 11, 12, 18)), a: texto(new Date(2026, 11, 15, 9, 30)) }));
    expect(cambios()).toEqual([]);
    await pulsar(boton(ES("cal.confirmar"), dialogo()));
    await esperar(() => caja.querySelector('[data-dia="2026-12-15"] [data-publicacion=P1]'), "la publicación en su día nuevo");
    expect(cambios().map((l) => [l.metodo, l.url.pathname, l.cuerpo])).toEqual([["PATCH", "/api/publicaciones/P1", { programada_para: new Date(2026, 11, 15, 9, 30).toISOString(), antes: new Date(2026, 11, 12, 18).toISOString() }]]);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(caja.querySelector("[role=status]")!.textContent).toContain("Ojo: 40 minutos");
  });

  it("«Cancelar» no envía nada", async () => {
    await pintar([programada()]);
    await listo();
    await abrir();
    await proponer("2026-12-15T09:30");
    await pulsar(boton(ES("cal.no_cambiar"), dialogo()));
    expect(dialogo().querySelector("input[type=datetime-local]")).not.toBeNull();
    expect(cambios()).toEqual([]);
  });

  it("arrastrar a otro día propone la misma hora y pide confirmar; a un día pasado no se puede soltar", async () => {
    await pintar([programada()]);
    await listo();
    expect(await arrastrar("2026-12-08")).toBe(false);
    expect(await arrastrar("2026-12-20")).toBe(true);
    expect(dialogo().textContent).toContain(ES("cal.pasar", { de: texto(new Date(2026, 11, 12, 18)), a: texto(new Date(2026, 11, 20, 18)) }));
    expect(cambios()).toEqual([]);
  });

  it("si falla, se queda donde estaba y se ve el motivo", async () => {
    await pintar([programada()], { responder: (l) => (l.metodo === "PATCH" ? json({ error: { codigo: "no_movida", mensaje: "Zernio no la ha cambiado: motivo" } }, 502) : undefined) });
    await listo();
    await abrir();
    await proponer("2026-12-15T09:30");
    await pulsar(boton(ES("cal.confirmar"), dialogo()));
    await esperar(() => dialogo().querySelector("[role=alert]"), "el motivo");
    expect(dialogo().querySelector("[role=alert]")!.textContent).toContain("motivo");
    expect(dia("2026-12-12").querySelector("[data-publicacion=P1]")).not.toBeNull();
    expect(cambios()).toHaveLength(1);
  });

  it("si otra persona ya la movió: avisa, recarga y no lo vuelve a enviar", async () => {
    const p = programada();
    await pintar([p], { responder: (l) => {
      if (l.metodo !== "PATCH") return undefined;
      p.publicada_en = new Date(2026, 11, 18, 12).toISOString();
      return json({ error: { codigo: "ya_movida", mensaje: "Ya se había movido" } }, 409);
    } });
    await listo();
    await abrir();
    await proponer("2026-12-15T09:30");
    await pulsar(boton(ES("cal.confirmar"), dialogo()));
    await esperar(() => caja.querySelector('[data-dia="2026-12-18"] [data-publicacion=P1]'), "su día de verdad");
    expect(caja.querySelector("[role=alert]")!.textContent).toContain("Ya se había movido");
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(cambios()).toHaveLength(1);
  });

  it("una publicada, una programada cuya hora ya pasó o la de una cuenta quitada no se pueden mover", async () => {
    await pintar([pub("P1", new Date(2026, 11, 8, 9)), pub("P2", new Date(2026, 11, 9, 9), { estado: "pendiente" }), pub("P3", new Date(2026, 11, 12, 9), { estado: "pendiente", cuenta_social_id: "VIEJA" })]);
    await listo();
    for (const id of ["P1", "P2", "P3"]) {
      const b = caja.querySelector(`[data-publicacion=${id}]`)!;
      expect(b.getAttribute("draggable"), id).not.toBe("true");
      await pulsar(b);
      expect(dialogo().querySelector("input"), id).toBeNull();
      await pulsar(boton(ES("cal.cerrar"), dialogo()));
    }
  });
});
