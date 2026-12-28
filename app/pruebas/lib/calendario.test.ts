// D.2 · Calendario: la parte sin pantalla (semanas, días en hora local, colores por cuenta).
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { aEntrada, clave, colorDeCuenta, diasDeLaSemana, enlaceCrear, fechaDeEnlace, porDia, semanasDelMes, type EntradaCalendario } from "@/lib/calendario";
import type { PublicacionLista } from "@/lib/publicaciones";
import { menuDe, enlacesDe, fueraDelRol } from "@/componentes/navegacion-v2";
import { SUELTOS } from "@/componentes/navegacion";
import { ROLES } from "@/lib/central/tipos";

const zona = process.env.TZ;
afterEach(() => {
  process.env.TZ = zona;
});
const entrada = (id: string, cuando: string): EntradaCalendario => ({ id, cuando, estado: "publicada", tipo: "normal", cuenta_social_id: "A1", gancho: null, url: null });

describe("semanas del mes y de la semana", () => {
  it("febrero de 2027: 4 semanas justas, del lunes 1 al domingo 28", () => {
    const s = semanasDelMes(2027, 1);
    expect(s).toHaveLength(4);
    expect(s.every((x) => x.length === 7)).toBe(true);
    expect(clave(s[0][0])).toBe("2027-02-01");
    expect(clave(s[3][6])).toBe("2027-02-28");
  });
  it("diciembre de 2026 empieza en martes: su primera semana trae el lunes 30 de noviembre", () => {
    const s = semanasDelMes(2026, 11);
    expect(clave(s[0][0])).toBe("2026-11-30");
    expect(clave(s[0][1])).toBe("2026-12-01");
    expect(clave(s.at(-1)![6])).toBe("2027-01-03");
  });
  it("la semana de un domingo va del lunes anterior a ese domingo", () => {
    expect(diasDeLaSemana(new Date(2027, 1, 28, 23, 30)).map(clave)).toEqual(["2027-02-22", "2027-02-23", "2027-02-24", "2027-02-25", "2027-02-26", "2027-02-27", "2027-02-28"]);
  });
});

