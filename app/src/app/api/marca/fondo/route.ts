// Fondo propio de la app (D.8), como el logo de la marca: mismos formatos (PNG, JPEG o WebP por sus bytes) y mismo máximo (2 MB).
// POST: sube la imagen. GET (sin sesión, como el logo): la imagen. DELETE: vuelve al fondo de antes; el archivo se queda en datos/.
import { ok, fallo, conSesion, ErrorApiLocal, exigirPeticionLocal } from "@/lib/api";
import { obtenerBase } from "@/lib/base";
import { MAXIMO_LOGO_BYTES, fondoDeLaMarca, formatoLogo, guardarFondo, quitarFondo } from "@/lib/marca";
import { exigirEditar } from "@/lib/central/rol-edicion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const invalido = (mensaje: string, mensaje_en: string) => new ErrorApiLocal("datos_invalidos", mensaje, 400, { mensaje_en });
const GRANDE = ["El fondo pasa de 2 MB. Usa una imagen más ligera.", "The background is over 2 MB. Use a lighter image."] as const;

export const POST = conSesion("marca.subir_fondo", async (req, ctx) => {
  exigirEditar(ctx);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw invalido("Envía el fondo como formulario (multipart/form-data).", "Send the background as a form (multipart/form-data).");
  }
  const archivo = form.get("archivo");
  if (!(archivo instanceof File)) throw invalido("Falta el archivo del fondo.", "The background file is missing.");
  if (archivo.size > MAXIMO_LOGO_BYTES) throw invalido(...GRANDE);
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const formato = formatoLogo(bytes);
  if (!formato) throw invalido("Formato no admitido: el fondo tiene que ser una imagen PNG, JPEG o WebP.", "Format not supported: the background must be a PNG, JPEG or WebP image.");
  return ok({ fondo: guardarFondo(ctx.marca_id, bytes, formato.ext) }, 201);
});

export async function GET(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  const fondo = fondoDeLaMarca(obtenerBase());
  if (!fondo) return fallo("sin_fondo", "La marca no tiene fondo propio.", 404, {}, { mensaje_en: "The brand has no background of its own." });
  return new Response(new Uint8Array(fondo.bytes), {
    status: 200,
    // La dirección lleva ?v= y cambia con cada imagen: guardarla en el navegador evita el parpadeo al cargar.
    headers: { "content-type": fondo.tipo, "content-length": String(fondo.bytes.length), "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}

export const DELETE = conSesion("marca.quitar_fondo", async (_req, ctx) => {
  exigirEditar(ctx);
  quitarFondo(ctx.marca_id);
  return ok({ fondo: null });
});
