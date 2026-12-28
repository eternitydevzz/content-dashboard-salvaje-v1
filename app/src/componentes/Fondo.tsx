"use client";
// 5B.3 · Fondo de la marca (marca.css): luces siempre; la bandera, solo si no hay marca propia. Va como hijo directo de <body>.
// D.8 · Con fondo propio, en el sitio de la bandera va su imagen: --bandera la lleva y <html data-fondo-propio> lo dice, los dos puestos
// antes de pintar (SCRIPT_MARCA), así que no parpadea.
import { useEffect } from "react";
import { llamar } from "@/lib/llamar";
import { marcaApp } from "@/lib/marca-app";
import { EVENTO_LOGO, EVENTO_SESION } from "./Cabecera";
import { useIdioma } from "./Idioma";

/** Lo que cambia con una imagen propia. Se ve también con marca propia (marca.css esconde la bandera). En oscuro va en sus colores con un
 * velo del 82 % encima: con el efecto de la bandera, una imagen clara no dejaba leer el texto. En claro basta el velo de siempre (90 %). */
const CON_IMAGEN =
  "[[data-fondo-propio][data-marca-propia]_&]:block [.dark[data-fondo-propio]_&]:bg-[linear-gradient(color-mix(in_srgb,var(--fondo)_82%,transparent)_0_0),var(--bandera)] [.dark[data-fondo-propio]_&]:opacity-100 [.dark[data-fondo-propio]_&]:mix-blend-normal [.dark[data-fondo-propio]_&]:filter-none";

export function Fondo({ propia = false, fondo = null }: { propia?: boolean; fondo?: string | null }) {
  return (
    <>
      <div className="fondo" aria-hidden="true"><i /><i /><i /><i /></div>
      {(!propia || fondo) && <div className={`bandera ${CON_IMAGEN}`} data-fondo={fondo ?? undefined} aria-hidden="true" />}
    </>
  );
}

/** El fondo con la marca de la app (5B.8). La imagen propia la pide aquí, al cargar y al avisar Mi marca o la sesión. */
export function FondoMarca() {
  const { marca, ponerFondo } = useIdioma();
  useEffect(() => {
    let turno = 0;
    const leer = async () => {
      const mio = ++turno;
      const r = await llamar<{ fondo?: string | null }>("/api/marca/publica");
      if (mio === turno && !r.error) ponerFondo(marcaApp({ nombre: null, tiene_logo: false, color: null, fondo: r.datos.fondo }).fondo);
    };
    void leer();
    window.addEventListener(EVENTO_LOGO, leer);
    window.addEventListener(EVENTO_SESION, leer);
    return () => {
      turno = -1;
      window.removeEventListener(EVENTO_LOGO, leer);
      window.removeEventListener(EVENTO_SESION, leer);
    };
  }, [ponerFondo]);
  return <Fondo propia={marca.propia} fondo={marca.fondo} />;
}
