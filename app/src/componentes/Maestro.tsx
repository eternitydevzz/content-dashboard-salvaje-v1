"use client";
// Maestro, el tutor de la app, como el de la Academy (28-dic, Cristian): la mascota que flota abajo a la derecha con sus
// accesos, y su pantalla (/maestro), donde se le pregunta. Contesta con Claude (POST /api/maestro), 10 preguntas al día.
// La conversación vive mientras la pantalla esté abierta: no se guarda.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChartLine, Send, Sparkles, Upload, X, type LucideIcon } from "lucide-react";
import { useIdioma } from "./Idioma";
import { Esfera } from "./Esfera";
import { acelerar } from "@/lib/esfera-motor";
import { llamar } from "@/lib/llamar";
import { MAX_HISTORIAL, MAX_PREGUNTA, type MensajeMaestro, type UsosMaestro } from "@/lib/maestro";
import type { ClaveTexto } from "@/i18n/textos";

const ACCESOS: { href: string; clave: ClaveTexto; icono: LucideIcon }[] = [
  { href: "/videos", clave: "d7.maestro.ir_videos", icono: Upload },
  { href: "/publicar", clave: "nav.publicar", icono: Send },
  { href: "/calendario", clave: "nav.calendario", icono: CalendarDays },
  { href: "/metricas", clave: "nav.metricas", icono: ChartLine },
];

/** La mascota flotante. `hrefs`: lo que el rol puede abrir; los accesos que no estén ahí no salen. */
export function MascotaMaestro({ hrefs }: { hrefs: string[] }) {
  const { t } = useIdioma();
  const [abierta, setAbierta] = useState(false);
  const [saludo, setSaludo] = useState(false);
  useEffect(() => {
    const entra = setTimeout(() => setSaludo(true), 1500);
    const sale = setTimeout(() => setSaludo(false), 8000);
    return () => {
      clearTimeout(entra);
      clearTimeout(sale);
    };
  }, []);
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierta]);
  const cerrar = () => setAbierta(false);
  return (
    <div className="mascota" data-abierta={abierta ? "1" : "0"}>
      {abierta ? (
        <div className="mascota-panel" role="dialog" aria-label={t("d7.maestro.accesos")}>
          <div className="mp-cab">
            <span>
              <small>{t("d7.maestro.soy")}</small>
              <b>{t("d7.maestro.por_donde")}</b>
            </span>
            <button type="button" className="mp-cerrar" aria-label={t("v2.f2.cerrar")} onClick={cerrar}>
              <X aria-hidden="true" />
            </button>
          </div>
          <Link className="mp-principal" href="/maestro" onClick={cerrar}>
            <i><Sparkles aria-hidden="true" /></i>
            <span>{t("d7.maestro.preguntale")}</span>
            <ArrowRight className="mp-ir" aria-hidden="true" />
          </Link>
          {ACCESOS.filter((a) => hrefs.includes(a.href)).map(({ href, clave, icono: Icono }) => (
            <Link key={href} href={href} onClick={cerrar}>
              <i><Icono aria-hidden="true" /></i>
              <span>{t(clave)}</span>
              <ArrowRight className="mp-ir" aria-hidden="true" />
            </Link>
          ))}
        </div>
      ) : (
        <span className={`mascota-saludo${saludo ? " ver" : ""}`} aria-hidden="true">{t("d7.maestro.te_ayudo")}</span>
      )}
      <button type="button" className="mascota-boton" aria-expanded={abierta} aria-label={t(abierta ? "d7.maestro.cerrar_accesos" : "d7.maestro.abrir_accesos")} onClick={() => setAbierta(!abierta)}>
        <Esfera tam={64} />
      </button>
    </div>
  );
}

const SUGERENCIAS: [ClaveTexto, ClaveTexto][] = [
  ["d7.maestro.sug_1_tipo", "d7.maestro.sug_1"],
  ["d7.maestro.sug_2_tipo", "d7.maestro.sug_2"],
  ["d7.maestro.sug_3_tipo", "d7.maestro.sug_3"],
];

