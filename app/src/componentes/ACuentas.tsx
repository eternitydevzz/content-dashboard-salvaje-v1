"use client";
// Pantalla Cuentas (A1): las cuentas propias que publican por Zernio. Lista y alta (GET/POST /api/cuentas).
// B2 (regla 20): ubicación de la marca, ubicación propia de cada cuenta y alta de ubicaciones.
// Front fácil (plan 2026-12-20 §2a, maqueta v3 V.cuentas): «Conectar cuenta» arriba abre una ventana de 3 pasos; cada
// cuenta es una tarjeta con una sola línea de aviso si falta Zernio; metas y ubicación en «Ajustes de la cuenta»
// plegado; las ubicaciones, en su pestaña. Sin cambios de API.
import { useState } from "react";
import type { ClaveTexto } from "@/i18n/textos";
import { llamar } from "@/lib/llamar";
import { cuerpoCuenta, cuerpoUbicacion, textoUbicacion, ubicacionElegida, type CamposUbicacion } from "@/lib/cuentas-ui";
import { UsuarioPartible } from "@/lib/cortes-usuario";
import { CircleCheck, Link2, MapPin, Plug, Plus, SlidersHorizontal, Users } from "lucide-react";
import { AvisoFallo, Vacio } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { MarcoAjustes } from "./MarcoAjustes";
import { VentanaF2 } from "./VentanaF2";

type Red = "instagram" | "tiktok" | "youtube" | "facebook";
interface Cuenta { id: string; red: Red; usuario: string; zernio_cuenta_id: string | null; estado: "activa" | "pausada" | "desconectada"; ubicacion_id: string | null; meta_reels_dia?: number | null; meta_trials_dia?: number | null }
/** Clase del distintivo de cada red (`.red.ig` … en globals.css, como la maqueta). */
const SIGLA: Record<Red, string> = { instagram: "ig", tiktok: "tt", youtube: "yt", facebook: "fb" };
interface Ubicacion { id: string; ciudad: string; estado: string | null; pais: string; codigo: string | null; latitud: number | null; longitud: number | null }

/** Etiqueta de campo como `label.et` de la maqueta (12 px, seminegrita, texto-2). */
const ET = "et !mb-0";

const CAMPOS_VACIOS: CamposUbicacion = { ciudad: "", estado: "", pais: "", codigo: "", latitud: "", longitud: "" };

type Pestana = "cuentas" | "ubicaciones";

