// GET /api/sesion: ¿hay cuenta? ¿sesión abierta? POST /api/sesion: entrar (o crear la cuenta la primera vez). DELETE /api/sesion: salir.
import { simulando } from "@/lib/conexiones";
import { sembrarSimulacion } from "@/lib/simulacion";
import { obtenerBase } from "@/lib/base";
import { ok, fallo, leerJson, ErrorApiLocal, marcaActual, exigirPeticionLocal } from "@/lib/api";
import {
  hayCuenta,
  crearCuenta,
  comprobarContrasena,
  abrirSesion,
  cerrarSesion,
  cookieSesion,
  cookieBorrada,
  tokenDe,
  leerSesion,
  personaPublica,
  emailValido,
  contrasenaValida,
} from "@/lib/sesion";
import { registrarActividad } from "@/lib/registro";
import { bloqueado, anotarFallo, anotarAcierto, respuestaDemasiadosIntentos } from "@/lib/intentos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  const db = obtenerBase();
  const id = leerSesion(tokenDe(req));
  const persona = id ? personaPublica(db, id) : null;
  return ok({ hay_cuenta: hayCuenta(db), sesion_abierta: !!persona, persona });
}

export async function POST(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await leerJson(req);
  } catch (e) {
    const err = e as ErrorApiLocal;
    return fallo(err.codigo, err.message, err.estado);
  }
  const { email, contrasena } = cuerpo;
  if (!emailValido(email)) return fallo("datos_invalidos", "Escribe un email válido.");
  if (!contrasenaValida(contrasena)) return fallo("datos_invalidos", "La contraseña debe tener al menos 8 caracteres.");
  const db = obtenerBase();

  if (!hayCuenta(db)) {
    const cuenta = crearCuenta(db, email, contrasena);
    if (simulando() && process.env.MCLIPS_SEMILLA === "1") sembrarSimulacion(db, { marca_id: cuenta.marca.id, persona_id: cuenta.persona.id });
    registrarActividad(db, {
      marca_id: cuenta.marca.id,
      persona_id: cuenta.persona.id,
      quien: "persona",
      tipo: "sesion.crear_cuenta",
      donde: "POST /api/sesion",
      resultado: "ok",
    });
    const token = abrirSesion(cuenta.persona.id);
    return ok({ creada: true, persona: cuenta.persona, clave_recuperacion: cuenta.clave_recuperacion }, 201, {
      "set-cookie": cookieSesion(token),
    });
  }

  // Regla 40: con 5 fallos en 15 minutos no se comprueba la contraseña.
  const espera = bloqueado("entrar", email);
  if (espera !== null) return respuestaDemasiadosIntentos(espera);
  const persona = comprobarContrasena(db, email, contrasena);
  if (!persona) {
    anotarFallo("entrar", email);
    return fallo("credenciales", "El email o la contraseña no son correctos.", 401);
  }
  anotarAcierto(email);
  const marca_id = marcaActual(db);
  if (marca_id) {
    registrarActividad(db, { marca_id, persona_id: persona.id, quien: "persona", tipo: "sesion.entrar", donde: "POST /api/sesion", resultado: "ok" });
  }
  return ok({ creada: false, persona }, 200, { "set-cookie": cookieSesion(abrirSesion(persona.id)) });
}

export async function DELETE(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  const token = tokenDe(req);
  const persona_id = leerSesion(token);
  if (persona_id) {
    const db = obtenerBase();
    const marca_id = marcaActual(db);
    if (marca_id) registrarActividad(db, { marca_id, persona_id, quien: "persona", tipo: "sesion.salir", donde: "DELETE /api/sesion", resultado: "ok" });
  }
  cerrarSesion(token);
  return ok({ ok: true }, 200, { "set-cookie": cookieBorrada() });
}
