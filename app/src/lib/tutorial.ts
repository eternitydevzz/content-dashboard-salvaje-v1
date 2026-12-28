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
