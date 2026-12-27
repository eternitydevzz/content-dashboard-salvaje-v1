// F7-1: qué error da el transporte según DÓNDE se corta la conexión. De eso depende que publicar deje el envío «en duda».
import { describe, it, expect } from "vitest";
import { crearTransporte, ErrorIntegracion, type Fetch } from "./http";

const transporte = (fetch?: Fetch) =>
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

// F7-5: un vídeo grande se sube leyéndolo del disco por trozos, con su tamaño declarado, no cargado entero en memoria.
describe("transporte: subir un archivo grande", () => {
  const MB = 1024 * 1024;

  it("300 MB salen del disco por trozos: tamaño declarado, sin «chunked», y la memoria no sube más de 50 MB", async () => {
    const http = await import("node:http");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-subida-"));
    const archivo = path.join(carpeta, "grande.mp4");
    fs.closeSync(fs.openSync(archivo, "w"));
    fs.truncateSync(archivo, 300 * MB); // archivo hueco: ocupa 300 MB «de nombre», casi nada en disco

    // Memoria VIVA: se pide al recolector que limpie antes de medir. Sin eso se contaban los trozos ya usados y aún sin
    // recoger (600 MB de basura en medio segundo), que no dicen nada de lo que la subida necesita de verdad.
    const v8 = await import("node:v8");
    const vm = await import("node:vm");
    v8.setFlagsFromString("--expose_gc");
    const recoger = vm.runInNewContext("gc") as () => void;
    const memoria = () => {
      recoger();
      return process.memoryUsage().arrayBuffers; // lo que ocupan los trozos del archivo (va dentro de «external»)
    };
    const base = memoria();
    let pico = base;
    let recibidos = 0;
    let proximaMedida = 32 * MB;
    let cabeceras: Record<string, string | string[] | undefined> = {};
    const servidor = http.createServer((req, res) => {
      cabeceras = req.headers;
      req.on("data", (trozo: Buffer) => {
        recibidos += trozo.length;
        if (recibidos >= proximaMedida) {
          proximaMedida += 32 * MB; // unas 9 medidas a lo largo de la subida
          pico = Math.max(pico, memoria());
        }
      });
      req.on("end", () => res.end());
    });
    await new Promise<void>((listo) => servidor.listen(0, "127.0.0.1", listo));
    try {
      const puerto = (servidor.address() as { port: number }).port;
      const r = await transporte()({ // sin fetch puesto a mano: el camino de verdad
        metodo: "PUT",
        urlExterna: `http://127.0.0.1:${puerto}/sube`,
        binario: { archivo, tipo: "video/mp4" },
      });
      expect(r.status).toBe(200);
      expect(recibidos).toBe(300 * MB);
      expect(cabeceras["content-length"]).toBe(String(300 * MB));
      expect(cabeceras["transfer-encoding"]).toBeUndefined();
      expect(cabeceras["content-type"]).toBe("video/mp4");
      expect(cabeceras.authorization).toBeUndefined(); // al almacén firmado nunca se le manda la clave
      expect((pico - base) / MB).toBeLessThan(50);
    } finally {
      servidor.close();
      fs.rmSync(carpeta, { recursive: true, force: true });
    }
  }, 60_000);

  it("si el servidor del almacén responde con error, sale el error del servicio con su status", async () => {
    const http = await import("node:http");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-subida-"));
    const archivo = path.join(carpeta, "v.mp4");
    fs.writeFileSync(archivo, "video de prueba");
    const servidor = http.createServer((req, res) => {
      req.resume();
      req.on("end", () => res.writeHead(403).end(JSON.stringify({ error: "firma caducada" })));
    });
    await new Promise<void>((listo) => servidor.listen(0, "127.0.0.1", listo));
    try {
      const puerto = (servidor.address() as { port: number }).port;
      const e = await transporte()({ metodo: "PUT", urlExterna: `http://127.0.0.1:${puerto}/sube`, binario: { archivo, tipo: "video/mp4" } }).catch((x) => x);
      expect(e).toBeInstanceOf(ErrorIntegracion);
      expect(e.status).toBe(403);
      expect(e.detalle).toContain("firma caducada");
    } finally {
      servidor.close();
      fs.rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it("si no hay nadie al otro lado, es sin_conexion (no se envió nada)", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-subida-"));
    const archivo = path.join(carpeta, "v.mp4");
    fs.writeFileSync(archivo, "video de prueba");
    try {
      const e = await transporte()({ metodo: "PUT", urlExterna: "http://127.0.0.1:9/sube", binario: { archivo, tipo: "video/mp4" } }).catch((x) => x);
      expect(e.codigo).toBe("sin_conexion");
    } finally {
      fs.rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it("con un fetch puesto a mano (las pruebas) el archivo va por ese fetch, con su tamaño declarado", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-subida-"));
    const archivo = path.join(carpeta, "v.mp4");
    fs.writeFileSync(archivo, "video de prueba");
    let visto: { cabeceras: Headers; cuerpo: string } | null = null;
    const falso: Fetch = async (_url, init) => {
      visto = { cabeceras: new Headers(init?.headers), cuerpo: await new Response(init?.body as BodyInit).text() };
      return new Response(null, { status: 200 });
    };
    try {
      await transporte(falso)({ metodo: "PUT", urlExterna: "https://almacen.invalid/sube", binario: { archivo, tipo: "video/mp4" } });
      expect(visto!.cuerpo).toBe("video de prueba");
      expect(visto!.cabeceras.get("content-length")).toBe("15");
    } finally {
      fs.rmSync(carpeta, { recursive: true, force: true });
    }
  });
});
