// Las tablas de Logs: Actividad y Errores, sin columnas de más (ni Rol ni Cliente).
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";
import type { Actividad } from "@/contratos/tipos";

vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/logs", useRouter: () => ({ push: () => undefined }) }));

import { ListaActividad, ListaErrores } from "@/componentes/Logs";

const T = "2026-12-15T10:00:00Z";

describe("Logs: columnas", () => {
  it("la tabla de actividad va sin Rol ni Cliente", () => {
    const a: Actividad = { id: "01A1", marca_id: "m", quien: "persona", tipo: "publicacion.publicar", donde: "POST /api/publicaciones", resultado: "ok", nota: null, creado_en: T, actualizado_en: T, eliminado_en: null };
    const html = renderToStaticMarkup(createElement(ListaActividad, { datos: [a] }));
    expect(html).toContain("POST /api/publicaciones");
    expect(html).not.toContain(">Rol<");
    expect(html).not.toContain(">Cliente<");
  });

  it("Errores va sin Quién ni Rol", () => {
    const e = { id: "01E1", marca_id: "m", sitio: "s", texto: "t", codigo: null, veces: 2, primero_en: T, ultimo_en: T, arreglado_en: null, arreglado_por: null, creado_en: T, actualizado_en: T, eliminado_en: null };
    const html = renderToStaticMarkup(createElement(ListaErrores, { datos: [e], marcando: null, onMarcar: () => undefined }));
    expect(html).not.toContain(">Rol<");
    expect(html).not.toContain(">Quién<");
  });
});