describe("porDia", () => {
  it("una de las 23:30 queda en su día local, y cada día va por hora", () => {
    const tarde = new Date(2026, 11, 9, 23, 30).toISOString(); // en UTC ya es día 10
    expect(tarde.slice(0, 10)).toBe("2026-12-10");
    const m = porDia([entrada("c", tarde), entrada("a", new Date(2026, 11, 9, 8).toISOString()), entrada("b", new Date(2026, 11, 9, 12).toISOString())]);
    expect([...m.keys()]).toEqual(["2026-12-09"]);
    expect(m.get("2026-12-09")!.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
  it("en los cambios de hora de marzo y octubre ninguna cambia de día ni falta un día", () => {
    process.env.TZ = "Europe/Madrid";
    for (const [mes, dia] of [[2, 28], [9, 31]] as const) {
      const horas = [new Date(2027, mes, dia, 0, 5), new Date(2027, mes, dia, 3, 30), new Date(2027, mes, dia, 23, 55)];
      expect(horas[0].getTimezoneOffset()).not.toBe(horas[2].getTimezoneOffset()); // sí es el día del cambio
      const m = porDia(horas.map((h, i) => entrada(String(i), h.toISOString())));
      expect([...m.keys()]).toEqual([clave(new Date(2027, mes, dia))]);
      const dias = semanasDelMes(2027, mes).flat().map(clave);
      expect(new Set(dias).size).toBe(dias.length);
      expect(dias).toHaveLength(35);
    }
  });
});

describe("colorDeCuenta", () => {
  it("los 4 colores de cuenta del tema, en orden; la quinta cuenta repite el primero", () => {
    expect([0, 1, 2, 3, 4].map(colorDeCuenta)).toEqual(["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c1)"]);
  });
  it("en claro y en oscuro son distintos y dan 4,5:1 con las letras de la red que llevan encima (.redsoc)", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const tema of [":root", ".dark"]) {
      const bloque = css.split(`\n${tema} {`)[1].split("\n}")[0];
      const valor = (nombre: string) => bloque.match(new RegExp(`${nombre}: (#[0-9a-f]{6})`))![1];
      const letra = lum(tema === ".dark" ? valor("--fondo") : "#ffffff"); // .redsoc: blanca en claro, --fondo en oscuro
      const colores = ["--c1", "--c2", "--c3", "--c4"].map(valor);
      expect(new Set(colores).size).toBe(4);
      for (const c of colores) expect((Math.max(letra, lum(c)) + 0.05) / (Math.min(letra, lum(c)) + 0.05), `${tema} ${c}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("aEntrada: qué se enseña de cada publicación", () => {
  const p = { id: "P", estado: "pendiente", tipo: "trial", carrusel_id: null, cuenta_social_id: "A1", publicada_en: "2027-01-01T10:00:00Z", creado_en: "2026-12-01T10:00:00Z", url: null, gancho: "G", retirada_en: null, error: null, reintentable: false } as PublicacionLista;
  it("programada, pendiente (sin hora: su día es el de creación), en duda, fallida, borrada y carrusel", () => {
    expect(aEntrada(p)).toMatchObject({ estado: "programada", cuando: p.publicada_en, tipo: "trial" });
    expect(aEntrada({ ...p, publicada_en: null })).toMatchObject({ estado: "pendiente", cuando: p.creado_en });
    expect(aEntrada({ ...p, reintentable: true }).estado).toBe("pendiente");
    expect(aEntrada({ ...p, estado: "fallida" }).estado).toBe("fallida");
    expect(aEntrada({ ...p, estado: "publicada", retirada_en: "2027-01-02T10:00:00Z" }).estado).toBe("retirada");
    expect(aEntrada({ ...p, tipo: "normal", carrusel_id: "K" }).tipo).toBe("carrusel");
  });
});

describe("/calendario en los menús", () => {
  it("modo local: arriba, suelto, con Métricas justo debajo (D.7)", () => {
    expect(SUELTOS.map((e) => e.href)).toEqual(["/", "/calendario", "/metricas"]);
  });
  it("modo equipo: los roles que crean lo tienen y pueden abrirlo; los demás, no", () => {
    for (const rol of ROLES) {
      const crea = ["superadmin", "admin", "director", "clipper"].includes(rol);
      expect(enlacesDe(menuDe(rol)).some((e) => e.href === "/calendario"), rol).toBe(crea);
      expect(fueraDelRol(rol, "/calendario"), rol).toBe(!crea);
    }
  });
});

describe("D.3: crear desde un día", () => {
  const ahora = new Date(2026, 11, 9, 10, 20);
  it("un día futuro lleva a Publicar a las 9:00, con la cuenta si hay una elegida; hoy, a la siguiente hora en punto", () => {
    expect(enlaceCrear(new Date(2026, 11, 12), "A 1", ahora)).toBe("/publicar?fecha=2026-12-12T09%3A00&cuenta=A%201");
    expect(enlaceCrear(new Date(2026, 11, 12), "", ahora)).toBe("/publicar?fecha=2026-12-12T09%3A00");
    expect(enlaceCrear(new Date(2026, 11, 9), "", ahora)).toBe("/publicar?fecha=2026-12-09T11%3A00");
    expect(enlaceCrear(new Date(2026, 11, 9), "", new Date(2026, 11, 9, 23, 20))).toBe("/publicar?fecha=2026-12-09T23%3A59");
  });
  it("un día pasado, o a más de 60 días, no ofrece crear", () => {
    expect(enlaceCrear(new Date(2026, 11, 8), "", ahora)).toBeNull();
    expect(enlaceCrear(new Date(2027, 1, 20), "", ahora)).toBeNull();
  });
  it("fechaDeEnlace: solo una fecha futura bien escrita y dentro de 60 días; lo demás, vacío", () => {
    expect(fechaDeEnlace("2026-12-12T09:00", ahora)).toBe("2026-12-12T09:00");
    for (const mala of [null, "", "2026-12-09T10:20", "2026-12-01T09:00", "2027-03-01T09:00", "2026-12-32T09:00", "2026-12-12", "mañana"]) expect(fechaDeEnlace(mala, ahora), String(mala)).toBe("");
  });
});
