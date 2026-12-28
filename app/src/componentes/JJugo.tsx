"use client";
// «Sacar todo el jugo» (tanda 3 §16; diseño 2026-12-16 §5): el botón del clip con su confirmación (casillas y gasto), la
// lista «Jugo» y la ficha de un paquete (textos por red, 3 guiones y el carrusel), que se refresca mientras se prepara.
import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Citrus, Copy, FileText, TriangleAlert } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { minutosSegundos } from "@/lib/pantallas-b";
import { useIdioma } from "./Idioma";
import { AvisoFallo, Cargando, Vacio } from "./Estados";
import { Pantalla } from "./Pantalla";
import { TEXTOS, type ClaveTexto } from "@/i18n/textos";

type Parte = "textos" | "guiones" | "carrusel";
const PARTES: Parte[] = ["textos", "guiones", "carrusel"];
const LIMITE: Record<string, number> = { instagram: 2200, tiktok: 2200, youtube: 5000, facebook: 63206 };
/** Letras y color de cada red, como en la maqueta. */
const RED: Record<string, [string, string]> = { instagram: ["IG", "var(--c1)"], tiktok: ["TT", "var(--c3)"], youtube: ["YT", "var(--c4)"], facebook: ["FB", "var(--c2)"] };
const CHIP: Record<Jugo["estado"], string> = { pendiente: "", en_curso: "", hecho: "ok", con_fallos: "aviso" };

interface Jugo {
  id: string;
  clip_id: string | null;
  estado: "pendiente" | "en_curso" | "hecho" | "con_fallos";
  // Revisión tanda 3 (JD7/JF5, JF9): `codigo`, `aviso_codigo` y `contenido_nombre` los da el servidor nuevo; opcionales.
  partes: Record<Parte, { estado: "pendiente" | "hecha" | "fallida" | "no_pedida"; motivo: string | null; codigo?: string | null }>;
  aviso_codigo?: string | null;
  contenido_nombre?: string | null;
  clip_inicio_s?: number | null;
  clip_fin_s?: number | null;
  carrusel_id: string | null;
  llamadas: number;
  aviso: string | null;
  creado_en: string;
  textos?: { red: string; titulo: string | null; texto: string }[];
  guiones?: { n: number; angulo: string; texto: string; guion_id: string | null }[];
}

/** Regla 41 (JD7/JF5): el texto de un código del servidor con t(); si no hay código o no tiene texto, el español tal cual. */
function porCodigo(t: (c: ClaveTexto) => string, prefijo: string, codigo: string | null | undefined, texto: string | null): string | null {
  const clave = `${prefijo}${codigo}`;
  return codigo && clave in TEXTOS.es ? t(clave as ClaveTexto) : texto;
}

