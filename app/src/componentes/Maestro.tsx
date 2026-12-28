"use client";
// Maestro, el tutor de la app (28-dic, Cristian): un panel lateral donde se le pregunta cómo usar la app. Contesta con Claude
// (POST /api/maestro). La conversación vive mientras la página esté abierta: no se guarda.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import { useIdioma } from "./Idioma";
import { useVentanaModal } from "./useVentanaModal";
import { llamar } from "@/lib/llamar";
import { EVENTO_MAESTRO, MAX_HISTORIAL, MAX_PREGUNTA, type MensajeMaestro } from "@/lib/maestro";
import type { ClaveTexto } from "@/i18n/textos";

const SUGERENCIAS: ClaveTexto[] = ["d7.maestro.sug_1", "d7.maestro.sug_2", "d7.maestro.sug_3"];

/** El botón de la barra de arriba: abre el chat. */
export function BotonMaestro() {
  const { t } = useIdioma();
  return (
    <button type="button" className="redondo boton-maestro" aria-label={t("d7.dia.preguntar")} title={t("d7.dia.preguntar")} onClick={() => window.dispatchEvent(new Event(EVENTO_MAESTRO))}>
      <span className="orbe" aria-hidden="true" />
    </button>
  );
}

/** Escucha EVENTO_MAESTRO y abre el panel. Va una vez, en el layout. */
export function Maestro() {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeMaestro[]>([]);
  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener(EVENTO_MAESTRO, abrir);
    return () => window.removeEventListener(EVENTO_MAESTRO, abrir);
  }, []);
  return abierto ? <PanelMaestro mensajes={mensajes} setMensajes={setMensajes} alCerrar={() => setAbierto(false)} /> : null;
}

export function PanelMaestro({ mensajes, setMensajes, alCerrar }: { mensajes: MensajeMaestro[]; setMensajes: (m: MensajeMaestro[]) => void; alCerrar: () => void }) {
  const { t, idioma } = useIdioma();
  const modal = useVentanaModal<HTMLDivElement>(alCerrar);
  const campo = useRef<HTMLInputElement>(null);
  const fin = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => campo.current?.focus(), []);
  // Con llaves: en Chrome scrollIntoView devuelve una promesa, y React tomaría lo devuelto por la función de limpieza.
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: "end" });
  }, [mensajes, pensando]);

  async function preguntar(pregunta: string) {
    pregunta = pregunta.trim();
    if (!pregunta || pensando) return;
    const con = [...mensajes, { rol: "persona" as const, texto: pregunta }];
    setMensajes(con);
    setTexto("");
    setError(null);
    setPensando(true);
    const r = await llamar<{ respuesta: string }>("/api/maestro", { metodo: "POST", cuerpo: { pregunta, historial: mensajes.slice(-MAX_HISTORIAL), idioma } });
    setPensando(false);
    if (r.error) return setError(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setMensajes([...con, { rol: "maestro", texto: r.datos.respuesta }]);
    campo.current?.focus();
  }

  return createPortal(
    <div className="capa !items-stretch !justify-end !p-0" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana maestro !max-h-none !w-[min(440px,100%)] !rounded-none" role="dialog" aria-modal="true" aria-labelledby="maestro-titulo">
        <h2 id="maestro-titulo">
          <span className={`orbe${pensando ? " piensa" : ""}`} aria-hidden="true" />
          <span className="flex-1">
            Maestro
            <small>{t("d7.maestro.sub")}</small>
          </span>
          <button type="button" className="redondo cerrar" aria-label={t("v2.f2.cerrar")} onClick={alCerrar}>
            <X aria-hidden="true" />
          </button>
        </h2>
        <div className="charla" role="log" aria-live="polite" aria-label={t("d7.maestro.charla")}>
          <p className="de-maestro">{t("d7.maestro.hola")}</p>
          {mensajes.map((m, i) => (
            <p key={i} className={m.rol === "maestro" ? "de-maestro" : "de-persona"}>{m.texto}</p>
          ))}
          {pensando && <p className="de-maestro pensando">{t("d7.maestro.pensando")}</p>}
          {error && <p role="alert" className="aviso-caja">{error}</p>}
          <div ref={fin} />
        </div>
        {mensajes.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGERENCIAS.map((s) => (
              <button key={s} type="button" className="btn btn-borde btn-peq" disabled={pensando} onClick={() => void preguntar(t(s))}>{t(s)}</button>
            ))}
          </div>
        )}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void preguntar(texto); }}>
          <input ref={campo} className="min-w-0 flex-1" value={texto} maxLength={MAX_PREGUNTA} onChange={(e) => setTexto(e.target.value)} placeholder={t("d7.maestro.campo")} aria-label={t("d7.maestro.campo")} autoComplete="off" />
          <button type="submit" className="btn btn-primario" disabled={!texto.trim() || pensando}>
            <Send aria-hidden="true" />
            <span className="sr-only">{t("d7.maestro.enviar")}</span>
          </button>
        </form>
        <p className="sub">{t("d7.maestro.nota")}</p>
      </div>
    </div>,
    document.body,
  );
}