/** La pantalla de Maestro (/maestro). */
export function PantallaMaestro() {
  const { t, idioma } = useIdioma();
  const campo = useRef<HTMLInputElement>(null);
  const fin = useRef<HTMLDivElement>(null);
  const [mensajes, setMensajes] = useState<MensajeMaestro[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usos, setUsos] = useState<UsosMaestro | null>(null);
  useEffect(() => {
    let vivo = true;
    void llamar<UsosMaestro>("/api/maestro").then((r) => vivo && !r.error && setUsos(r.datos));
    return () => {
      vivo = false;
      acelerar(1);
    };
  }, []);
  // Con llaves: en Chrome scrollIntoView devuelve una promesa, y React tomaría lo devuelto por la función de limpieza.
  useEffect(() => {
    if (mensajes.length) fin.current?.scrollIntoView?.({ block: "end" });
  }, [mensajes, pensando]);
  const quedan = usos ? Math.max(0, usos.tope - usos.usados) : null;

  async function preguntar(pregunta: string) {
    pregunta = pregunta.trim();
    if (!pregunta || pensando) return;
    const con = [...mensajes, { rol: "persona" as const, texto: pregunta }];
    setMensajes(con);
    setTexto("");
    setError(null);
    setPensando(true);
    acelerar(3.4);
    const r = await llamar<{ respuesta: string } & UsosMaestro>("/api/maestro", { metodo: "POST", cuerpo: { pregunta, historial: mensajes.slice(-MAX_HISTORIAL), idioma } });
    setPensando(false);
    acelerar(1);
    if (r.error) return setError(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setMensajes([...con, { rol: "maestro", texto: r.datos.respuesta }]);
    setUsos({ usados: r.datos.usados, tope: r.datos.tope });
    campo.current?.focus();
  }

  const [antes, fuerte, despues] = t("d7.maestro.titulo").split("*");
  return (
    <section className={`maestro-pag${mensajes.length ? " charla" : ""}`} aria-labelledby="titulo-pantalla">
      <div className="maestro-hola caja">
        <div className="maestro-orbe"><Esfera tam={84} /></div>
        <div className="maestro-texto">
          <span className="etq">{t("d7.maestro.tutor")}</span>
          <h1 id="titulo-pantalla">{antes}<em>{fuerte}</em>{despues}</h1>
        </div>
        <div className="maestro-sug">
          {SUGERENCIAS.map(([tipo, clave]) => (
            <button key={clave} type="button" disabled={pensando || quedan === 0} onClick={() => void preguntar(t(clave))}>
              <small>{t(tipo)}</small>
              <span>{t(clave)}</span>
            </button>
          ))}
        </div>
      </div>
      <aside className="maestro-lado caja" aria-label={t("d7.maestro.usos")}>
        <h2>{t("d7.maestro.usos")}</h2>
        <div className="maestro-usos">
          <span className="aro" style={{ "--p": usos ? (quedan ?? 0) / usos.tope : 1 } as React.CSSProperties}><i>{quedan ?? "–"}</i></span>
          <p>{usos ? <><b>{t("d7.maestro.quedan", { n: quedan ?? 0, tope: usos.tope })}</b> {t("d7.maestro.quedan_fin")}</> : t("app.cargando")}</p>
        </div>
      </aside>
      {mensajes.length > 0 && (
        <div className="charla-maestro" role="log" aria-live="polite" aria-label={t("d7.maestro.charla")}>
          {mensajes.map((m, i) => (
            <p key={i} className={m.rol === "maestro" ? "de-maestro" : "de-persona"}>{m.texto}</p>
          ))}
          {pensando && <p className="de-maestro pensando">{t("d7.maestro.pensando")}</p>}
          <div ref={fin} />
        </div>
      )}
      {error && <p role="alert" className="aviso-caja maestro-ancho">{error}</p>}
      <form className="maestro-campo" onSubmit={(e) => { e.preventDefault(); void preguntar(texto); }}>
        <input ref={campo} value={texto} maxLength={MAX_PREGUNTA} onChange={(e) => { setTexto(e.target.value); acelerar(2.2, 600); }} placeholder={t("d7.maestro.campo")} aria-label={t("d7.maestro.campo")} autoComplete="off" disabled={quedan === 0} />
        <button type="submit" className="btn btn-primario" disabled={!texto.trim() || pensando || quedan === 0}>{t("d7.maestro.enviar")}</button>
      </form>
      <p className="maestro-nota">{t("d7.maestro.nota")}</p>
    </section>
  );
}
