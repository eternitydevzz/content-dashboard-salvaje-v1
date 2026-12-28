"use client";
// La cara de Maestro (Cristian, 23 dic; sustituye a la mascota): un aro con ondas dentro, en azul clarito y en movimiento.
// Las cuatro manchas de CSS son lo que se ve sin canvas; con canvas las tapa el lienzo que pinta esfera-motor.ts.
import { useEffect, useRef, type CSSProperties } from "react";
import { registrar } from "@/lib/esfera-motor";

export function Esfera({ tam, className = "" }: { tam: number; className?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = lienzo.current, quitar = c && registrar(c);
    if (!c || !quitar) return;
    c.parentElement?.classList.add("gl");
    return quitar;
  }, []);
  return <span className={`pz-flow ${className}`.trim()} style={{ "--s": `${tam}px` } as CSSProperties} aria-hidden="true"><i /><i /><i /><i /><canvas ref={lienzo} /></span>;
}
