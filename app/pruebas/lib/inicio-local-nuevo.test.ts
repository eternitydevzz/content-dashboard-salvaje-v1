// @vitest-environment jsdom
// Inicio local nuevo (diseño 2026-12-19-mejoras-plataforma, tanda 1): trabajo en curso con el vídeo y enlace (y refresco cada
// 5 s), avisos de contenido con enlace, «Toca publicar», «Objetivos de hoy» por cuenta y «Más datos» plegado.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir } from "@/i18n/textos";

const ROUTER = { push: () => undefined, replace: () => undefined };
vi.mock("next/navigation", () => ({ useRouter: () => ROUTER, usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Inicio, InicioVista, resumenInicio } = await import("@/componentes/Inicio");
type DatosInicio = Parameters<typeof resumenInicio>[0];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);
const AHORA = new Date("2026-12-19T15:00:00");
const hoyIso = (h: number) => new Date(2026, 11, 19, h, 0).toISOString();

function datos(parcial: Partial<DatosInicio> = {}): DatosInicio {
  return {
    brutos: [{ id: "B1", nombre: "entrevista.mp4", creado_en: "2026-12-18T10:00:00Z" }],
    clips: [{ id: "K1", estado: "con_versiones", bruto_id: "B1" }],
    publicaciones: [
      { id: "P1", estado: "publicada", tipo: "trial", cuenta_social_id: "CA", publicada_en: hoyIso(9) },
      { id: "P2", estado: "publicada", tipo: "trial", cuenta_social_id: "CB", publicada_en: hoyIso(10) },
    ],
    metricas: [],
    trabajos: [{ id: "T1", tipo: "reelkit", estado: "en_curso", progreso: 0.5, dominio: { clip_id: "K1", estilo_id: "S1" } }],
    competencia: [{ id: "R1", usuario: "rival" }],
    conexiones: [{ servicio: "claude", configurada: true }],
    cuentas: [
      { id: "CA", usuario: "cuenta.a", meta_reels_dia: null, meta_trials_dia: 3 },
      { id: "CB", usuario: "cuenta.b", meta_reels_dia: null, meta_trials_dia: 1 },
    ],
    versiones_listas: { CA: 4, CB: 4 },
    galeria: [{ id: "B1", nombre: "entrevista.mp4", creado_en: "2026-12-18T10:00:00Z", clips: [{ id: "K2", estado: "editado", ediciones: 2 }] }],
    metas: { vistas: null, interacciones: null, engagement: null, publicadas: null },
    ...parcial,
  };
}

function pintar(d: DatosInicio): Document {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(InicioVista, { resumen: resumenInicio(d, AHORA) })));
  return new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Inicio local nuevo", () => {
  it("el trabajo en curso dice de qué vídeo es y lleva a él", () => {
    const d = pintar(datos());
    const enlace = d.querySelector('section[aria-labelledby="inicio-marcha"] li a')!;
    expect(enlace.textContent).toBe(ES("ini.hoy_trabajo_de", { trabajo: ES("f6.trabajo_reelkit"), video: "entrevista.mp4" }));
    expect(enlace.getAttribute("href")).toBe("/versiones?clip=K1");
    expect(d.querySelector('[role="progressbar"]')?.getAttribute("aria-label")).toBe(enlace.textContent);
  });

  it("avisos de contenido con enlace al clip", () => {
    const a = [...pintar(datos()).querySelectorAll("a")].find((x) => x.textContent === ES("ini.hoy_aviso_ediciones", { video: "entrevista.mp4", n: 2 }));
    expect(a?.getAttribute("href")).toBe("/versiones?clip=K2");
  });

  it("orden (D.7): el cartel, el camino, Objetivos de hoy, lo que está en marcha, lo pendiente y Más datos (plegado)", () => {
    const d = pintar(datos());
    const orden = [...d.querySelectorAll("section[aria-labelledby], details.mas-datos")].map((s) => s.getAttribute("aria-labelledby") ?? "mas-datos");
    expect(orden.slice(0, 6)).toEqual(["inicio-hoy", "inicio-camino", "inicio-objetivos", "inicio-marcha", "inicio-toca", "mas-datos"]);
    // Un solo botón azul en toda la pantalla: el del cartel.
    expect(d.querySelectorAll(".btn-primario")).toHaveLength(1);
    expect(d.querySelectorAll(".cartel .btn")).toHaveLength(1);
    expect(d.querySelector("details.mas-datos")?.hasAttribute("open")).toBe(false);
    expect(d.querySelector('details.mas-datos [aria-labelledby="inicio-metas"]')).not.toBeNull();
  });

  it("Toca publicar: la cuenta con meta pendiente y versiones listas, con botón a /publicar?cuenta&tipo; la cumplida no sale", () => {
    const s = pintar(datos()).querySelector('section[aria-labelledby="inicio-toca"]')!;
    const filas = [...s.querySelectorAll("li")];
    expect(filas).toHaveLength(1);
    expect(filas[0].textContent).toContain(ES("ini.hoy_toca_fila", { usuario: "cuenta.a", cuantas: "2 Trial Reels", versiones: "4 versiones listas" }));
    expect(filas[0].querySelector("a")?.getAttribute("href")).toBe("/publicar?cuenta=CA&tipo=trial");
    // Con metas, el paso «Publica n clips…» lo sustituye este bloque.
    expect(pintar(datos()).body.textContent).not.toContain(ES("f6.paso_publicar_1", { n: 1 }));
  });

  it("todas las metas cumplidas: «Metas de hoy cumplidas»", () => {
    const d = pintar(datos({ cuentas: [{ id: "CB", usuario: "cuenta.b", meta_trials_dia: 1 }] }));
    expect(d.querySelector('section[aria-labelledby="inicio-objetivos"]')?.textContent).toContain(ES("ini.hoy_cumplidas"));
    expect(d.querySelector('section[aria-labelledby="inicio-toca"]')).toBeNull();
  });

  it("Objetivos de hoy: una fila por cuenta, tachada al cumplir, con desplegable de lo publicado y lo que falta", () => {
    const s = pintar(datos()).querySelector('section[aria-labelledby="inicio-objetivos"]')!;
    const [a, b] = [...s.querySelectorAll(":scope > ul > li")];
    expect(a.getAttribute("data-objetivo")).toBe("pendiente");
    expect(a.querySelector("summary")?.textContent).toContain("@cuenta.a · 1/3 Trial Reels");
    expect(a.querySelector("details div")?.textContent).toContain(ES("ini.hoy_obj_falta", { lista: "2 Trial Reels" }));
    expect(a.querySelectorAll("details div li")).toHaveLength(1);
    expect(b.getAttribute("data-objetivo")).toBe("cumplido");
    expect(b.querySelector("summary .line-through")?.textContent).toContain("@cuenta.b · 1/1 Trial Reels");
    expect(b.textContent).toContain(ES("ini.hoy_obj_nada_falta"));
  });

  it("sin metas: estado vacío con botón a /cuentas, y no sale «Toca publicar»", () => {
    const d = pintar(datos({ cuentas: [{ id: "CA", usuario: "cuenta.a" }] }));
    const s = d.querySelector('section[aria-labelledby="inicio-objetivos"]')!;
    expect(s.textContent).toContain(ES("ini.hoy_obj_vacio"));
    expect(s.querySelector("a")?.getAttribute("href")).toBe("/cuentas");
    expect(d.querySelector('section[aria-labelledby="inicio-toca"]')).toBeNull();
  });
});

