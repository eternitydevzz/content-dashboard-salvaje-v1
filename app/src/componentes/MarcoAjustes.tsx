"use client";
// D.7 · Marco común de Ajustes (docs/maqueta-nueva.html): el título, el índice con los 7 temas y, a su derecha, el tema abierto.
// Es la puerta a Cuentas, Mi marca, Este ordenador y Actividad, que ya no salen en el menú.
import Link from "next/link";
import { BadgeCheck, FileText, HardDrive, Link2, ScrollText, Send, User, type LucideIcon } from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";
import { ROLES, type Rol } from "@/lib/central/tipos";
import { useIdioma } from "./Idioma";
import { rutaDe } from "./navegacion";
import { pantallasDe } from "./navegacion-v2";
import { Pantalla } from "./Pantalla";
import { useCarga } from "./useCarga";

export type TemaAjustes = "conexiones" | "cuentas" | "marca" | "reglas" | "perfil" | "sistema" | "logs";

const TEMAS: { id: TemaAjustes; href: string; clave: ClaveTexto; icono: LucideIcon }[] = [
  { id: "conexiones", href: "/ajustes", clave: "d7.ajustes.conexiones", icono: Link2 },
  { id: "cuentas", href: "/cuentas", clave: "nav.cuentas", icono: Send },
  { id: "marca", href: "/marca", clave: "nav.marca", icono: BadgeCheck },
  { id: "reglas", href: "/ajustes#reglas", clave: "d7.ajustes.reglas", icono: FileText },
  { id: "perfil", href: "/ajustes#perfil", clave: "d7.ajustes.perfil", icono: User },
  { id: "sistema", href: "/sistema", clave: "d7.ajustes.ordenador", icono: HardDrive },
  { id: "logs", href: "/logs", clave: "d7.ajustes.actividad", icono: ScrollText },
];

/** Los temas que se ven: con rol (modo central), solo las pantallas que ese rol puede abrir. */
export function temasDe(rol: Rol | null): TemaAjustes[] {
  const suyas = rol && new Set(pantallasDe(rol).map((e) => rutaDe(e.href)));
  return TEMAS.filter((x) => !suyas || suyas.has(rutaDe(x.href))).map((x) => x.id);
}

/** `alElegir`: dentro de /ajustes, cambia de tema sin salir de la pantalla. */
export function MarcoAjustes({ aqui, texto, alElegir, children }: { aqui: TemaAjustes; texto?: React.ReactNode; alElegir?: (tema: TemaAjustes) => void; children: React.ReactNode }) {
  const { t } = useIdioma();
  const { carga } = useCarga<{ modo?: string; rol?: string | null }>("/api/sesion");
  const sesion = carga.cargando ? null : carga.datos;
  const rol = sesion?.modo === "central" && ROLES.includes(sesion.rol as Rol) ? (sesion.rol as Rol) : null;
  const suyos = temasDe(rol);
  return (
    <Pantalla titulo="nav.ajustes" texto={texto}>
      <div className="aj">
        <nav className="aj-nav" aria-label={t("nav.ajustes")}>
          {TEMAS.filter((x) => suyos.includes(x.id)).map(({ id, href, clave, icono: Icono }) => (
            <Link key={id} href={href} aria-current={aqui === id ? "page" : undefined} onClick={() => alElegir?.(id)}>
              <Icono aria-hidden="true" />
              {t(clave)}
            </Link>
          ))}
        </nav>
        <div className="pila">{children}</div>
      </div>
    </Pantalla>
  );
}
