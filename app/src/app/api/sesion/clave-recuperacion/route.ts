// POST /api/sesion/clave-recuperacion (F1-9): saca una clave de recuperación nueva desde Ajustes, con la contraseña. La
// anterior deja de valer. Solo en local: en modo central la cuenta es de Supabase y no hay clave.
import { ok, fallo, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { personaPublica, renovarClaveRecuperacion } from "@/lib/sesion";
import { bloqueado, anotarFallo, anotarAcierto, respuestaDemasiadosIntentos } from "@/lib/intentos";
import { hayCentral } from "@/lib/central/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("sesion.clave_recuperacion", async (req, ctx) => {
  if (hayCentral()) return fallo("modo_central", "Con el servidor central no hay clave de recuperación.", 409, {}, { mensaje_en: "With the central server there is no recovery key." });
  const { contrasena } = await leerJson(req);
  const email = personaPublica(ctx.db, ctx.persona_id)?.email;
  if (typeof contrasena !== "string" || !contrasena || !email) {
    throw new ErrorApiLocal("datos_invalidos", "Escribe tu contraseña.", 400, { mensaje_en: "Enter your password.", campo: "contrasena" });
  }
  const espera = bloqueado("entrar", email);
  if (espera !== null) return respuestaDemasiadosIntentos(espera);
  const clave_recuperacion = renovarClaveRecuperacion(ctx.db, email, contrasena);
  if (!clave_recuperacion) {
    anotarFallo("entrar", email);
    return fallo("credenciales", "La contraseña no es correcta.", 403, {}, { mensaje_en: "The password is not correct." });
  }
  anotarAcierto(email);
  return ok({ clave_recuperacion });
}, { soloPersona: true });
