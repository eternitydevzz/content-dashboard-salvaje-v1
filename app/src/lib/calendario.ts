// D.2 · Calendario: semanas, días y colores. Sin React ni servidor, para probarlo solo. Todo en la hora local del equipo.
import type { PublicacionLista } from "./publicaciones";
import { programadaPara, valorFechaLocal } from "./publicar-ui";

export type EntradaCalendario = { id: string; cuando: string; estado: string; tipo: string; cuenta_social_id: string; gancho: string | null; url: string | null };

/** El día local de una fecha: «AAAA-MM-DD». */
export const clave = (d: Date): string => valorFechaLocal(d).slice(0, 10);

/** Los 7 días (de lunes a domingo, a las 00:00 locales) de la semana de `dia`. */
export function diasDeLaSemana(dia: Date): Date[] {
  const lunes = dia.getDate() - ((dia.getDay() + 6) % 7);
  // Con el número de día y no sumando 24 h: el día del cambio de hora dura 23 o 25.
  return Array.from({ length: 7 }, (_, i) => new Date(dia.getFullYear(), dia.getMonth(), lunes + i));
}

/** Las semanas que tocan ese mes (0 a 11), con los días de relleno de los meses vecinos. */
export function semanasDelMes(anio: number, mes: number): Date[][] {
  const semanas: Date[][] = [];
  const ultimo = new Date(anio, mes + 1, 0);
  let semana = diasDeLaSemana(new Date(anio, mes, 1));
  while (semana[0] <= ultimo) {
    semanas.push(semana);
    semana = diasDeLaSemana(new Date(semana[0].getFullYear(), semana[0].getMonth(), semana[0].getDate() + 7));
  }
  return semanas;
}

/** Las publicaciones de cada día local (`AAAA-MM-DD`), por hora. */
export function porDia(entradas: EntradaCalendario[]): Map<string, EntradaCalendario[]> {
  const dias = new Map<string, EntradaCalendario[]>();
  for (const e of [...entradas].sort((a, b) => Date.parse(a.cuando) - Date.parse(b.cuando))) {
    const k = clave(new Date(e.cuando));
    dias.set(k, [...(dias.get(k) ?? []), e]);
  }
  return dias;
}

/** Fondos para letra blanca (todos pasan de 4,5:1). Sin azules: el azul es de la marca (botones y selección). */
const COLORES = ["#9a3412", "#166534", "#86198f", "#854d0e", "#115e59", "#9f1239", "#5b21b6", "#44403c"];
// shortcut: 8 colores; con más cuentas se repiten (el nombre sale siempre en la leyenda y en la ficha).
export const colorDeCuenta = (indice: number): string => COLORES[indice % COLORES.length];

/** Una fila de GET /api/publicaciones, para el calendario. «programada» = pendiente con hora y sin dudas. */
export function aEntrada(p: PublicacionLista): EntradaCalendario {
  return {
    id: p.id,
    cuando: p.publicada_en ?? p.creado_en,
    estado: p.retirada_en ? "retirada" : programadaPara(p) ? "programada" : p.estado,
    tipo: p.carrusel_id ? "carrusel" : p.tipo,
    cuenta_social_id: p.cuenta_social_id,
    gancho: p.gancho,
    url: p.url,
  };
}

/** El mismo tope que al programar (prepararPublicacion). */
const MAXIMO_DIAS = 60;

/** D.3: `?fecha=` de Publicar (AAAA-MM-DDTHH:mm, hora local) si es futura y no pasa de 60 días; si no, "". */
export function fechaDeEnlace(valor: string | null, ahora: Date = new Date()): string {
  const d = new Date(valor ?? "");
  if (Number.isNaN(d.getTime()) || valorFechaLocal(d) !== valor) return "";
  return d > ahora && d.getTime() <= ahora.getTime() + MAXIMO_DIAS * 86_400_000 ? valor : "";
}

/** D.3: Publicar con ese día puesto: a las 9:00 o, si es hoy, a la siguiente hora en punto. null si ese día no se puede. */
export function enlaceCrear(dia: Date, cuentaId: string, ahora: Date = new Date()): string | null {
  const hoy = clave(dia) === clave(ahora);
  const hora = hoy ? Math.min(ahora.getHours() + 1, 24) : 9;
  const d = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hora, hora === 24 ? -1 : 0);
  const fecha = fechaDeEnlace(valorFechaLocal(d), ahora);
  return fecha ? `/publicar?fecha=${encodeURIComponent(fecha)}${cuentaId && `&cuenta=${encodeURIComponent(cuentaId)}`}` : null;
}
