// PUT /api/conexiones/:servicio: guarda la clave cifrada; DELETE la quita (F5-2). Responde solo configurada y últimos 4.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { esServicio, guardarClave, quitarClave, SERVICIOS_SIN_CLAVE } from "@/lib/conexiones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// S1-2: solo la persona con su sesión: una clave de CLI/MCP no cambia claves.
export const PUT = conSesion<{ servicio: string }>("conexion.guardar", async (req, ctx, { servicio }) => {
  if (!esServicio(servicio)) throw new ErrorApiLocal("no_encontrado", "Ese servicio no existe.", 404);
  if (SERVICIOS_SIN_CLAVE.includes(servicio)) {
    throw new ErrorApiLocal("sin_clave", "Claude y Codex usan la sesión de tu propia cuenta: no hace falta clave. Pulsa «Probar».");
  }
  const { secreto } = await leerJson(req);
  if (typeof secreto !== "string" || secreto.trim().length < 8 || secreto.length > 4000) {
    throw new ErrorApiLocal("datos_invalidos", "Pega la clave completa (al menos 8 caracteres).", 400, { mensaje_en: "Paste the whole key (at least 8 characters).", campo: "secreto" });
  }
  return ok(guardarClave(ctx.db, ctx, servicio, secreto.trim()));
}, { soloPersona: true });

export const DELETE = conSesion<{ servicio: string }>("conexion.quitar", async (_req, ctx, { servicio }) => {
  if (!esServicio(servicio) || SERVICIOS_SIN_CLAVE.includes(servicio)) throw new ErrorApiLocal("no_encontrado", "Ese servicio no tiene una clave guardada.", 404);
  return ok(quitarClave(ctx.db, ctx.marca_id, servicio));
}, { soloPersona: true });