/** Botón del clip: pide la vista previa (0 llamadas), enseña el gasto con casillas y, al confirmar, va al paquete. */
export function BotonJugo({ clipId }: { clipId: string }) {
  const { t } = useIdioma();
  const [abierto, setAbierto] = useState(false);
  const [partes, setPartes] = useState<Parte[]>(PARTES);
  const [previa, setPrevia] = useState<{ gasto: { llamadas_claude: number; llamadas_claude_max?: number }; aviso: string | null; aviso_codigo?: string | null; token_confirmacion: string } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    // La vista previa de otras casillas no vale: fuera hasta que llegue la nueva (su token es de otro pedido).
    setPrevia(null);
    if (!abierto) return;
    if (partes.length === 0) return setFallo(null);
    let vivo = true;
    void llamar<NonNullable<typeof previa>>("/api/jugo", { metodo: "POST", cuerpo: { clip_id: clipId, partes } }).then((r) => {
      if (!vivo) return;
      if (r.error) return setFallo(r.error.mensaje || t("app.error_red"));
      setFallo(null);
      setPrevia(r.datos);
    });
    return () => {
      vivo = false;
    };
  }, [abierto, partes, clipId, t]);

  async function confirmar() {
    if (!previa) return;
    setEnviando(true);
    const r = await llamar<{ jugo_id: string }>("/api/jugo", { metodo: "POST", cuerpo: { clip_id: clipId, partes, confirmar: true, token_confirmacion: previa.token_confirmacion } });
    setEnviando(false);
    if (r.error) return setFallo(r.error.mensaje || t("app.error_red"));
    window.location.assign(`/jugo/${r.datos.jugo_id}`);
  }

  if (!abierto) {
    return (
      <button type="button" className="btn btn-borde" onClick={() => setAbierto(true)}>
        <Citrus aria-hidden="true" /> {t("jugo.boton")}
      </button>
    );
  }
  return (
    <div className="caja flex flex-col gap-2" role="group" aria-label={t("jugo.boton")}>
      <p className="sub">{t("jugo.explica")}</p>
      {PARTES.map((p) => (
        <label key={p} className="flex items-center gap-2">
          <input type="checkbox" checked={partes.includes(p)} onChange={(e) => setPartes((xs) => (e.target.checked ? PARTES.filter((x) => xs.includes(x) || x === p) : xs.filter((x) => x !== p)))} />
          {t(`jugo.partes.${p}`)}
        </label>
      ))}
      {previa && <p>{t("jugo.gasto", { n: previa.gasto.llamadas_claude, max: String(previa.gasto.llamadas_claude_max ?? previa.gasto.llamadas_claude * 2) })}</p>}
      {partes.includes("carrusel") && <p className="sub">{t("jugo.codex")}</p>}
      {previa?.aviso && <p className="aviso-caja info" role="note">{porCodigo(t, "jugo.aviso.", previa.aviso_codigo, previa.aviso)}</p>}
      {fallo && <p className="aviso-caja error" role="alert">{fallo}</p>}
      <div className="fila mt-2">
        <button type="button" className="btn btn-primario" disabled={!previa || enviando || partes.length === 0} onClick={() => void confirmar()}>
          {t("jugo.confirmar")}
        </button>
        <button type="button" className="btn btn-borde" onClick={() => setAbierto(false)}>
          {t("jugo.cancelar")}
        </button>
      </div>
    </div>
  );
}

