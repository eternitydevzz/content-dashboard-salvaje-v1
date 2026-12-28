// 28-dic (Cristian): al entrar, Maestro cuenta lo del día: lo que toca, lo programado para hoy, las vistas desde ayer y lo que falló.
import { describe, expect, it } from "vitest";
import { debeSalirResumen, resumenDelDia } from "@/lib/resumen-dia";

const dia = (iso: string) => iso.slice(0, 10);
const pub = (id: string, estado: string, publicada_en: string | null, mas: object = {}) => ({ id, estado, publicada_en, cuenta_social_id: "c1", ...mas });
const base = { cuentas: [{ id: "c1", usuario: "cris" }], vistas: null, trabajosFallidos: 0, hoy: "2026-12-28", diaDe: dia };

describe("resumenDelDia", () => {
  it("lo programado para hoy: solo lo pendiente con hora de hoy, por orden y con su cuenta", () => {
    const r = resumenDelDia({
      ...base,
      publicaciones: [
        pub("tarde", "pendiente", "2026-12-28T18:00:00Z"),
        pub("manana", "pendiente", "2026-12-28T09:00:00Z", { cuenta_social_id: "otra" }),
        pub("otro-dia", "pendiente", "2026-12-29T09:00:00Z"),
        pub("ya", "publicada", "2026-12-28T08:00:00Z"),
        pub("dudosa", "pendiente", "2026-12-28T10:00:00Z", { reintentable: true }),
      ],
    });
    expect(r.programadas).toEqual([
      { id: "manana", hora: "2026-12-28T09:00:00Z", usuario: null },
      { id: "tarde", hora: "2026-12-28T18:00:00Z", usuario: "cris" },
    ]);
  });

  it("lo que falló: las publicaciones fallidas que aún se pueden reintentar y los trabajos fallidos", () => {
    const r = resumenDelDia({
      ...base,
      trabajosFallidos: 2,
      publicaciones: [pub("f1", "fallida", null, { reintentable: true }), pub("f2", "fallida", null, { reintentable: false }), pub("ok", "publicada", "2026-12-27T08:00:00Z")],
    });
    expect(r.fallidas).toBe(1);
    expect(r.trabajosFallidos).toBe(2);
  });

  it("sin poder leer las publicaciones no se inventa: programadas y fallidas quedan en null", () => {
    const r = resumenDelDia({ ...base, publicaciones: null, vistas: 1200 });
    expect(r.programadas).toBeNull();
    expect(r.fallidas).toBeNull();
    expect(r.vistas).toBe(1200);
  });
});

describe("debeSalirResumen", () => {
  const visto = { getItem: () => "1" };
  it("sale una vez por carga de la página, y no a quien aún no ha visto el recorrido", () => {
    expect(debeSalirResumen(false, visto)).toBe(true);
    expect(debeSalirResumen(true, visto)).toBe(false);
    expect(debeSalirResumen(false, { getItem: () => null })).toBe(false);
  });
});
