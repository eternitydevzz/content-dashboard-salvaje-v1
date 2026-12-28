// D.8 · Fondo propio de la app: se guarda como el logo (mismos formatos, 2 MB), y quitarlo no borra la imagen de datos/.
import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { cookieDe, peticion, prepararApp } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as fondo from "@/app/api/marca/fondo/route";
import * as publica from "@/app/api/marca/publica/route";

let datos: string;
let cookie: string;
beforeEach(async () => {
  ({ datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("resto")]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("resto")]);
function subir(bytes: Buffer, conCookie = true) {
  const form = new FormData();
  form.set("archivo", new File([new Uint8Array(bytes)], "fondo.png"));
  return fondo.POST(new Request("http://127.0.0.1:3000/api/marca/fondo", { method: "POST", headers: conCookie ? { cookie } : {}, body: form }));
}
const enPublica = async () => (await (await publica.GET(peticion("GET", "/api/marca/publica"))).json()).fondo;
const imagenes = () => fs.readdirSync(path.join(datos, "marca"), { recursive: true }).filter((n) => /fondo-/.test(String(n)));

describe("/api/marca/fondo", () => {
  it("se sube, se sirve y cada imagen tiene su dirección", async () => {
    expect((await fondo.GET(peticion("GET", "/api/marca/fondo"))).status).toBe(404);
    const r = await subir(PNG);
    expect(r.status).toBe(201);
    const uno = (await r.json()).fondo;
    expect(uno).toMatch(/^\/api\/marca\/fondo\?v=\w{26}$/);
    expect(await enPublica()).toBe(uno);
    const dos = (await (await subir(JPEG)).json()).fondo;
    expect(dos).not.toBe(uno);
    const imagen = await fondo.GET(peticion("GET", "/api/marca/fondo"));
    expect(imagen.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await imagen.arrayBuffer()).equals(JPEG)).toBe(true);
  });
  it("quitarlo vuelve al de antes y no borra ninguna imagen", async () => {
    await subir(PNG);
    expect((await fondo.DELETE(peticion("DELETE", "/api/marca/fondo", { cookie }))).status).toBe(200);
    expect(await enPublica()).toBeNull();
    expect(imagenes()).toHaveLength(1);
  });
  it("lo que no es imagen o pasa de 2 MB se rechaza, con el mensaje en los dos idiomas", async () => {
    for (const [bytes, es, en] of [[Buffer.from("<svg></svg>"), /PNG, JPEG o WebP/, /PNG, JPEG or WebP/], [Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]), /pasa de 2 MB/, /over 2 MB/]] as const) {
      const r = await subir(bytes);
      expect(r.status).toBe(400);
      const { error } = await r.json();
      expect(error.mensaje).toMatch(es);
      expect(error.mensaje_en).toMatch(en);
    }
    expect(await enPublica()).toBeNull();
  });
  it("sin sesión no se puede subir ni quitar", async () => {
    expect((await subir(PNG, false)).status).toBe(401);
    expect((await fondo.DELETE(peticion("DELETE", "/api/marca/fondo"))).status).toBe(401);
  });
});
