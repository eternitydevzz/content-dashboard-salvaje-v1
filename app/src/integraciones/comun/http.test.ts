// F7-1: qué error da el transporte según DÓNDE se corta la conexión. De eso depende que publicar deje el envío «en duda».
import { describe, it, expect } from "vitest";
import { crearTransporte, ErrorIntegracion, type Fetch } from "./http";

const transporte = (fetch: Fetch) =>
  crearTransporte({
    servicio: "zernio",
    nombre: "Zernio",
    base: "https://servicio.invalid",
    autenticar: (clave) => ({ authorization: `Bearer ${clave}` }),
    clave: () => "clave-de-prueba",
    grabadas: {},
    fetch,
    simular: false,
    traducirError: () => ({ codigo: "error_servicio", mensaje: "error" }),
  });

describe("transporte: dónde se corta la conexión", () => {
  it("si se corta mientras llega la respuesta, es sin_respuesta: la petición pudo llegar", async () => {
    const cortado: Fetch = async () => ({ status: 201, text: () => Promise.reject(new TypeError("terminated")) }) as unknown as Response;
    const e = await transporte(cortado)({ metodo: "POST", ruta: "/posts", json: {} }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe("sin_respuesta");
    expect(e.status).toBeNull();
    expect(e.message).toMatch(/No sé si recibió la petición/);
  });

  it("si no se llega a conectar, sigue siendo sin_conexion: no se envió nada", async () => {
    const sinRed: Fetch = async () => { throw new TypeError("fetch failed"); };
    const e = await transporte(sinRed)({ metodo: "POST", ruta: "/posts", json: {} }).catch((x) => x);
    expect(e.codigo).toBe("sin_conexion");
  });

  it("una respuesta entera se lee igual que antes", async () => {
    const bien: Fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });
    expect(await transporte(bien)({ metodo: "GET", ruta: "/x" })).toEqual({ status: 200, cuerpo: { ok: true } });
  });
});