/** Lista «Jugo»: los paquetes hechos, con su estado y sus partes. */
export function ListaJugos() {
  const { t, idioma } = useIdioma();
  const [jugos, setJugos] = useState<Jugo[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    void llamar<{ jugos: Jugo[] }>("/api/jugo").then((r) => (r.error ? setFallo(true) : setJugos(r.datos.jugos)));
  }, [vuelta]);
  return (
    <Pantalla titulo="jugo.boton" texto={t("d7.piezas.jugo_sub")} acciones={<Link href="/versiones" className="btn btn-primario">{t("d7.piezas.jugo_elegir")}</Link>}>
      {fallo ? (
        <AvisoFallo tipo="red" reintentar={() => (setFallo(false), setVuelta((n) => n + 1))} />
      ) : !jugos ? (
        <Cargando />
      ) : jugos.length === 0 ? (
        <Vacio className="caja" texto={t("jugo.vacio")} />
      ) : (
        <div className="caja">
          <ul className="lista">
            {jugos.map((j) => (
              <li key={j.id}>
                <Link href={`/jugo/${j.id}`} className="flex w-full flex-wrap items-center gap-3.5">
                  <Citrus aria-hidden="true" className="text-[var(--enfasis)]" />
                  <span className="crece">
                    <b className="block [overflow-wrap:anywhere]">
                      {j.contenido_nombre ? `${j.contenido_nombre} · ` : ""}{j.clip_inicio_s != null && j.clip_fin_s != null ? `${minutosSegundos(j.clip_inicio_s)}–${minutosSegundos(j.clip_fin_s)} · ` : ""}{new Date(j.creado_en).toLocaleString(idioma === "en" ? "en-GB" : "es-ES", { dateStyle: "medium", timeStyle: "short" })}
                    </b>
                    <span className="xs block">{PARTES.map((p) => `${t(`jugo.partes.${p}`)}: ${t(`jugo.parte.${j.partes[p].estado}`)}`).join(" · ")}</span>
                  </span>
                  <span className={`chip ${CHIP[j.estado]}`}>{t(`jugo.estado.${j.estado}`)}</span>
                  <span className="btn btn-borde">{t("d7.piezas.abrir")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Pantalla>
  );
}

/** Ficha de un paquete: se vuelve a leer cada 2 s mientras se prepara. */
export function FichaJugo({ id }: { id: string }) {
  const { t } = useIdioma();
  const [jugo, setJugo] = useState<Jugo | null>(null);
  const [fallo, setFallo] = useState<"red" | "no_encontrado" | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [ver, setVer] = useState<Parte | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  // JF3/JF8: lo que se está enviando (apaga su botón) y el último error de una acción (reintentar, guardar o copiar).
  const [enviando, setEnviando] = useState<string | null>(null);
  const [falloAccion, setFalloAccion] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void llamar<{ jugo: Jugo }>(`/api/jugo/${encodeURIComponent(id)}`).then((r) => {
      if (!vivo) return;
      if (r.error) return setFallo(r.estado === 404 ? "no_encontrado" : "red");
      setJugo(r.datos.jugo);
      if (r.datos.jugo.estado === "pendiente" || r.datos.jugo.estado === "en_curso") setTimeout(() => vivo && setVuelta((n) => n + 1), 2000);
    });
    return () => {
      vivo = false;
    };
  }, [id, vuelta]);

  async function enviar(que: string, ruta: string, cuerpo?: unknown) {
    setEnviando(que);
    setFalloAccion(null);
    const r = await llamar(ruta, { metodo: "POST", cuerpo });
    setEnviando(null);
    if (r.error) return setFalloAccion(r.error.mensaje || t("app.error_red"));
    setVuelta((n) => n + 1);
  }
  const reintentar = (parte: Parte) => enviar(parte, `/api/jugo/${encodeURIComponent(id)}/reintentar`, { parte });
  const guardar = (n: number) => enviar(`guion-${n}`, `/api/jugo/${encodeURIComponent(id)}/guiones/${n}/guardar`);
  async function copiar(clave: string, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setFalloAccion(null);
      setCopiado(clave);
    } catch {
      setCopiado(null);
      setFalloAccion(t("jugo.copiar_fallo"));
    }
  }

  if (fallo === "no_encontrado") return <Pantalla titulo="jugo.boton"><p className="aviso-caja" role="alert">{t("jugo.no_encontrado")}</p></Pantalla>;
  if (fallo) return <Pantalla titulo="jugo.boton"><AvisoFallo tipo="red" reintentar={() => (setFallo(null), setVuelta((n) => n + 1))} /></Pantalla>;
  if (!jugo) return <Pantalla titulo="jugo.boton"><Cargando /></Pantalla>;
  const textos = jugo.textos ?? [];
  const guiones = jugo.guiones ?? [];
  const hay: Record<Parte, boolean> = { textos: textos.length > 0, guiones: guiones.length > 0, carrusel: !!jugo.carrusel_id };
  const pestanas = PARTES.filter((p) => hay[p]);
  const vista = ver && hay[ver] ? ver : pestanas[0];
  return (
    <section className="flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      {/* El título es el nombre del vídeo: <Pantalla> solo admite textos fijos. */}
      <header className="tit">
        <div>
          <h1 id="titulo-pantalla">{jugo.contenido_nombre || t("jugo.boton")}</h1>
          <p>{t("d7.piezas.jugo_ficha_sub")}</p>
        </div>
        <div className="fila"><Link href="/jugo" className="btn btn-borde">{t("d7.piezas.jugo_todos")}</Link></div>
      </header>
      <p className="fila" aria-live="polite">
        <span className={`chip ${CHIP[jugo.estado]}`}>{t(`jugo.estado.${jugo.estado}`)}</span> <span className="xs">{t("jugo.llamadas", { n: jugo.llamadas })}</span>
      </p>
      {jugo.aviso && <p className="aviso-caja info" role="note">{porCodigo(t, "jugo.aviso.", jugo.aviso_codigo, jugo.aviso)}</p>}
      {falloAccion && <p className="aviso-caja" role="alert">{falloAccion}</p>}
      {PARTES.filter((p) => jugo.partes[p].estado === "fallida" && jugo.estado !== "pendiente" && jugo.estado !== "en_curso").map((p) => (
        <div key={p} className="aviso-fila mal" role="alert">
          <TriangleAlert aria-hidden="true" />
          <p className="crece">
            <b>{t(`jugo.partes.${p}`)}:</b> {porCodigo(t, "jugo.motivo.", jugo.partes[p].codigo, jugo.partes[p].motivo)}
            {/* El texto de «error» es genérico: el motivo original (en español, técnico) va detrás para no perder el detalle. */}
            {jugo.partes[p].codigo === "error" && jugo.partes[p].motivo ? ` (${jugo.partes[p].motivo})` : ""}
          </p>
          <button type="button" className="btn btn-borde" disabled={enviando !== null} onClick={() => void reintentar(p)}>{t("jugo.reintentar")}</button>
        </div>
      ))}
      {pestanas.length > 1 && (
        <div className="tabs" role="group" aria-label={t("d7.piezas.jugo_ver")}>
          {pestanas.map((p) => (
            <button key={p} type="button" aria-pressed={vista === p} onClick={() => setVer(p)}>{t(`d7.piezas.jugo_${p}`)}</button>
          ))}
        </div>
      )}
      {vista === "textos" && (
        <section className="dos" aria-label={t("jugo.partes.textos")}>
          {textos.map((x) => (
            <article key={x.red} className="caja">
              <div className="fila">
                <span className="redsoc" style={{ "--c": RED[x.red]?.[1] } as CSSProperties} aria-hidden="true">{RED[x.red]?.[0]}</span>
                <h2>{t(`v2.f3a.red_${x.red}` as ClaveTexto)}</h2>
                <button type="button" className="btn btn-texto btn-peq der-a" aria-live="polite" onClick={() => void copiar(x.red, x.titulo ? `${x.titulo}\n\n${x.texto}` : x.texto)}>
                  <Copy aria-hidden="true" />{copiado === x.red ? t("jugo.copiado") : t("jugo.copiar")}
                </button>
              </div>
              {x.titulo && <p className="mt font-semibold">{x.titulo}</p>}
              <p className="s mt whitespace-pre-wrap [overflow-wrap:anywhere]">{x.texto}</p>
              <p className="ay">{t("jugo.caracteres", { n: String(x.texto.length), max: String(LIMITE[x.red]) })}</p>
            </article>
          ))}
        </section>
      )}
      {vista === "guiones" && (
        <section className="caja" aria-label={t("jugo.partes.guiones")}>
          <ul className="lista">
            {guiones.map((g) => (
              <li key={g.n} className="!items-start">
                <FileText aria-hidden="true" className="mt-0.5 text-[var(--enfasis)]" />
                <div className="crece">
                  <h2>{g.angulo}</h2>
                  <p className="s mt-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{g.texto}</p>
                </div>
                {g.guion_id ? (
                  <span className="chip ok">{t("jugo.guion_guardado")}</span>
                ) : (
                  <button type="button" className="btn btn-borde btn-peq" disabled={enviando !== null} onClick={() => void guardar(g.n)}>{t("jugo.guardar_guion")}</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {vista === "carrusel" && (
        <Link href={`/carruseles/${jugo.carrusel_id}`} className="btn btn-borde self-start">
          {t("jugo.abrir_carrusel")}
        </Link>
      )}
    </section>
  );
}
