"use client";
// «Nuevo carrusel» (C5; D.7: dentro de una ventana): dos opciones. «Copiar de Instagram»: enlace → vista previa del gasto
// (1 crédito de ScrapeCreators + Claude) → confirmar → 202 { trabajo_id, carrusel_id } y se abre su detalle, que sigue el
// trabajo. «Mi guion»: título + guion en bloques «SLIDE n» → 201 { carrusel } y se abre su detalle (no gasta). B3: con
// «Con mi plantilla (gratis)» el motor monta además los slides en local, sin Codex.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PenLine, Search } from "lucide-react";
import type { CarruselPublico } from "@/contratos/tipos";
import { llamar } from "@/lib/llamar";
import { bloquesGuion, MAX_LAMINAS, mensajeErrorCarrusel, pareceCarruselInstagram } from "@/lib/carruseles-ui";
import { CajaGasto, useDosPasos } from "./KConfirmarGasto";
import { useIdioma } from "./Idioma";

type Modo = "instagram" | "guion";
type Imagenes = "codex" | "plantilla";

export const rutaCarrusel = (id: string) => `/carruseles/${encodeURIComponent(id)}`;

/** Opciones con círculo (pieza `rad` de la maqueta): una elegida; con las flechas se cambia, como en cualquier grupo de radios. */
export function Opciones<T extends string>({ nombre, valor, opciones, alCambiar, disabled }: { nombre: string; valor: T; opciones: { v: T; titulo: string; ayuda?: string }[]; alCambiar: (v: T) => void; disabled?: boolean }) {
  function flechas(e: React.KeyboardEvent<HTMLDivElement>) {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!paso || disabled) return;
    e.preventDefault();
    const i = (opciones.findIndex((o) => o.v === valor) + paso + opciones.length) % opciones.length;
    alCambiar(opciones[i].v);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[i]?.focus();
  }
  return (
    <div className="pila j" role="radiogroup" aria-label={nombre} onKeyDown={flechas}>
      {opciones.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={valor === o.v} tabIndex={valor === o.v ? 0 : -1} className="rad" disabled={disabled} data-opcion={o.v} onClick={() => alCambiar(o.v)}>
          <span><b>{o.titulo}</b>{o.ayuda && <small>{o.ayuda}</small>}</span>
        </button>
      ))}
    </div>
  );
}

/** B3: cómo salen las imágenes de un carrusel desde un guion. */
export function ElegirImagenes({ valor, alCambiar }: { valor: Imagenes; alCambiar: (v: Imagenes) => void }) {
  const { t } = useIdioma();
  return (
    <div className="mt">
      <span className="et" aria-hidden="true">{t("v2.b3.imagenes")}</span>
      <Opciones
        nombre={t("v2.b3.imagenes")}
        valor={valor}
        alCambiar={alCambiar}
        opciones={[
          { v: "plantilla", titulo: t("v2.b3.plantilla"), ayuda: t("v2.b3.plantilla_ayuda") },
          { v: "codex", titulo: t("v2.b3.codex"), ayuda: t("v2.b3.codex_ayuda") },
        ]}
      />
    </div>
  );
}

