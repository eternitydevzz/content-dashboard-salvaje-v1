// A dónde va /bienvenida tras entrar: a Inicio si ya está configurada; si no, a los pasos (Conexiones).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { destinoTrasEntrar } from "@/lib/conexiones-ui";

describe("destinoTrasEntrar", () => {
  it("Inicio si ya está configurada; si no, Conexiones", () => {
    expect(destinoTrasEntrar(true)).toBe("inicio");
    expect(destinoTrasEntrar(false)).toBe("conexiones");
  });

  it("al entrar, Onboarding decide con destinoTrasEntrar antes de ir a Conexiones", () => {
    const f = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/Onboarding.tsx"), "utf8");
    expect(f).toMatch(/alEntrar=\{[\s\S]{0,700}destinoTrasEntrar\([\s\S]{0,200}window\.location\.assign\("\/"\)/);
  });
});
