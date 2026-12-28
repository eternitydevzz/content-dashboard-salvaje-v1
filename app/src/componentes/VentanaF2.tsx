"use client";
// La ventana común (título, ✕ y fondo) de Cuentas, Trial Reels y la entrada.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, type LucideIcon } from "lucide-react";
import { useIdioma } from "./Idioma";
import { useVentanaModal } from "./useVentanaModal";

/** Ventana de F2 (clases .capa y .ventana de la app): se cierra con Escape, ✕ o el fondo; el foco va a ✕ al abrir. */
export function VentanaF2({ titulo, icono: Icono, alCerrar, children }: { titulo: string; icono: LucideIcon; alCerrar: () => void; children: React.ReactNode }) {
  const { t } = useIdioma();
  const modal = useVentanaModal<HTMLDivElement>(alCerrar);
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => cerrar.current?.focus(), []);
  // En un portal: el vidrio (backdrop-filter) de una tarjeta encerraría la capa «fixed» dentro de ella.
  return createPortal(
    <div className="capa" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana" role="dialog" aria-modal="true" aria-labelledby="f2-ventana-titulo">
        <h2 id="f2-ventana-titulo">
          <Icono aria-hidden="true" />
          {titulo}
          <button ref={cerrar} type="button" className="redondo cerrar" aria-label={t("v2.f2.cerrar")} onClick={alCerrar}>
            <X aria-hidden="true" />
          </button>
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