export function KNuevoCarrusel() {
  const { t, idioma } = useIdioma();
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("instagram");
  const [enlace, setEnlace] = useState("");
  const [titulo, setTitulo] = useState("");
  const [guion, setGuion] = useState("");
  const [imagenes, setImagenes] = useState<Imagenes>("codex");
  const [creando, setCreando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  // El paso con gasto va contra /api/carruseles: vista previa en /api/carruseles/vista-previa.
  const dos = useDosPasos<{ trabajo_id: string; carrusel_id: string }>(
    "/api/carruseles",
    (r) => router.push(rutaCarrusel(r.carrusel_id)),
    (_e, texto) => setFallo(texto),
  );

  const enlaceMal = enlace.trim() !== "" && !pareceCarruselInstagram(enlace);
  const bloques = bloquesGuion(guion);

  async function verCoste(ev: React.FormEvent) {
    ev.preventDefault();
    setFallo(null);
    if (!pareceCarruselInstagram(enlace)) return setFallo(t("car.enlace_mal"));
    // La vista previa recibe el enlace; la confirmación, el modo (la API guarda el enlace con el token).
    await dos.pedir({ enlace: enlace.trim() });
  }

  async function confirmarInstagram() {
    // Regla 56: la confirmación lleva solo el modo (el enlace va con el token de la vista previa).
    await dos.confirmar({ modo: "instagram" });
  }

  async function crearGuion(ev: React.FormEvent) {
    ev.preventDefault();
    setFallo(null);
    if (bloques === 0) return setFallo(t("car.err.guion_sin_slides"));
    if (bloques > MAX_LAMINAS) return setFallo(t("car.guion_demasiadas", { n: bloques }));
    setCreando(true);
    const r = await llamar<{ carrusel: CarruselPublico }>("/api/carruseles", { metodo: "POST", cuerpo: { modo: "guion", titulo: titulo.trim(), guion, imagenes } });
    setCreando(false);
    if (r.error) return setFallo(mensajeErrorCarrusel(r.error, idioma));
    router.push(rutaCarrusel(r.datos.carrusel.id));
  }

  return (
    <div data-car-nuevo>
      <div className="mt">
        <Opciones
          nombre={t("d7.piezas.car_de_donde")}
          valor={modo}
          alCambiar={(m) => {
            setModo(m);
            setFallo(null);
            dos.cancelar();
          }}
          opciones={[
            { v: "guion", titulo: t("d7.piezas.car_mi_guion"), ayuda: t("d7.piezas.car_mi_guion_ayuda") },
            { v: "instagram", titulo: t("car.nuevo_instagram"), ayuda: t("d7.piezas.car_instagram_ayuda") },
          ]}
        />
      </div>

      {modo === "instagram" ? (
        <form onSubmit={verCoste} className="flex flex-col" noValidate>
          <label className="et" htmlFor="car-enlace">{t("car.enlace")}</label>
          <input
            id="car-enlace"
            className="campo"
            type="url"
            inputMode="url"
            value={enlace}
            onChange={(e) => setEnlace(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            placeholder="https://www.instagram.com/p/…"
            aria-describedby="car-enlace-ayuda"
            aria-invalid={enlaceMal || undefined}
            disabled={!!dos.previa}
          />
          <p id="car-enlace-ayuda" className="ay">{enlaceMal ? t("car.enlace_mal") : t("car.enlace_ayuda")}</p>
          {!dos.previa && (
            <button className="btn btn-primario mt2 w-full" data-car-ver-coste disabled={dos.preparando || !enlace.trim() || enlaceMal}>
              <Search aria-hidden="true" />
              {dos.preparando ? t("car.preparando") : t("car.ver_coste")}
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={crearGuion} className="flex flex-col" noValidate>
          <label className="et" htmlFor="car-titulo">{t("car.guion_titulo")}</label>
          <input id="car-titulo" className="campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} autoComplete="off" />
          <label className="et" htmlFor="car-guion">{t("car.guion")}</label>
          <textarea
            id="car-guion"
            value={guion}
            onChange={(e) => setGuion(e.target.value)}
            rows={9}
            className="campo font-mono text-[13px]"
            placeholder={"SLIDE 1\n…\n\nSLIDE 2\n…"}
            aria-describedby="car-guion-ayuda car-guion-cuenta"
          />
          <p id="car-guion-ayuda" className="ay">{t("car.guion_ayuda")}</p>
          <p id="car-guion-cuenta" className={`mt-1 tabular-nums ${bloques > MAX_LAMINAS ? "aviso-caja" : "ay"}`} aria-live="polite">
            {bloques > MAX_LAMINAS ? t("car.guion_demasiadas", { n: bloques }) : bloques > 0 ? t("car.guion_bloques", { n: bloques }) : guion.trim() ? t("car.guion_sin_bloques") : ""}
          </p>
          <ElegirImagenes valor={imagenes} alCambiar={setImagenes} />
          <button className="btn btn-primario mt2 w-full" data-car-crear disabled={creando || !titulo.trim() || bloques === 0 || bloques > MAX_LAMINAS}>
            <PenLine aria-hidden="true" />
            {creando ? t("car.creando") : t("car.crear")}
          </button>
        </form>
      )}

      {dos.previa && modo === "instagram" && (
        <div className="mt-3">
          <CajaGasto previa={dos.previa} enviando={dos.enviando} alConfirmar={() => void confirmarInstagram()} alCancelar={dos.cancelar} />
        </div>
      )}
      <p className="ay">{t("car.reglas_laminas")}</p>
      {fallo && <p role="alert" className="aviso-caja mt-3 [overflow-wrap:anywhere]">{fallo}</p>}
    </div>
  );
}
