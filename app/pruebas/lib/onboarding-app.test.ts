// Onboarding de la app: a quién le sale, en qué orden pregunta y qué usuario de Instagram acepta.
import { describe, expect, it } from "vitest";
import { PASOS_APP, tocaOnboardingApp, usuarioInstagram } from "@/componentes/OnboardingApp";

const URL_BASE = "http://127.0.0.1:4317/bienvenida";

describe("tocaOnboardingApp", () => {
  it("sale la primera vez en local y con la sesión abierta", () => {
    expect(tocaOnboardingApp({ hay_cuenta: false, sesion_abierta: false }, URL_BASE)).toBe(true);
    expect(tocaOnboardingApp({ hay_cuenta: true, sesion_abierta: true }, URL_BASE)).toBe(true);
  });
  it("no sale al volver a entrar, en modo central ni con una invitación", () => {
    expect(tocaOnboardingApp({ hay_cuenta: true, sesion_abierta: false }, URL_BASE)).toBe(false);
    expect(tocaOnboardingApp({ modo: "central", hay_cuenta: true, sesion_abierta: true }, URL_BASE)).toBe(false);
    expect(tocaOnboardingApp({ hay_cuenta: false }, `${URL_BASE}?unirme=x`)).toBe(false);
    expect(tocaOnboardingApp({ hay_cuenta: false }, `${URL_BASE}#access_token=x&type=invite`)).toBe(false);
  });
});

it("los pasos van en orden y cada bloque va seguido", () => {
  expect(PASOS_APP.map((p) => p.id)).toEqual(["cuenta", "clave", "nombre", "color", "cliente", "logo", "conexiones", "redes", "ubicacion"]);
  const bloques = PASOS_APP.map((p) => p.b);
  expect(bloques).toEqual([...bloques].sort());
});

it("usuarioInstagram limpia la arroba y rechaza lo que no vale", () => {
  expect(usuarioInstagram(" @Mi.Cuenta_1 ")).toBe("mi.cuenta_1");
  for (const mal of ["", "@", "con espacio", "https://instagram.com/reel/x", "https://tiktok.com/@x", "a".repeat(31)]) expect(usuarioInstagram(mal)).toBeNull();
});
