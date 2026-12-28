// D.6 · Recorrido guiado para quien entra por primera vez: los 8 pasos de docs/maqueta-nueva.html y si ya se ha visto en este navegador.
import type { ClaveTexto } from "@/i18n/textos";

/** `ancla`: selector CSS de la zona que se señala. Si no está a la vista (por rol o por tamaño), el paso no sale. */
export type PasoTutorial = { id: string; ancla: string; titulo: ClaveTexto; texto: ClaveTexto };

export const PASOS_TUTORIAL: PasoTutorial[] = [
  { id: "inicio", ancla: ".cartel", titulo: "d7.ajustes.rec_inicio", texto: "d7.ajustes.rec_inicio_texto" },
  { id: "menu", ancla: ".lateral .nav", titulo: "d7.ajustes.rec_menu", texto: "d7.ajustes.rec_menu_texto" },
  { id: "videos", ancla: '.lateral .nav a[href="/videos"]', titulo: "d7.ajustes.rec_videos", texto: "d7.ajustes.rec_videos_texto" },
  { id: "editar", ancla: '.lateral .nav a[href="/estilos"]', titulo: "d7.ajustes.rec_editar", texto: "d7.ajustes.rec_editar_texto" },
  { id: "publicar", ancla: '.lateral .nav a[href="/publicar"]', titulo: "d7.ajustes.rec_publicar", texto: "d7.ajustes.rec_publicar_texto" },
  { id: "calendario", ancla: '.lateral .nav a[href="/calendario"]', titulo: "d7.ajustes.rec_calendario", texto: "d7.ajustes.rec_calendario_texto" },
  { id: "ajustes", ancla: '.lateral .nav a[href="/ajustes"]', titulo: "d7.ajustes.rec_ajustes", texto: "d7.ajustes.rec_ajustes_texto" },
  { id: "ayuda", ancla: ".cabecera .boton-ayuda", titulo: "d7.ajustes.rec_ayuda", texto: "d7.ajustes.rec_ayuda_texto" },
];

const CLAVE = "mclips_tutorial";

/** Sin almacén (modo privado estricto) cuenta como visto: si no, saldría en cada visita. */
export function tutorialVisto(almacen: Pick<Storage, "getItem"> | null | undefined): boolean {
  try {
    return !almacen || almacen.getItem(CLAVE) !== null;
  } catch {
    return true;
  }
}

export function marcarTutorialVisto(almacen: Pick<Storage, "setItem">): void {
  try {
    almacen.setItem(CLAVE, "1");
  } catch {
    // sin almacén no hay nada que recordar
  }
}

/**
 * El hueco que resalta una zona. Una zona pequeña (un botón redondo, un icono del menú) lleva un círculo perfecto centrado
 * en ella; una grande, un rectángulo con el mismo margen por los cuatro lados. Pegada a un borde de la ventana, el margen
 * (o el radio) se encoge por igual: recortar un solo lado la dejaba ovalada y descentrada.
 */
export function cajaDelFoco(r: { left: number; top: number; right: number; bottom: number }, W: number, H: number): { x0: number; y0: number; x1: number; y1: number; redondo: boolean } {
  const [ancho, alto] = [r.right - r.left, r.bottom - r.top];
  const redondo = ancho < 60 && alto < 60;
  if (redondo) {
    const [cx, cy] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
    const radio = Math.max(0, Math.min(Math.max(ancho, alto) / 2 + 8, cx, cy, W - cx, H - cy));
    return { x0: cx - radio, y0: cy - radio, x1: cx + radio, y1: cy + radio, redondo };
  }
  const margen = Math.max(0, Math.min(8, r.left, r.top, W - r.right, H - r.bottom));
  return { x0: r.left - margen, y0: r.top - margen, x1: r.right + margen, y1: r.bottom + margen, redondo };
}
