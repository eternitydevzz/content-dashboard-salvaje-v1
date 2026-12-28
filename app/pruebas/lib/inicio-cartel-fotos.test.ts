// 28-dic (Cristian): el cartel de Inicio enseñaba una caja gris vacía (un clip sin foto) y un título con el nombre del archivo.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Upload } from "lucide-react";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { Cartel, CartelVista, sinExtension, type CartelInicio } from "@/componentes/Inicio";
import { traducir } from "@/i18n/textos";

const pintar = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));
const base = { titulo: "T", texto: "x", boton: "b", href: "/videos", icono: Upload };
const cartel = (c: Partial<CartelInicio>): CartelInicio => ({ tipo: "editar", href: "/versiones?clip=c1", frase: null, bruto: { nombre: "version-simulada.mp4", creado_en: "2026-12-28T08:00:00Z" }, toca: null, fotos: [], ...c });

describe("el cartel de Inicio", () => {
  it("sin ninguna foto no pinta el hueco de las fotos (antes: cajas grises vacías)", () => {
    expect(pintar(createElement(Cartel, { ...base, fotos: [] }))).not.toContain("abanico");
    expect(pintar(createElement(Cartel, { ...base, fotos: [null, null, null] }))).not.toContain("abanico");
  });

  it("con fotos, las pinta", () => {
    const h = pintar(createElement(Cartel, { ...base, fotos: ["/api/clips/c1/poster"] }));
    expect(h).toContain("abanico");
    expect(h).toContain('src="/api/clips/c1/poster"');
  });

  it("un clip sin frase: el título no lleva el nombre del archivo; el vídeo sale abajo, sin extensión", () => {
    for (const tipo of ["editar", "editado"] as const) {
      const h = pintar(createElement(CartelVista, { cartel: cartel({ tipo }) }));
      const h2 = /<h2[^>]*>([^<]*)<\/h2>/.exec(h)![1];
      expect(h2).toBe(traducir("es", `d7.inicio.${tipo}_titulo_sin`));
      expect(h2).not.toContain("version-simulada");
      expect(h).not.toContain(".mp4");
      expect(h).toContain(traducir("es", "d7.inicio.de_video", { video: "version-simulada" }));
    }
  });

  it("un clip con frase: el título es su frase, como antes", () => {
    const h = pintar(createElement(CartelVista, { cartel: cartel({ frase: "Nadie compra por tu logo" }) }));
    expect(h).toContain(traducir("es", "d7.inicio.editar_titulo", { clip: "«Nadie compra por tu logo»" }));
  });

  it("sinExtension quita solo la extensión del archivo", () => {
    expect(sinExtension("version-simulada.mp4")).toBe("version-simulada");
    expect(sinExtension("Reunión 12.5 final.MOV")).toBe("Reunión 12.5 final");
    expect(sinExtension("sin punto")).toBe("sin punto");
    expect(sinExtension("v1.2")).toBe("v1.2");
  });
});
