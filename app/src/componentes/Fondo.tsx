"use client";
// 5B.3 · Fondo de la marca (marca.css): luces siempre; la bandera, solo si no hay marca propia. Va como hijo directo de <body>.
import { useIdioma } from "./Idioma";

export function Fondo({ propia = false }: { propia?: boolean }) {
  return (
    <>
      <div className="fondo" aria-hidden="true"><i /><i /><i /><i /></div>
      {!propia && <div className="bandera" aria-hidden="true" />}
    </>
  );
}

/** El fondo con la marca de la app (5B.8). */
export function FondoMarca() {
  return <Fondo propia={useIdioma().marca.propia} />;
}
