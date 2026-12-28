// Diseño 2026-12-18 marca-y-versiones §2: los errores del logo llevan mensaje_en (regla 41).
import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as logo from "@/app/api/marca/logo/route";

function subida(cookie: string, bytes: Buffer | null, cuerpoRaro = false) {
  if (cuerpoRaro) return new Request("http://127.0.0.1:3000/api/marca/logo", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: "{}" });
  const form = new FormData();
  if (bytes) form.set("archivo", new File([new Uint8Array(bytes)], "logo.png"));
  return new Request("http://127.0.0.1:3000/api/marca/logo", { method: "POST", headers: { cookie }, body: form });
}

describe("errores del logo con mensaje_en (regla 41)", () => {
  let cookie: string;
  beforeEach(async () => {
    prepararApp();
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  });

  it("sin formulario, sin archivo, demasiado grande o con otro formato: 400 con mensaje y mensaje_en", async () => {
    const casos = [subida(cookie, null, true), subida(cookie, null), subida(cookie, Buffer.alloc(2 * 1024 * 1024 + 1, 0x89)), subida(cookie, Buffer.from("<svg></svg>"))];
    for (const pet of casos) {
      const r = await logo.POST(pet);
      expect(r.status).toBe(400);
      const e = (await r.json()).error;
      expect(e.codigo).toBe("datos_invalidos");
      expect(e.mensaje).toBeTruthy();
      expect(e.mensaje_en).toMatch(/[a-z]/);
      expect(e.mensaje_en).not.toBe(e.mensaje);
    }
  });
});
