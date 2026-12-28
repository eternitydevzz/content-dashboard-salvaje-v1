// useCarga: el 403 es «red», salvo que se pida con permiso (TusGanchos): entonces es «sin_permiso».
import { describe, expect, it } from "vitest";
import { leerCarga, type Carga } from "@/componentes/useCarga";

const r403 = () => ({ error: { codigo: "sin_permiso", mensaje: "No" }, estado: 403 });

describe("useCarga y el 403", () => {
  it("por defecto, como antes: 401 «sin sesión» y 403 «red» (las demás pantallas no cambian)", async () => {
    const vistos: Carga<string>[] = [];
    await leerCarga<string>("/api/x", { actual: 0 }, (c) => vistos.push(c), async () => r403());
    expect(vistos.filter((c) => !c.cargando)).toEqual([{ cargando: false, fallo: "red" }]);
  });

  it("si se pide, el 403 es «sin permiso» (y el 401 sigue siendo «sin sesión»)", async () => {
    const vistos: Carga<string, "sin_sesion" | "sin_permiso" | "red">[] = [];
    const turnos = { actual: 0 };
    await leerCarga<string, "sin_sesion" | "sin_permiso" | "red">("/api/x", turnos, (c) => vistos.push(c), async () => r403(), { permiso: true });
    await leerCarga<string, "sin_sesion" | "sin_permiso" | "red">("/api/x", turnos, (c) => vistos.push(c), async () => ({ error: { codigo: "sin_sesion", mensaje: "" }, estado: 401 }), { permiso: true });
    expect(vistos.filter((c) => !c.cargando)).toEqual([{ cargando: false, fallo: "sin_permiso" }, { cargando: false, fallo: "sin_sesion" }]);
  });
});