describe("Inicio · el cartel y el camino (D.7)", () => {
  const clip = (id: string, estado: string, primera_frase: string | null = null) => ({ id, estado, ediciones: 0, primera_frase });
  const con = (clips: ReturnType<typeof clip>[], parcial: Partial<DatosInicio> = {}) =>
    resumenInicio(datos({ trabajos: [], cuentas: [], galeria: [{ id: "B1", nombre: "entrevista.mp4", creado_en: "2026-12-18T10:00:00Z", clips }], ...parcial }), AHORA);

  it("primero publicar, luego editar, luego lo ya editado y luego cortar; sin nada, todo al día", () => {
    const de = (r: ReturnType<typeof con>) => [r.cartel?.tipo, r.cartel?.href];
    expect(de(con([clip("K1", "sin_editar"), clip("K2", "versiones", "Sube el precio")]))).toEqual(["publicar", "/publicar?clip=K2"]);
    expect(de(con([clip("K3", "editado"), clip("K1", "sin_editar")]))).toEqual(["editar", "/versiones?clip=K1"]);
    expect(de(con([clip("K3", "editado")]))).toEqual(["editado", "/versiones?clip=K3"]);
    expect(de(con([]))).toEqual(["cortar", "/videos?bruto=B1"]);
    expect(de(con([clip("K4", "publicado")]))).toEqual(["al_dia", "/videos"]);
  });

  it("con metas, publica en la cuenta a la que le falta; con las metas cumplidas pasa a lo siguiente", () => {
    const clips = [clip("K1", "sin_editar"), clip("K2", "versiones")];
    expect(con(clips, { cuentas: datos().cuentas }).cartel?.href).toBe("/publicar?cuenta=CA&tipo=trial&clip=K2");
    expect(con(clips, { cuentas: [{ id: "CB", usuario: "cuenta.b", meta_trials_dia: 1 }] }).cartel?.tipo).toBe("editar");
  });

  it("si no se pudo leer un dato no inventa el cartel ni los números", () => {
    const r = con([], { galeria: null, publicaciones: null });
    expect(r.cartel).toBeNull();
    expect(r.camino).toEqual({ cortar: null, editar: null, publicar: null, programados: null, publicados: null });
  });

  it("el camino cuenta lo que espera en cada paso; lo que se está preparando no espera", () => {
    const pub = (id: string, estado: string, publicada_en: string | null, extra = {}) => ({ id, estado, publicada_en, ...extra });
    const r = con([clip("K1", "sin_editar"), clip("K2", "editado"), clip("K3", "versiones"), clip("K4", "editando")], {
      brutos: [{ id: "B1" }, { id: "B2" }, { id: "B3" }],
      trabajos: [{ id: "T1", tipo: "recortar", estado: "en_curso", progreso: 0.1, dominio: { bruto_id: "B3" } }],
      publicaciones: [
        pub("P1", "publicada", hoyIso(9)),
        pub("P2", "publicada", "2026-11-20T10:00:00Z"),
        pub("P3", "pendiente", "2026-12-21T10:00:00Z"),
        pub("P4", "pendiente", "2027-01-21T10:00:00Z"),
        pub("P5", "pendiente", "2026-12-21T10:00:00Z", { error: "dudosa" }),
      ],
    });
    expect(r.camino).toEqual({ cortar: 1, editar: 2, publicar: 1, programados: 1, publicados: 1 });
  });

  it("primer día: subir el primer vídeo y lo que falta por conectar, sin camino ni cifras a cero", () => {
    const d = pintar(datos({ brutos: [], clips: [], galeria: [], trabajos: [], cuentas: [], publicaciones: [], competencia: [] }));
    expect(d.querySelector(".cartel a")?.getAttribute("href")).toBe("/videos");
    expect(d.querySelector('[aria-labelledby="inicio-camino"]')).toBeNull();
    expect(d.querySelector('[aria-labelledby="inicio-objetivos"]')).toBeNull();
    const cosas = [...d.querySelectorAll('[aria-labelledby="inicio-listo"] li')];
    expect(cosas.map((li) => li.querySelector("a")?.getAttribute("href") ?? null)).toEqual([null, "/cuentas", "/competencia"]);
  });
});