export function ACuentas() {
  const { t } = useIdioma();
  const cuentas = useCarga<{ cuentas: Cuenta[] }>("/api/cuentas");
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecha, setHecha] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("cuentas");
  const [conectando, setConectando] = useState(false);
  const ubicaciones = useCarga<{ ubicaciones: Ubicacion[] }>("/api/ubicaciones");
  const marca = useCarga<{ ubicacion_defecto_id: string | null; nombre?: string }>("/api/marca");
  const [campos, setCampos] = useState<CamposUbicacion>(CAMPOS_VACIOS);
  const [guardandoUbi, setGuardandoUbi] = useState(false);
  /** La ubicación que se va a quitar: se pide confirmar en la propia fila. */
  const [quitando, setQuitando] = useState<string | null>(null);

  const mensaje = (r: { error: { codigo: string; mensaje: string } }) => (r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
  const avisar = (f: string | null, h: string | null) => {
    setFallo(f);
    setHecha(h);
  };

  async function crearUbicacion(e: React.FormEvent) {
    e.preventDefault();
    avisar(null, null);
    const cuerpo = cuerpoUbicacion(campos);
    if (!cuerpo) return setFallo(t("a.cue_ubi_numeros"));
    setGuardandoUbi(true);
    const r = await llamar<{ ubicacion: Ubicacion }>("/api/ubicaciones", { metodo: "POST", cuerpo });
    setGuardandoUbi(false);
    if (r.error) return setFallo(mensaje(r));
    setHecha(t("a.cue_ubi_hecha", { nombre: textoUbicacion(r.datos.ubicacion) }));
    setCampos(CAMPOS_VACIOS);
    ubicaciones.recargar();
  }

  async function quitarUbicacion(u: Ubicacion) {
    avisar(null, null);
    setQuitando(null);
    const r = await llamar(`/api/ubicaciones/${encodeURIComponent(u.id)}`, { metodo: "DELETE" });
    if (r.error) return setFallo(mensaje(r));
    setHecha(t("a.cue_ubi_quitada", { nombre: textoUbicacion(u) }));
    ubicaciones.recargar();
    marca.recargar();
    cuentas.refrescar();
  }

  async function elegirDeMarca(valor: string) {
    avisar(null, null);
    const r = await llamar("/api/marca", { metodo: "PUT", cuerpo: { ubicacion_defecto_id: ubicacionElegida(valor) } });
    if (r.error) return setFallo(mensaje(r));
    marca.recargar();
  }

  async function elegirDeCuenta(id: string, valor: string) {
    avisar(null, null);
    const r = await llamar(`/api/cuentas/${id}`, { metodo: "PUT", cuerpo: { ubicacion_id: ubicacionElegida(valor) } });
    if (r.error) return setFallo(mensaje(r));
    cuentas.refrescar(); // sin desmontar las tarjetas: no se pierde lo que se escribe en otra
  }

  /** Metas diarias (0037): se guardan al salir del campo si cambiaron; vacío = sin meta. */
  /** F7-33 (local): pone o corrige el id de la cuenta en Zernio. */
  async function guardarZernio(c: Cuenta, valor: string) {
    avisar(null, null);
    const r = await llamar(`/api/cuentas/${c.id}`, { metodo: "PUT", cuerpo: { zernio_cuenta_id: valor.trim() } });
    if (r.error) return avisar(mensaje(r), null);
    avisar(null, t("v2.f3a.zernio_hecho"));
    cuentas.refrescar(); // F7-41: sin desmontar las tarjetas (no se pierde el ID a medio escribir de otra cuenta)
  }

  /** F7-33 (local): quita la cuenta; sus publicaciones y métricas se quedan. */
  async function quitarCuenta(c: Cuenta) {
    avisar(null, null);
    const r = await llamar(`/api/cuentas/${c.id}`, { metodo: "DELETE" });
    if (r.error) return avisar(mensaje(r), null);
    avisar(null, t("cue.quitada", { usuario: c.usuario }));
    cuentas.refrescar(); // F7-41
  }

  async function guardarMeta(c: Cuenta, campo: "meta_reels_dia" | "meta_trials_dia", valor: string) {
    const nuevo = valor.trim() === "" ? null : Number(valor);
    if (nuevo === (c[campo] ?? null)) return;
    avisar(null, null);
    const r = await llamar(`/api/cuentas/${c.id}`, { metodo: "PUT", cuerpo: { [campo]: nuevo } });
    if (r.error) return setFallo(mensaje(r));
    setHecha(t("a.cue_meta_hecha", { usuario: c.usuario }));
    cuentas.refrescar(); // sin desmontar las tarjetas: no se pierde la meta que se escribe en otra
  }

  const lista: Cuenta[] = cuentas.carga.cargando ? [] : (cuentas.carga.datos?.cuentas ?? []);
  const ubis: Ubicacion[] = ubicaciones.carga.cargando ? [] : (ubicaciones.carga.datos?.ubicaciones ?? []);
  const deMarca = marca.carga.cargando ? null : (marca.carga.datos?.ubicacion_defecto_id ?? null);
  const opciones = ubis.map((u) => <option key={u.id} value={u.id}>{textoUbicacion(u)}</option>);
  const campo = (clave: keyof CamposUbicacion, max: number, extra: { required?: boolean; inputMode?: "decimal"; placeholder?: string } = {}) => (
    <label className="flex flex-col gap-1.5">
      <span className={ET}>{t(`a.cue_ubi_${clave}`)}</span>
      <input value={campos[clave]} onChange={(e) => setCampos({ ...campos, [clave]: e.target.value })} maxLength={max} autoComplete="off" {...extra} />
    </label>
  );

  /** El selector de ubicación de una cuenta. */
  const selectorUbicacion = (c: Cuenta, alCambiar: (valor: string) => void) => (
    <label className="flex flex-col gap-1.5">
      <span className={ET}>{t("a.cue_ubi_de_cuenta", { usuario: c.usuario })}</span>
      <select data-ubicacion value={c.ubicacion_id ?? ""} onChange={(e) => alCambiar(e.target.value)} className="max-w-full">
        <option value="">{t("a.cue_ubi_usar_marca")}</option>
        {opciones}
      </select>
    </label>
  );

  const pestanaBoton = (p: Pestana, icono: React.ReactNode, texto: string) => (
    <button
      type="button"
      role="tab"
      id={`cue-pestana-${p}`}
      aria-selected={pestana === p}
      aria-controls={`cue-panel-${p}`}
      className={pestana === p ? "on" : undefined}
      onClick={() => setPestana(p)}
    >
      {icono}
      {texto}
    </button>
  );

  return (
    <MarcoAjustes aqui="cuentas" texto={t("cue.tus_cuentas_sub")}>
      <div className="fila e">
        <h2>{t("cue.tus_cuentas")}</h2>
        <button type="button" className="btn btn-primario" data-conectar onClick={() => setConectando(true)}>
          <Plus aria-hidden="true" />
          {t("cue.conectar")}
        </button>
      </div>

      <div className="fila">
        <div className="pestanas max-w-full flex-wrap" role="tablist" aria-label={t("a.cue_titulo")}>
          {pestanaBoton("cuentas", <Users className="i14" aria-hidden="true" />, t("cue.pestana_cuentas", { n: lista.length }))}
          {pestanaBoton("ubicaciones", <MapPin className="i14" aria-hidden="true" />, t("cue.pestana_ubicaciones"))}
        </div>
      </div>

      {/* Las dos pestañas quedan montadas (hidden): al volver no se pierde lo escrito. */}
      <div role="tabpanel" id="cue-panel-cuentas" aria-labelledby="cue-pestana-cuentas" hidden={pestana !== "cuentas"} className="flex flex-col gap-4">
        {cuentas.carga.cargando ? (
          <div className="caja"><Esqueleto filas={2} /></div>
        ) : cuentas.carga.fallo ? (
          <div className="caja"><AvisoFallo tipo={cuentas.carga.fallo} reintentar={cuentas.recargar} /></div>
        ) : lista.length === 0 ? (
          <Vacio className="caja" texto={t("cue.vacio")} boton={t("cue.conectar")} onClick={() => setConectando(true)} />
        ) : (
          <div className="cuentas">
            {lista.map((c) => (
              <TarjetaCuenta
                key={c.id}
                cuenta={c}
                sub={c.zernio_cuenta_id ? <SeguidoresDe id={c.id} /> : null}
                falta={<ZernioLocal cuenta={c} alGuardar={(v) => void guardarZernio(c, v)} />}
                ajustes={
                  <>
                    {c.zernio_cuenta_id && <ZernioLocal cuenta={c} alGuardar={(v) => void guardarZernio(c, v)} />}
                    <MetasCuenta cuenta={c} alGuardar={(campo, v) => void guardarMeta(c, campo, v)} />
                    {selectorUbicacion(c, (v) => void elegirDeCuenta(c.id, v))}
                    <QuitarCuenta cuenta={c} alQuitar={() => void quitarCuenta(c)} />
                  </>
                }
              />
            ))}
          </div>
        )}
      </div>

      <div role="tabpanel" id="cue-panel-ubicaciones" aria-labelledby="cue-pestana-ubicaciones" hidden={pestana !== "ubicaciones"} className="caja">
        <h2 className="mb-1 flex items-center gap-2 text-[18px] font-semibold tracking-[-.02em]">{t("a.cue_ubi_titulo")}</h2>
        <p className="sub mb-3">{t("a.cue_ubi_sub")}</p>
        {!ubicaciones.carga.cargando && ubicaciones.carga.fallo ? (
          <AvisoFallo tipo={ubicaciones.carga.fallo} reintentar={ubicaciones.recargar} />
        ) : (
          <label className="mb-4 flex flex-col gap-1.5">
            <span className={ET}>{t("a.cue_ubi_marca")}</span>
            <select value={deMarca ?? ""} onChange={(e) => void elegirDeMarca(e.target.value)} className="max-w-full sm:max-w-md">
              <option value="">{t("a.cue_ubi_ninguna")}</option>
              {opciones}
            </select>
            {ubis.length === 0 && !ubicaciones.carga.cargando && <span className="sub">{t("a.cue_ubi_vacio")}</span>}
          </label>
        )}
        {ubis.length > 0 && (
          <div className="mb-4">
            <h3 className="titulo-seccion mb-2">{t("a.cue_ubi_lista")}</h3>
            <ul className="flex flex-col gap-2">
              {ubis.map((u) => (
                <li key={u.id} className="fila flex-wrap">
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{textoUbicacion(u)}</span>
                  {quitando === u.id ? (
                    <>
                      <span className="sub w-full sm:w-auto">{t("a.cue_ubi_quitar_seguro", { nombre: textoUbicacion(u) })}</span>
                      <button type="button" className="btn btn-peligro btn-peq" onClick={() => void quitarUbicacion(u)}>{t("a.cue_ubi_quitar_si")}</button>
                      <button type="button" className="btn btn-borde btn-peq" onClick={() => setQuitando(null)}>{t("b.vid.cancelar")}</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-borde btn-peq" aria-label={`${t("a.cue_ubi_quitar")} ${textoUbicacion(u)}`} onClick={() => setQuitando(u.id)}>{t("a.cue_ubi_quitar")}</button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="border-t border-[var(--borde)] pt-4">
          <h3 className="titulo-seccion mb-3">{t("a.cue_ubi_anadir")}</h3>
          <form className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e) => void crearUbicacion(e)}>
            {campo("ciudad", 80, { required: true })}
            {campo("estado", 80)}
            {campo("pais", 80, { required: true })}
            {campo("codigo", 20)}
            <p className="sub sm:col-span-2">{t("a.cue_ubi_metadatos")}</p>
            {/* Diseño 2026-12-19: las coordenadas son opcionales; sin ellas el vídeo sale sin GPS. */}
            <details className="sm:col-span-2">
              <summary className="cursor-pointer text-[13px] font-semibold">{t("a.cue_ubi_avanzado")}</summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {campo("latitud", 20, { inputMode: "decimal", placeholder: "20.6597" })}
                {campo("longitud", 20, { inputMode: "decimal", placeholder: "-105.2253" })}
                <p className="sub sm:col-span-2">{t("a.cue_ubi_ayuda")}</p>
              </div>
            </details>
            <div className="fila sm:col-span-2">
              <span className="sp" />
              <button type="submit" className="btn btn-borde" disabled={guardandoUbi || !campos.ciudad.trim() || !campos.pais.trim()}>
                <MapPin />
                {guardandoUbi ? t("a.cue_guardando") : t("a.cue_ubi_boton")}
              </button>
            </div>
          </form>
        </div>
      </div>

      {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
      {hecha && <p role="status" className="aviso-caja info">{hecha}</p>}

      {conectando && (
        <VentanaF2 titulo={t("cue.conectar_titulo")} icono={Link2} alCerrar={() => setConectando(false)}>
          <FormConectar
            alHecho={(usuario) => {
              setConectando(false);
              avisar(null, t("a.cue_hecha", { usuario }));
              setPestana("cuentas");
              cuentas.refrescar(); // F7-41
            }}
            alCancelar={() => setConectando(false)}
          />
        </VentanaF2>
      )}
    </MarcoAjustes>
  );
}

/**
 * El alta en 3 pasos (red, usuario, código de Zernio), sin ventana para poder pintarlo en pruebas. Solo
 * Instagram (la API no deja otra).
 */
export function FormConectar({ alHecho, alCancelar }: { alHecho: (usuario: string) => void; alCancelar: () => void }) {
  const { t } = useIdioma();
  const [usuario, setUsuario] = useState("");
  const [zernio, setZernio] = useState("");
  const [ayuda, setAyuda] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pasos: [string, boolean][] = [
    [t("cue.paso_red"), true],
    [t("cue.paso_usuario"), !!usuario.trim()],
    [t("cue.paso_zernio"), !!zernio.trim()],
  ];
  const actual = pasos.findIndex(([, hecho]) => !hecho);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    const cuerpo = cuerpoCuenta(usuario, zernio);
    const r = await llamar<{ cuenta: { usuario: string } }>("/api/cuentas", { metodo: "POST", cuerpo });
    setGuardando(false);
    if (r.error) return setError(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    alHecho(r.datos.cuenta.usuario);
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void enviar(e)} data-form-conectar>
      <ol className="conectar-pasos" aria-label={t("cue.conectar_titulo")}>
        {pasos.map(([texto, hecho], i) => (
          <li key={texto} className={`paso ${i === actual ? "va" : hecho ? "hecho" : ""}`} aria-current={i === actual ? "step" : undefined}>
            <i>{i + 1}</i>
            {texto}
          </li>
        ))}
      </ol>
      <fieldset className="flex flex-wrap gap-2">
        <legend className={`${ET} mb-1.5`}>{t("v2.f3a.red")}</legend>
        <label className="chip min-h-9 cursor-pointer gap-2">
          <input type="radio" name="red" value="instagram" defaultChecked className="!w-auto" />
          <span className="red ig !h-5 !w-5 !text-[8px]" aria-hidden="true">IG</span>
          {t("v2.f3a.red_instagram")}
        </label>
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className={ET}>{t("v2.f3a.usuario")}</span>
        <input value={usuario} onChange={(e) => setUsuario(e.target.value)} required maxLength={51} autoComplete="off" spellCheck={false} placeholder={t("a.cue_usuario_ejemplo")} aria-describedby="ayuda-usuario-conectar" />
        <span id="ayuda-usuario-conectar" className="sub">{t("a.cue_usuario_ayuda")}</span>
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2">
          <label htmlFor="conectar-zernio" className={ET}>{t("cue.paso_zernio")}</label>
          <button type="button" className="text-[12px] font-semibold text-[var(--enfasis)] underline-offset-2 hover:underline" aria-expanded={ayuda} aria-controls="conectar-zernio-ayuda" onClick={() => setAyuda(!ayuda)}>
            {t("cue.donde")}
          </button>
        </span>
        <input id="conectar-zernio" value={zernio} onChange={(e) => setZernio(e.target.value)} maxLength={100} autoComplete="off" spellCheck={false} placeholder="66b2e19d8c3f5a7e9d0b1c2d" />
        <p id="conectar-zernio-ayuda" className="sub" hidden={!ayuda}>{t("cue.donde_ayuda")}</p>
      </div>
      {error && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{error}</p>}
      <div className="fila mt-2">
        <span className="sp" />
        <button type="button" className="btn btn-borde" onClick={alCancelar}>{t("cue.cancelar")}</button>
        <button type="submit" className="btn btn-primario" disabled={guardando || !usuario.trim()}>
          <Plug aria-hidden="true" />
          {guardando ? t("a.cue_guardando") : t("cue.falta_boton")}
        </button>
      </div>
    </form>
  );
}

/** Tarjeta de una cuenta (maqueta v3 `.cuenta`): avatar con la red, @usuario, una línea debajo y el estado en un chip. */
function TarjetaCuenta({ cuenta: c, sub, falta, ajustes }: { cuenta: Cuenta; sub: React.ReactNode; falta: React.ReactNode; ajustes: React.ReactNode }) {
  const { t } = useIdioma();
  const redTexto = t(`v2.f3a.red_${c.red}` as ClaveTexto);
  const lista = !!c.zernio_cuenta_id && c.estado === "activa";
  return (
    <article className="caja cuenta" data-cuenta={c.id}>
      <div className="flex items-center gap-3">
        <span className="avatar">
          <span aria-hidden="true">{c.usuario.charAt(0)}</span>
          <span className={`red ${SIGLA[c.red]}`} role="img" aria-label={redTexto} title={redTexto}>{SIGLA[c.red].toUpperCase()}</span>
        </span>
        <div className="min-w-0 flex-1">
          <b className="block min-w-0 [overflow-wrap:break-word]">@<UsuarioPartible usuario={c.usuario} /></b>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {!c.zernio_cuenta_id ? (
          <span className="chip aviso flex-none" data-estado>{t("cue.sin_conectar")}</span>
        ) : (
          <span className={`chip ${lista ? "ok" : "aviso"} flex-none`} data-estado>
            {lista && <CircleCheck className="i14" aria-hidden="true" />}
            {lista ? t("cue.lista") : t(`a.cue_estado_${c.estado}`)}
          </span>
        )}
      </div>
      {!c.zernio_cuenta_id && falta}
      <details>
        <summary><SlidersHorizontal className="i14" aria-hidden="true" />{t("cue.ajustes")}</summary>
        <div className="flex flex-col gap-3">{ajustes}</div>
      </details>
    </article>
  );
}

/** Los seguidores según Zernio (lectura gratis, GET /api/cuentas/:id/seguidores); nada si no se saben. */
function SeguidoresDe({ id }: { id: string }) {
  const { t, idioma } = useIdioma();
  const r = useCarga<{ seguidores: number | null }>(`/api/cuentas/${encodeURIComponent(id)}/seguidores`);
  const n = r.carga.cargando ? null : (r.carga.datos?.seguidores ?? null);
  return n === null ? null : <span data-seguidores>{t("cue.seguidores", { n: n.toLocaleString(idioma === "en" ? "en-GB" : "es-ES") })}</span>;
}

/**
 * Local (F7-33): el id de la cuenta en Zernio, con su campo. Si falta, sale en la tarjeta con el aviso «falta conectarla»;
 * si ya está, va en los ajustes para poder corregirlo. Vacío o sin cambios no se manda.
 */
function ZernioLocal({ cuenta: c, alGuardar }: { cuenta: Cuenta; alGuardar: (valor: string) => void }) {
  const { t } = useIdioma();
  const [valor, setValor] = useState(c.zernio_cuenta_id ?? "");
  const [ayuda, setAyuda] = useState(false);
  const falta = !c.zernio_cuenta_id;
  const cambiado = !!valor.trim() && valor.trim() !== (c.zernio_cuenta_id ?? "");
  return (
    <div className="flex flex-col gap-2">
      <form
        className={falta ? "falta flex-wrap" : "flex flex-wrap items-center gap-2"}
        onSubmit={(e) => {
          e.preventDefault();
          if (cambiado) alGuardar(valor);
        }}
      >
        {falta && <Plug className="i14 flex-none" aria-hidden="true" />}
        <span className={falta ? "min-w-[9rem] flex-1" : `${ET} w-full`}>{t(falta ? "cue.falta" : "cue.zernio_id")}</span>
        <input
          data-zernio
          aria-label={t("v2.f3a.zernio_de", { usuario: c.usuario })}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 !py-1.5"
        />
        <button type="submit" className="btn btn-borde btn-peq" disabled={!cambiado}>{t(falta ? "cue.falta_boton" : "cue.zernio_guardar")}</button>
        <button type="button" className="btn btn-borde btn-peq" aria-expanded={ayuda} onClick={() => setAyuda(!ayuda)}>{t("cue.donde")}</button>
      </form>
      {ayuda && <p className="sub">{t("cue.donde_ayuda")}</p>}
    </div>
  );
}

/** Local (F7-33): «Quitar cuenta», que pide confirmar en la propia tarjeta (como las ubicaciones). */
function QuitarCuenta({ cuenta: c, alQuitar }: { cuenta: Cuenta; alQuitar: () => void }) {
  const { t } = useIdioma();
  const [seguro, setSeguro] = useState(false);
  if (!seguro) {
    return (
      <div>
        <button type="button" className="btn btn-borde btn-peq" onClick={() => setSeguro(true)}>{t("cue.quitar")}</button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="sub w-full">{t("cue.quitar_seguro", { usuario: c.usuario })}</span>
      <button type="button" className="btn btn-peligro btn-peq" onClick={alQuitar}>{t("cue.quitar_si")}</button>
      <button type="button" className="btn btn-borde btn-peq" onClick={() => setSeguro(false)}>{t("cue.cancelar")}</button>
    </div>
  );
}

/** Las dos metas diarias de una cuenta (enteros 0–50; vacío = sin meta). La `key` rehace los campos si la API cambia el valor. */
function MetasCuenta({ cuenta: c, alGuardar }: { cuenta: Cuenta; alGuardar: (campo: "meta_reels_dia" | "meta_trials_dia", valor: string) => void }) {
  const { t } = useIdioma();
  const campo = (clave: "meta_reels_dia" | "meta_trials_dia", rotulo: ClaveTexto) => (
    <label className="flex items-center gap-2">
      <input
        key={`${c.id}-${clave}-${c[clave] ?? ""}`}
        type="number"
        min={0}
        max={50}
        step={1}
        inputMode="numeric"
        defaultValue={c[clave] ?? ""}
        onBlur={(e) => e.currentTarget.checkValidity() && alGuardar(clave, e.currentTarget.value)}
        aria-label={t("a.cue_meta_de", { meta: t(rotulo), usuario: c.usuario })}
        className="w-16 !py-1.5"
      />
      <span className="sub">{t(rotulo)}</span>
    </label>
  );
  return (
    <div className="flex flex-col gap-1.5" data-metas>
      {campo("meta_reels_dia", "a.cue_meta_reels")}
      {campo("meta_trials_dia", "a.cue_meta_trials")}
    </div>
  );
}
