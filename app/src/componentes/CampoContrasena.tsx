"use client";
// El campo de contraseña de toda la app: un <input> normal (recibe todo lo que recibiría) con el ojito a la derecha para
// enseñarla u ocultarla, como en cualquier app. Es un botón (no envía el formulario) con aria-pressed y nombre en es/en.
import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useIdioma } from "./Idioma";

export function CampoContrasena({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const { t } = useIdioma();
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input
        // F1-8: el aviso de «demasiado corta» lo pone el navegador en SU idioma; aquí, en el de la app.
        onInvalid={(e) => e.currentTarget.setCustomValidity(e.currentTarget.validity.tooShort ? t("v2.contrasena.corta", { n: e.currentTarget.minLength }) : "")}
        onInput={(e) => e.currentTarget.setCustomValidity("")}
        {...props}
        type={visible ? "text" : "password"} className={`${className ?? ""} pr-11`.trim()}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        aria-label={t(visible ? "v2.contrasena.ocultar" : "v2.contrasena.mostrar")}
        title={t(visible ? "v2.contrasena.ocultar" : "v2.contrasena.mostrar")}
        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[var(--texto-2)] hover:text-[var(--texto)] focus-visible:outline-2 focus-visible:outline-[var(--primario)]"
      >
        {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </span>
  );
}
