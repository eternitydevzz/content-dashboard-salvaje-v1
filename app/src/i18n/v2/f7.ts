// Textos de la fase f7 de la v2. Solo los toca el agente de esa fase. Claves «v2.f7.*», en los dos idiomas.
// Excepción: los tipos de actividad de las rutas nuevas de F7 van con la clave que pide Logs (a5.act.<tipo>, claveActividad).
export const es = {
  "v2.f7.add_sub": "Sube el spec del estilo, una muestra corta y, si la tienes, su transcripción. Al añadirlo, la app lo valida sola con una prueba: solo si pasa sale en el menú.",
  "v2.f7.auto_transcribiendo": "«{nombre}» · paso 1 de 2: transcribiendo la muestra. Después se valida solo.",
  "v2.f7.auto_validando": "«{nombre}» · validando: prueba del estilo con su muestra. Solo si pasa sale en el menú.",
  "v2.f7.auto_validado": "«{nombre}» pasó la validación: ya sale en el menú.",
  "v2.f7.auto_no_pasa": "«{nombre}» no pasó la validación: {error}. Corrígelo y pulsa «Validar» en la lista.",
  "v2.f7.auto_no_lanzada": "No se pudo empezar la validación de «{nombre}»: {error}. Pulsa «Validar» en la lista.",
  "a5.act.estilo_carpetas": "Ver las carpetas de estilos",
  "a5.act.estilo_carpeta": "Mover un estilo de carpeta",
  "a5.act.estilo_publicar": "Publicar un estilo en el central",
  "a5.act.estilo_sincronizar": "Bajar los estilos del central",
};
export const en: typeof es = {
  "v2.f7.add_sub": "Upload the style spec, a short sample and, if you have it, its transcript. Once added, the app validates it on its own with a test: it only shows up in the menu if it passes.",
  "v2.f7.auto_transcribiendo": "“{nombre}” · step 1 of 2: transcribing the sample. It is validated automatically afterwards.",
  "v2.f7.auto_validando": "“{nombre}” · validating: testing the style with its sample. It only shows up in the menu if it passes.",
  "v2.f7.auto_validado": "“{nombre}” passed validation: it now shows up in the menu.",
  "v2.f7.auto_no_pasa": "“{nombre}” did not pass validation: {error}. Fix it and press “Validate” in the list.",
  "v2.f7.auto_no_lanzada": "Validation of “{nombre}” could not start: {error}. Press “Validate” in the list.",
  "a5.act.estilo_carpetas": "View the style folders",
  "a5.act.estilo_carpeta": "Move a style to another folder",
  "a5.act.estilo_publicar": "Publish a style on the central server",
  "a5.act.estilo_sincronizar": "Download styles from the central server",
};
