// F7-1: qué error da el transporte según DÓNDE se corta la conexión. De eso depende que publicar deje el envío «en duda».
import { beforeEach, describe, it, expect, vi } from "vitest";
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
// El fetch de Node, guardado antes de que nadie lo cambie. La suite de cli/ (que también pasa estas pruebas) lo
// sustituye en cada prueba por uno que bloquea la red (cli/pruebas/sin-red.ts).
const fetchDeNode = globalThis.fetch;

describe("transporte: subir un archivo grande", () => {
  const MB = 1024 * 1024;
  // Estas pruebas hablan con un servidor que levanta la propia prueba en 127.0.0.1 (nunca internet), por el camino de
  // verdad: para eso el fetch global tiene que ser el de Node.
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchDeNode);
  });

  it("300 MB salen del disco por trozos: tamaño declarado, sin «chunked», y la memoria no sube más de 50 MB", async () => {
    const { spawn } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-subida-"));
    const archivo = path.join(carpeta, "grande.mp4");
    fs.closeSync(fs.openSync(archivo, "w"));
    fs.truncateSync(archivo, 300 * MB); // archivo hueco: ocupa 300 MB «de nombre», casi nada en disco

    // El almacén de pega va en OTRO proceso: así la memoria que se mide aquí es solo la de quien envía. Cuenta lo que
    // recibe y devuelve las cabeceras que vio.
    const almacen = spawn(process.execPath, ["-e", `
      const http = require("node:http");
      const s = http.createServer((req, res) => {
        let n = 0;
        req.on("data", (t) => { n += t.length; });
        req.on("end", () => res.end(JSON.stringify({ recibidos: n, cabeceras: req.headers })));
      });
      s.listen(0, "127.0.0.1", () => console.log(s.address().port));
    `], { stdio: ["ignore", "pipe", "inherit"] });
    const puerto = await new Promise<number>((listo) => almacen.stdout.once("data", (d: Buffer) => listo(Number(String(d).trim()))));

    // Memoria VIVA: se pide al recolector que limpie antes de medir. Sin eso se contaban los trozos ya usados y aún sin
    // recoger, que no dicen nada de lo que la subida necesita de verdad.
    const v8 = await import("node:v8");
    const vm = await import("node:vm");
    v8.setFlagsFromString("--expose_gc");
    const recoger = vm.runInNewContext("gc") as () => void;
    const memoria = () => {
      recoger();
      return process.memoryUsage().arrayBuffers; // lo que ocupan los trozos del archivo
    };
    const base = memoria();
    let pico = base;
    const reloj = setInterval(() => (pico = Math.max(pico, memoria())), 10);
    try {
      const r = await transporte()({ // sin fetch puesto a mano: el camino de verdad
        metodo: "PUT",
        urlExterna: `http://127.0.0.1:${puerto}/sube`,
        binario: { archivo, tipo: "video/mp4" },
      });
      const visto = r.cuerpo as { recibidos: number; cabeceras: Record<string, string | undefined> };
      expect(r.status).toBe(200);
      expect(visto.recibidos).toBe(300 * MB);
      expect(visto.cabeceras["content-length"]).toBe(String(300 * MB));
      expect(visto.cabeceras["transfer-encoding"]).toBeUndefined();
      expect(visto.cabeceras["content-type"]).toBe("video/mp4");
      expect(visto.cabeceras.authorization).toBeUndefined(); // al almacén firmado nunca se le manda la clave
      expect((pico - base) / MB).toBeLessThan(50);
    } finally {
      clearInterval(reloj);
      almacen.kill();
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

  it("si alguien cambia el fetch global (las pruebas), el archivo también va por ese fetch y no sale a internet", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-subida-"));
    const archivo = path.join(carpeta, "v.mp4");
    fs.writeFileSync(archivo, "video de prueba");
    const original = globalThis.fetch;
    const vistas: string[] = [];
    globalThis.fetch = (async (url: string) => {
      vistas.push(url);
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;
    try {
      await transporte()({ metodo: "PUT", urlExterna: "https://almacen.invalid/sube", binario: { archivo, tipo: "video/mp4" } });
      expect(vistas).toEqual(["https://almacen.invalid/sube"]);
    } finally {
      globalThis.fetch = original;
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