describe("Inicio · refresco del trabajo en curso", () => {
  let raiz: Root | null = null;

  afterEach(async () => {
    if (raiz) await act(async () => raiz!.unmount());
    raiz = null;
  });

  it("con trabajos activos relee /api/trabajos cada 5 s; al acabar, relee todo Inicio y para", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    let llamadasTrabajos = 0;
    const json = (c: unknown) => new Response(JSON.stringify(c), { status: 200, headers: { "content-type": "application/json" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (entrada: RequestInfo | URL) => {
        const url = String(entrada);
        if (url === "/api/sesion") return json({ sesion_abierta: true });
        if (url === "/api/trabajos") {
          llamadasTrabajos++;
          const progreso = llamadasTrabajos === 1 ? 0.2 : 0.7;
          return json({ trabajos: [{ id: "T1", tipo: "recortar", estado: llamadasTrabajos >= 3 ? "hecho" : "en_curso", progreso, dominio: { bruto_id: "B1" } }] });
        }
        return json({});
      }),
    );
    const caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(Inicio))));
    for (let i = 0; i < 50 && !caja.textContent?.includes("20 %"); i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
    expect(caja.textContent).toContain("20 %");
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    for (let i = 0; i < 50 && !caja.textContent?.includes("70 %"); i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
    expect(caja.textContent).toContain("70 %");
    // Tercera lectura: ya no hay activos → relee todo (4.ª llamada) y deja de preguntar.
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    for (let i = 0; i < 50 && llamadasTrabajos < 4; i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
    expect(llamadasTrabajos).toBe(4);
    await act(async () => vi.advanceTimersByTimeAsync(15000));
    expect(llamadasTrabajos).toBe(4);
    caja.remove();
  });
});
