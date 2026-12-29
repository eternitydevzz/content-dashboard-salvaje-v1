# Inventario de la app: modo local y modo equipo

> **V1 (29-dic-2026): aquí ya no existe la parte de equipo** (servidor central, roles, clientes, clippers, revisión y pagos). Lo que abajo dice «solo equipo» está borrado; las tablas y las cuentas son de antes de quitarlo.

- Fecha: 27-dic-2026. **Puesto al día el 28-dic-2026 en `4666d8c`** con las pantallas, rutas y componentes nuevos y la ruta borrada.
- Commit de partida: 347abae
- Cuentas reales: **32 pantallas, 190 rutas de la API y 122 archivos de componentes** (344 en total)
- Aviso: las líneas citadas en «Prueba» son del 27-dic. Tras el rediseño del 28-dic (bloque D) muchas se han movido; el archivo citado sigue siendo el bueno.

Órdenes con las que se sacaron, desde la raíz del repo:

```
find app/src/app -name page.tsx | wc -l          # 32
find app/src/app -name route.ts | wc -l          # 190
find app/src/componentes -type f | wc -l         # 122
```

## Cómo leerlo

- El modo lo decide `hayCentral()`. **Local** es sin servidor central; **equipo**, con él. Este inventario no dice qué es v1 y qué es v2: eso lo marca Cristian.
- **Solo local / solo equipo:** lo que hace el archivo solo sirve, o solo se llega a ello, en ese modo.
- **Las dos:** se usa en los dos modos. La prueba es la línea que mira el modo o un uso que llega a los dos menús.
- **Dudosa:** la prueba no basta para decidir. El motivo está al final.
- Las rutas de «Prueba» empiezan en `app/src/` (`cli/…` empieza en la raíz). La flecha → significa «que a su vez usa».
- El menú de equipo se cita por la línea del superadmin; los demás roles ven menos pantallas.
- Todo sale de leer el código. No se ha abierto la app.

## Resumen

| Tipo | solo local | solo equipo | las dos | dudosa | Total |
|---|---:|---:|---:|---:|---:|
| Pantallas | 0 | 9 | 23 | 0 | 32 |
| Rutas de la API | 6 | 37 | 145 | 2 | 190 |
| Menús | 1 | 1 | 0 | 0 | 2 |
| Onboardings | 1 | 1 | 1 | 0 | 3 |
| Componentes | 4 | 21 | 92 | 0 | 117 |
| **Total** | **12** | **69** | **261** | **2** | **344** |

Los 122 archivos de componentes son 2 menús, 3 onboardings y 117 componentes.

## Pantallas

| Tipo | Archivo | Qué hace | Modo | Prueba |
|---|---|---|---|---|
| pantalla | `app/src/app/ajustes/page.tsx` | Ajustes: conexiones, idioma, tope de créditos y, según el modo, perfil, contraseña o servidor | las dos | menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/bienvenida/page.tsx` | Entrada y onboarding de la primera vez | las dos | `componentes/OnboardingApp.tsx:24`: en local puede salir el onboarding de preguntas; con central, la entrada de siempre |
| pantalla | `app/src/app/brutos/page.tsx` | «Mis brutos» del cliente final: comparte enlaces de sus vídeos con el equipo | solo equipo | menú de equipo, rol usuario `componentes/navegacion-v2.ts:91`; en local solo avisa: `componentes/BVideos.tsx:266` |
| pantalla | `app/src/app/calendario/page.tsx` | Calendario: ver, crear y mover publicaciones por cuenta | las dos | menú local `componentes/navegacion.ts` · menú de equipo `componentes/navegacion-v2.ts` |
| pantalla | `app/src/app/carruseles/[id]/page.tsx` | Detalle de un carrusel: ficha, imágenes, descripción y cierre | las dos | detalle de /carruseles: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86`; el detalle cuenta como su pantalla `componentes/navegacion-v2.ts:119` |
| pantalla | `app/src/app/carruseles/page.tsx` | Lista de carruseles, crear uno nuevo y kit de marca | las dos | menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/clientes/page.tsx` | Tarjetas de los clientes de la agencia y alta de cliente | solo equipo | `componentes/navegacion-v2.ts:133`: en local no se monta; menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/clippers/page.tsx` | Tabla de clippers del cliente elegido | solo equipo | `componentes/navegacion-v2.ts:133`: en local no se monta; menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/competencia/page.tsx` | Cuentas vigiladas, lo más viral y «Tú contra ellos» | las dos | menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/contrasena-nueva/page.tsx` | Página a la que lleva el email de cambiar contraseña | solo equipo | su API da 404 sin central: `app/api/central/contrasena-nueva/route.ts:17` |
| pantalla | `app/src/app/cuentas/page.tsx` | Cuentas propias que publican y sus ubicaciones | las dos | menú local `componentes/navegacion.ts:66` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/equipo/page.tsx` | Personas del cliente, roles, invitaciones y solicitudes | solo equipo | `componentes/navegacion-v2.ts:133`: en local no se monta; menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/estilos/page.tsx` | Copiar el estilo de un reel y galería de estilos | las dos | menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/fijados/page.tsx` | Imágenes estilo YouTube para fijar en el perfil | las dos | menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/formacion/page.tsx` | Lecciones para el equipo | solo equipo | `componentes/navegacion-v2.ts:133`: en local no se monta; menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/guiones/page.tsx` | Sacar un guion de un vídeo viral y ver los guardados | las dos | menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/jugo/[id]/page.tsx` | Ficha de un paquete de «Sacar todo el jugo» | las dos | menú local `componentes/navegacion.ts` (grupo Crear) · menú de equipo `componentes/navegacion-v2.ts` (roles con «Crear»), desde el 28-dic |
| pantalla | `app/src/app/jugo/page.tsx` | Lista de paquetes de «Sacar todo el jugo» | las dos | menú local `componentes/navegacion.ts` (grupo Crear) · menú de equipo `componentes/navegacion-v2.ts` (roles con «Crear»), desde el 28-dic |
| pantalla | `app/src/app/logs/page.tsx` | Actividad y errores | las dos | menú local `componentes/navegacion.ts:77` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/maestro/page.tsx` | Maestro: se le pregunta y contesta con el CLI de Claude | las dos | `componentes/Cabecera.tsx` (mascota) · abierta a todos los roles en `componentes/navegacion-v2.ts` (SIN_ENTRADA) |
| pantalla | `app/src/app/marca/page.tsx` | Mi marca: perfil, logo, colores, música y documentos | las dos | menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/metricas/page.tsx` | Métricas de lo publicado | las dos | menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/page.tsx` | Inicio: elige el de local o el de equipo | las dos | `app/page.tsx:12` |
| pantalla | `app/src/app/pagos/page.tsx` | Pagos por clipper y mes | solo equipo | `componentes/navegacion-v2.ts:133`: en local no se monta; menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/publicado/page.tsx` | Contenido publicado, solo lectura, para el cliente final | solo equipo | menú de equipo, rol usuario `componentes/navegacion-v2.ts:91`; en local solo avisa: `app/publicado/ContenidoPublicado.tsx:99` |
| pantalla | `app/src/app/publicar/page.tsx` | Publicar o programar un vídeo | las dos | menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/reels/page.tsx` | Análisis de los reels publicados | las dos | menú local `componentes/navegacion.ts:69` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/revision/page.tsx` | Cola de revisión: envíos de los clippers en prueba | solo equipo | menú de equipo `componentes/navegacion-v2.ts:86`; lee `/api/central/revision` (`componentes/RevCola.tsx:139`), que en local da 404 (`lib/central/ruta.ts:30`) |
| pantalla | `app/src/app/sistema/page.tsx` | Claude CLI y MCP, claves, disco, copias y requisitos | las dos | menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/trials/page.tsx` | Trial Reels: por subir, subidos y ganadores | las dos | menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/versiones/page.tsx` | Editar: subir, elegir estilo, crear versiones y estudio | las dos | menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| pantalla | `app/src/app/videos/page.tsx` | Vídeos en bruto y sus clips | las dos | menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |

## Rutas de la API

| Tipo | Archivo | Qué hace | Modo | Prueba |
|---|---|---|---|---|
| ruta | `app/src/app/api/actividad/route.ts` | Lista lo que se hizo, quién y dónde; en equipo la lee del central | las dos | `app/api/actividad/route.ts:22`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/brutos/[id]/clips/route.ts` | Clips puntuados de un vídeo en bruto | las dos | `componentes/BVideos.tsx:39`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/brutos/[id]/poster/route.ts` | Miniatura de un vídeo en bruto | las dos | `componentes/BVideos.tsx:139`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/brutos/[id]/recortar/route.ts` | Pone en cola el recorte de un bruto en clips | las dos | `componentes/BVideos.tsx:418`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/brutos/[id]/recuperar/route.ts` | Saca un vídeo original de la papelera | las dos | `componentes/BVideos.tsx:75`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/brutos/[id]/route.ts` | Borra un vídeo original (va a la papelera) | las dos | `componentes/BVideos.tsx:127`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/brutos/papelera/route.ts` | Lista los vídeos borrados que se pueden recuperar | las dos | `componentes/BVideos.tsx:70`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/brutos/route.ts` | Lista los brutos y sube o descarga uno nuevo | las dos | `componentes/FijPantalla.tsx:93`, en /fijados: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/cerrar/route.ts` | Cierra el carrusel: deja los JPG finales | las dos | `componentes/KCarrusel.tsx:121`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/cerrar/vista-previa/route.ts` | Dice qué hará cerrar y da el token para confirmarlo | las dos | `componentes/KConfirmarGasto.tsx:93`, con la dirección de `componentes/KCarrusel.tsx:121`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/descripcion/route.ts` | Escribe con Claude la descripción del carrusel | las dos | `componentes/KDescripcionCarrusel.tsx:46`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/descripcion/vista-previa/route.ts` | Dice lo que gasta escribir la descripción | las dos | `componentes/KConfirmarGasto.tsx:93`, con la dirección de `componentes/KDescripcionCarrusel.tsx:46`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/elegir/route.ts` | Coloca las imágenes elegidas como slides | las dos | `componentes/KSlidesCarrusel.tsx:175`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/ficha-ia/route.ts` | Rehace con Claude la ficha de un carrusel copiado | las dos | `componentes/KCarrusel.tsx:119`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/ficha-ia/vista-previa/route.ts` | Dice lo que gasta rehacer la ficha | las dos | `componentes/KConfirmarGasto.tsx:93`, con la dirección de `componentes/KCarrusel.tsx:119`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/ficha/route.ts` | Guarda y comprueba la ficha del carrusel | las dos | `componentes/KFichaCarrusel.tsx:63`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/generar/route.ts` | Genera las imágenes con Codex | las dos | `componentes/KCarrusel.tsx:118`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/generar/vista-previa/route.ts` | Dice cuántas imágenes pedirá y el cupo que queda | las dos | `componentes/KConfirmarGasto.tsx:93`, con la dirección de `componentes/KCarrusel.tsx:118`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/original/[n]/route.ts` | Sirve un slide del carrusel original de Instagram | las dos | `lib/carruseles.ts:394` (la dirección), usada en KCarrusel.tsx, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/revisar/[k]/route.ts` | Sirve una de las imágenes rehechas, para elegir | las dos | `lib/carruseles.ts:393` (la dirección), usada en KSlidesCarrusel.tsx, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/route.ts` | Da el detalle de un carrusel o lo borra | las dos | `componentes/CPublicar.tsx:82`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/slides/[n]/corregir/route.ts` | Corrige un slide con Codex | las dos | `componentes/KSlidesCarrusel.tsx:97`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/slides/[n]/corregir/vista-previa/route.ts` | Dice lo que gasta corregir un slide | las dos | `componentes/KConfirmarGasto.tsx:93`, con la dirección de `componentes/KSlidesCarrusel.tsx:97`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/slides/[n]/route.ts` | Sirve la imagen de un slide | las dos | `lib/carruseles.ts:392` (la dirección), usada en KSlidesCarrusel.tsx, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/[id]/zip/route.ts` | Descarga el carrusel cerrado en un ZIP | las dos | `componentes/KCarrusel.tsx:288`, en /carruseles/[id]: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/marca/fotos/[nombre]/route.ts` | Sirve o quita una foto del kit del carrusel | las dos | `componentes/KMarcaCarrusel.tsx:196`, en /carruseles: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/marca/fotos/route.ts` | Sube una foto o referencia al kit del carrusel | las dos | `componentes/KMarcaCarrusel.tsx:181`, en /carruseles: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/marca/route.ts` | Lee y guarda el kit de marca del carrusel | las dos | `componentes/KMarcaCarrusel.tsx:32`, en /carruseles: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/route.ts` | Lista los carruseles y crea uno | las dos | `componentes/KNuevoCarrusel.tsx:52`, en /carruseles: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/carruseles/vista-previa/route.ts` | Dice lo que gasta copiar un carrusel de Instagram | las dos | `componentes/KConfirmarGasto.tsx:93`, con la dirección de `componentes/KNuevoCarrusel.tsx:52`, en /carruseles: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/central/ajustes-globales/route.ts` | Lee y cambia tarifa, metas y ubicación de toda la agencia | solo equipo | `app/api/central/ajustes-globales/route.ts:14`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/avisos/route.ts` | Avisos de la campana según el rol | solo equipo | `app/api/central/avisos/route.ts:16`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/brutos-enlace/route.ts` | Lista y comparte brutos por enlace | solo equipo | `app/api/central/brutos-enlace/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/clientes-admin/route.ts` | Tarjetas de clientes y alta de cliente | solo equipo | `app/api/central/clientes-admin/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/clientes/route.ts` | Mis clientes y cuál está elegido | solo equipo | `app/api/central/clientes/route.ts:14`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/clippers/[id]/quitar-check/route.ts` | Devuelve un clipper a «en prueba» | solo equipo | `app/api/central/clippers/[id]/quitar-check/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/clippers/[id]/route.ts` | Ficha de un clipper con sus cuentas | solo equipo | `app/api/central/clippers/[id]/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/clippers/route.ts` | Tabla de clippers del cliente elegido | solo equipo | `app/api/central/clippers/route.ts:10`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/contrasena-nueva/route.ts` | Guarda la contraseña nueva que llega por el enlace del email | solo equipo | `app/api/central/contrasena-nueva/route.ts:17` |
| ruta | `app/src/app/api/central/encargos/route.ts` | Lista los encargos del cliente elegido | solo equipo | `app/api/central/encargos/route.ts:11`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/equipo/enlace-acceso/route.ts` | Da el enlace para pedir acceso al cliente | solo equipo | `app/api/central/equipo/enlace-acceso/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/equipo/invitar/route.ts` | Invita a alguien o le cambia el rol | solo equipo | `app/api/central/equipo/invitar/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/equipo/quitar/route.ts` | Quita a alguien del cliente | solo equipo | `app/api/central/equipo/quitar/route.ts:11`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/equipo/route.ts` | Lista las personas del cliente con su rol | solo equipo | `app/api/central/equipo/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/formacion/[id]/route.ts` | Edita o borra una lección | solo equipo | `app/api/central/formacion/[id]/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/formacion/[id]/vista/route.ts` | Marca una lección como vista | solo equipo | `app/api/central/formacion/[id]/vista/route.ts:11`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/formacion/onboarding/route.ts` | Lee y guarda el progreso del onboarding de equipo | solo equipo | `app/api/central/formacion/onboarding/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/formacion/route.ts` | Lista las lecciones y crea una | solo equipo | `app/api/central/formacion/route.ts:10`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/hoy/route.ts` | Datos de la pantalla «Hoy» del clipper | solo equipo | `app/api/central/hoy/route.ts:16`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/metas/persona/route.ts` | Lee y fija la meta diaria de una persona | solo equipo | `app/api/central/metas/persona/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/metas/route.ts` | Metas de hoy del clipper, para el aviso emergente | solo equipo | `app/api/central/metas/route.ts:16`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/migrar/route.ts` | Pasa los datos de la v1 de este equipo al central | solo equipo | `app/api/central/migrar/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/objetivos/route.ts` | Objetivos de hoy del Inicio de equipo | solo equipo | `app/api/central/objetivos/route.ts:18` |
| ruta | `app/src/app/api/central/pagos/route.ts` | Pagos del mes: ver, cerrar mes y marcar pagado | solo equipo | `app/api/central/pagos/route.ts:15`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/panel/route.ts` | Números del Inicio de equipo según el rol | solo equipo | `app/api/central/panel/route.ts:14`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/perfil/contrasena/route.ts` | Cambia la contraseña o manda el email para cambiarla | solo equipo | `app/api/central/perfil/contrasena/route.ts:15`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/perfil/route.ts` | Lee y cambia nombre y carpeta de Drive | solo equipo | `app/api/central/perfil/route.ts:11`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/publicado/route.ts` | Contenido publicado del cliente, solo lectura | solo equipo | `app/api/central/publicado/route.ts:10`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/revision/[id]/route.ts` | Pide cambios, aprueba o da el check a un envío | solo equipo | `app/api/central/revision/[id]/route.ts:14`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/revision/route.ts` | Cola de revisión y «Enviar a revisión» | solo equipo | `app/api/central/revision/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/servidor/preparar/route.ts` | Prepara o actualiza el Supabase del equipo | las dos | `app/api/central/servidor/preparar/route.ts:14` · `app/api/central/servidor/guardia.ts:60` atiende los dos modos |
| ruta | `app/src/app/api/central/servidor/primera-cuenta/route.ts` | Crea la primera cuenta y pasa la app al modo equipo | dudosa | `app/api/central/servidor/primera-cuenta/route.ts:18`: solo responde mientras falta la primera cuenta, y entonces el servidor guardado aún no está activo (`app/api/central/servidor/preparar/route.ts:27`) |
| ruta | `app/src/app/api/central/servidor/route.ts` | Estado del servidor central; guarda o borra su token | las dos | `app/api/central/servidor/route.ts:63` · `app/api/central/servidor/guardia.ts:60` atiende los dos modos |
| ruta | `app/src/app/api/central/servidor/vista-previa/route.ts` | Dice qué cambiaría preparar o actualizar el Supabase | las dos | `app/api/central/servidor/vista-previa/route.ts:11` · `app/api/central/servidor/guardia.ts:60` atiende los dos modos |
| ruta | `app/src/app/api/central/solicitudes/[id]/anular/route.ts` | Anula una invitación | solo equipo | `app/api/central/solicitudes/[id]/anular/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/solicitudes/[id]/aprobar/route.ts` | Aprueba una solicitud de acceso con un rol | solo equipo | `app/api/central/solicitudes/[id]/aprobar/route.ts:13`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/solicitudes/[id]/rechazar/route.ts` | Rechaza una solicitud de acceso | solo equipo | `app/api/central/solicitudes/[id]/rechazar/route.ts:12`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/solicitudes/route.ts` | Pide acceso y lista las solicitudes pendientes | solo equipo | `app/api/central/solicitudes/route.ts:20`; en local da 404: `lib/central/ruta.ts:30` |
| ruta | `app/src/app/api/central/unirme/route.ts` | Conecta una app en modo local a un servidor de equipo | dudosa | `app/api/central/unirme/route.ts:50`: solo responde en local, pero sirve para pasar a equipo |
| ruta | `app/src/app/api/claves-cli/route.ts` | Crea, lista y anula claves de mclips y del MCP | las dos | `app/api/claves-cli/route.ts:33`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/clips/[id]/descripciones/route.ts` | Claude escribe gancho y descripción de cada versión | las dos | `componentes/PDescripciones.tsx:78`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/ediciones/route.ts` | Ediciones de un clip y su chat | las dos | `componentes/BVersiones.tsx:280`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/editar/route.ts` | Edita un clip con uno o varios estilos | las dos | `componentes/BVersiones.tsx:372`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/paginas/[pid]/captura/route.ts` | Sirve la captura de una página oficial | las dos | `lib/paginas-ui.ts:40` (la dirección), usada en PPaginas.tsx, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/paginas/route.ts` | Busca las páginas oficiales que menciona el clip | las dos | `componentes/PPaginas.tsx:208`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/poster/route.ts` | Miniatura de un clip | las dos | `componentes/CPublicar.tsx:529`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/versiones/route.ts` | Lista o crea las versiones de un clip | las dos | `componentes/CPublicar.tsx:53`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/video/route.ts` | Sirve el vídeo de un clip | las dos | `componentes/CPublicar.tsx:530`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/[id]/vistazo/route.ts` | Tira de fotogramas de los primeros segundos | las dos | `componentes/VCalidad.tsx:44`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/clips/route.ts` | Lista los clips de la marca | las dos | `componentes/CPublicar.tsx:45`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/competencia/[id]/buscar/route.ts` | Busca los virales de una cuenta vigilada (gasta créditos) | las dos | `componentes/CCuentas.tsx:95`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/competencia/[id]/buscar/vista-previa/route.ts` | Dice lo que puede costar la búsqueda | las dos | `componentes/CCuentas.tsx:81`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/competencia/[id]/route.ts` | Deja de vigilar una cuenta | las dos | `componentes/CCuentas.tsx:126`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/competencia/route.ts` | Lista y añade cuentas de la competencia | las dos | `componentes/BCompetencia.tsx:23`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/conexiones/[servicio]/probar/route.ts` | Prueba una conexión sin gastar | las dos | `componentes/Onboarding.tsx:342` (FilaConexion), que usa Ajustes `componentes/AjConexiones.tsx:84`: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/conexiones/[servicio]/route.ts` | Guarda o quita la clave de un servicio | las dos | `app/api/conexiones/[servicio]/route.ts:27`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/conexiones/estado/route.ts` | Estado de todas las conexiones de este equipo | las dos | `app/api/conexiones/estado/route.ts:23`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/conexiones/route.ts` | Lista los servicios y si están configurados | las dos | `componentes/Onboarding.tsx:782`: se lee al entrar, en local y en equipo |
| ruta | `app/src/app/api/creditos/route.ts` | Créditos de ScrapeCreators gastados este mes | las dos | `componentes/GAjustes.tsx:37`, en /ajustes: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/cuentas/[id]/route.ts` | Cambia una cuenta; quitarla solo se puede en local | las dos | `app/api/cuentas/[id]/route.ts:15`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/cuentas/[id]/seguidores/route.ts` | Seguidores de una cuenta según Zernio | las dos | `componentes/CPublicar.tsx:217`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/cuentas/route.ts` | Lista y crea cuentas propias | las dos | `app/api/cuentas/route.ts:27`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/ediciones/[id]/cambios/route.ts` | Aplica cambios directos a una edición, sin Claude | las dos | `componentes/VEstudio.tsx:233`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ediciones/[id]/chat/route.ts` | Pide un cambio a Claude en el chat del estudio | las dos | `componentes/VEstudio.tsx:211`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ediciones/[id]/descartar/route.ts` | Descarta una edición montada sin renderizar | las dos | `componentes/VEdiciones.tsx:130`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ediciones/[id]/guardar-estilo/route.ts` | Guarda una edición como estilo nuevo | las dos | `componentes/VEdiciones.tsx:24`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ediciones/[id]/renderizar/route.ts` | Renderiza una edición que esperaba el sí | las dos | `componentes/VEdiciones.tsx:130`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ediciones/[id]/route.ts` | Da una edición tal como la ve el estudio | las dos | `componentes/VEstudio.tsx:148`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ediciones/[id]/vista/[...ruta]/route.ts` | Sirve los archivos de la vista rápida | las dos | `componentes/VEdiciones.tsx:103`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/errores/[id]/arreglado/route.ts` | Marca un error como arreglado | las dos | `app/api/errores/[id]/arreglado/route.ts:40`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/errores/route.ts` | Lista los errores; en equipo los lee del central | las dos | `app/api/errores/route.ts:21`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/estilos/[id]/afinar/deshacer/route.ts` | Vuelve a la receta de antes de «Afinar» | las dos | `componentes/EComparar.tsx:184`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/afinar/route.ts` | Claude afina un estilo copiado | las dos | `componentes/EComparar.tsx:171`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/afinar/vista-previa/route.ts` | Dice lo que cuesta afinar un estilo | las dos | `componentes/EComparar.tsx:161`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/ajustes/route.ts` | Lee y guarda los ajustes de un estilo | las dos | `componentes/EAjustesEstilo.tsx:107`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/carpeta/route.ts` | Mueve un estilo a otra carpeta | solo equipo | solo la llama `componentes/EEstilosCarpetas.tsx:170`, que en local no pinta nada (`componentes/EEstilosCarpetas.tsx:134`) |
| ruta | `app/src/app/api/estilos/[id]/muestra/route.ts` | Pone un vídeo tuyo como muestra del estilo | las dos | `componentes/EOrigenEstilo.tsx:140`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/musica/route.ts` | Elige la música de un estilo | las dos | `componentes/EMusicaEstilo.tsx:37`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/original/foto/route.ts` | Fotograma del reel copiado | las dos | `componentes/EComparar.tsx:72`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/original/route.ts` | Vídeo del reel copiado | las dos | `componentes/EComparar.tsx:72`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/parecido/route.ts` | Nota de parecido entre el reel y tu vídeo | las dos | `componentes/EComparar.tsx:141`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/poster/route.ts` | Miniatura de un estilo | las dos | `componentes/BVersiones.tsx:766`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/publicar/route.ts` | Sube un estilo al central para el cliente o para todos | solo equipo | `app/api/estilos/[id]/publicar/route.ts:17` |
| ruta | `app/src/app/api/estilos/[id]/reanalizar/route.ts` | Vuelve a analizar un estilo copiado | las dos | `componentes/EOrigenEstilo.tsx:82`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/route.ts` | Borra un estilo | las dos | `componentes/EDetalleEstilo.tsx:91`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/transcribir/route.ts` | Vuelve a transcribir la muestra del estilo | las dos | `componentes/EDetalleEstilo.tsx:81`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/validar/route.ts` | Prueba el estilo con su muestra | las dos | `componentes/EOrigenEstilo.tsx:144`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/video/route.ts` | Vídeo de prueba de un estilo | las dos | `componentes/BVersiones.tsx:766`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/vista-previa/[...ruta]/route.ts` | Sirve los archivos de la vista previa del estilo | las dos | `componentes/EAjustesEstilo.tsx:46`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/[id]/vista-previa/route.ts` | Monta la vista previa con ajustes sin guardar | las dos | `componentes/EAjustesEstilo.tsx:74`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/carpetas/route.ts` | Menú de estilos por carpetas; en equipo añade las del cliente | las dos | `app/api/estilos/carpetas/route.ts:17`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/estilos/enlace/route.ts` | Copia el estilo de un reel (gasta 1 crédito) | las dos | `componentes/EEstiloEnlace.tsx:142`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/enlace/vista-previa/route.ts` | Comprueba el enlace y dice lo que gasta | las dos | `componentes/EEstiloEnlace.tsx:106`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/local/route.ts` | Saca el estilo de un vídeo propio, sin gastar | las dos | `componentes/EEstiloEnlace.tsx:128`, en /estilos: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/route.ts` | Lista los estilos y añade uno | las dos | `componentes/BVersiones.tsx:159`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/estilos/sincronizar/route.ts` | Baja los estilos publicados en el central | solo equipo | `app/api/estilos/sincronizar/route.ts:15` |
| ruta | `app/src/app/api/estructuras/route.ts` | Lista estructuras y saca la de un vídeo | las dos | `componentes/PBiblioteca.tsx:74`, en /guiones: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/fijados/[id]/imagen/route.ts` | Sirve la imagen de un fijado | las dos | `app/api/fijados/fijados.ts:76` (la dirección), usada en FijVersiones.tsx, en /fijados: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/fijados/publicar/route.ts` | Publica los fijados confirmados | las dos | `componentes/FijPantalla.tsx:62`, en /fijados: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/fijados/publicar/vista-previa/route.ts` | Dice qué se publicará y da el token | las dos | `componentes/FijPantalla.tsx:60`, en /fijados: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/fijados/route.ts` | Lista los fijados y genera una tanda | las dos | `componentes/FijPantalla.tsx:91`, en /fijados: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/galeria/route.ts` | Clips agrupados por vídeo, con su estado | las dos | `componentes/BVersiones.tsx:90`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ganadores/route.ts` | Lista los ganadores y marca uno a mano | las dos | `app/api/ganadores/route.ts:27`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/ganchos/aprenden/route.ts` | Lo que verá Claude de tus ganchos medidos | las dos | `componentes/AjGanchos.tsx:28`, en /ajustes: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ganchos/etiquetar/route.ts` | Claude etiqueta el tipo de gancho de los vídeos | las dos | `componentes/BGanchos.tsx:122`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ganchos/route.ts` | Ganchos de la competencia y tuyos con su tipo | las dos | `componentes/BTuVsEllos.tsx:121`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/guiones/[id]/rehacer/route.ts` | Rehace un guion: otro gancho, más corto o mejor cierre | las dos | `componentes/PRehacerGuion.tsx:32`, en /guiones: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/guiones/route.ts` | Lista los guiones y escribe uno | las dos | `componentes/PBiblioteca.tsx:78`, en /guiones: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/jugo/[id]/guiones/[n]/guardar/route.ts` | Guarda en Guiones un guion del paquete | solo local | en la app solo la llama la ficha `componentes/JJugo.tsx:174`, y /jugo se bloquea en equipo (`componentes/navegacion-v2.ts:128`) |
| ruta | `app/src/app/api/jugo/[id]/reintentar/route.ts` | Repite una parte fallida del paquete | solo local | en la app solo la llama la ficha `componentes/JJugo.tsx:173`, y /jugo se bloquea en equipo (`componentes/navegacion-v2.ts:128`) |
| ruta | `app/src/app/api/jugo/[id]/route.ts` | Da un paquete de «jugo» con sus partes | solo local | en la app solo la llama la ficha `componentes/JJugo.tsx:154`, y /jugo se bloquea en equipo (`componentes/navegacion-v2.ts:128`) |
| ruta | `app/src/app/api/jugo/route.ts` | Lista los paquetes y crea uno | las dos | `componentes/CPublicar.tsx:122`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/archivos/route.ts` | Sube y lista documentos de la marca | las dos | `componentes/GMarca.tsx:119`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/branding/desde-logo/route.ts` | Propone colores sacados del logo | las dos | `componentes/GColoresMarca.tsx:117`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/branding/route.ts` | Lee y guarda colores y letra de la marca | las dos | `componentes/GColoresMarca.tsx:95`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/maestro/route.ts` | Pregunta a Maestro (CLI de Claude) | las dos | `componentes/Maestro.tsx` → `app/maestro/page.tsx` |
| ruta | `app/src/app/api/marca/fondo/route.ts` | Sirve, sube o quita el fondo propio de la marca | las dos | `componentes/GMarca.tsx`, en /marca |
| ruta | `app/src/app/api/marca/logo/route.ts` | Sirve, sube o quita el logo | las dos | `componentes/GMarca.tsx:315`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/musica/[id]/audio/route.ts` | Sirve el audio de una pista | las dos | `componentes/GMusicaMarca.tsx:97`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/musica/[id]/route.ts` | Borra una pista de música | las dos | `componentes/GMusicaMarca.tsx:62`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/musica/route.ts` | Lista y sube música de la marca | las dos | `componentes/GMusicaMarca.tsx:21`, en /marca: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/marca/publica/route.ts` | Nombre de la marca y si tiene logo, sin sesión | las dos | `componentes/Cabecera.tsx:245`, en la cabecera de los dos modos (`app/layout.tsx:6`); no pide sesión |
| ruta | `app/src/app/api/marca/route.ts` | Lee y guarda el perfil de Mi marca | las dos | `componentes/GAjustes.tsx:71`, en /ajustes: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/metas/route.ts` | Lee y guarda las metas del mes | solo local | la llaman `componentes/Inicio.tsx:131` (`cargarInicio`, solo Inicio local `componentes/Inicio.tsx:566`) y `componentes/InicioMetas.tsx:58`, que solo sale en local |
| ruta | `app/src/app/api/metricas/leer-ahora/route.ts` | Lee ya las métricas de Zernio | las dos | `componentes/CMetricas.tsx:333`, en /metricas: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/metricas/route.ts` | Lecturas de métricas guardadas | las dos | `app/api/metricas/route.ts:14`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/metricas/zernio/route.ts` | Mejores horas y seguidores por día, de Zernio | las dos | `componentes/CMetricas.tsx:294`, en /metricas: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/publicaciones/[id]/borrada/route.ts` | Marca una publicación como borrada en Instagram | las dos | `app/api/publicaciones/[id]/borrada/route.ts:22`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/publicaciones/[id]/route.ts` | Cambia la hora de una publicación programada | las dos | `app/api/publicaciones/[id]/route.ts`: mira el modo para los permisos; la usa `componentes/CalCalendario.tsx` |
| ruta | `app/src/app/api/publicaciones/route.ts` | Lista lo publicado y publica lo confirmado | las dos | `app/api/publicaciones/route.ts:16`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/publicaciones/vista-previa/route.ts` | Dice qué se publicará y da el token | las dos | `app/api/publicaciones/vista-previa/route.ts:16`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/reels/route.ts` | Reels publicados con su última lectura | las dos | `componentes/BTuVsEllos.tsx:120`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sesion/clave-recuperacion/route.ts` | Saca una clave de recuperación nueva | solo local | `app/api/sesion/clave-recuperacion/route.ts:12` |
| ruta | `app/src/app/api/sesion/recuperar/route.ts` | Recupera el acceso: con clave en local, por email en equipo | las dos | `app/api/sesion/recuperar/route.ts:18`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/sesion/route.ts` | Dice si hay sesión; entra y sale | las dos | `app/api/sesion/route.ts:33`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/sistema/actualizar/route.ts` | Responde que aún no se actualiza desde la app | las dos | `componentes/GSistema.tsx:45`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/copias/route.ts` | Lista, crea y restaura copias de seguridad | las dos | `componentes/GCopias.tsx:14`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/disco/route.ts` | Espacio libre y lo que ocupa cada cosa | las dos | `componentes/GSistema.tsx:91`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/limpiar/route.ts` | Borra lo confirmado en la vista previa | las dos | `componentes/GSistema.tsx:155`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/limpiar/vista-previa/route.ts` | Dice qué se borraría y da el token | las dos | `componentes/GSistema.tsx:145`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/limpieza/route.ts` | Limpia restos que nada borra solo | solo local | solo la llama la CLI `cli/src/herramientas.ts:1229`, y con central sus claves no valen: `lib/api.ts:134` |
| ruta | `app/src/app/api/sistema/medir-cerrada/route.ts` | Medir métricas con la app cerrada (macOS) | las dos | `componentes/GSistema.tsx:593`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/requisitos/route.ts` | Programas que faltan en este equipo | las dos | `componentes/Onboarding.tsx:482` (ListaRequisitos), que usa Sistema `componentes/GSistema.tsx:641`: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/sistema/route.ts` | Versión y estado de la app | las dos | `componentes/GSistema.tsx:38`, en /sistema: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/trabajos/[id]/cancelar/route.ts` | Cancela un trabajo | las dos | `componentes/SeguirTrabajo.tsx:158`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/trabajos/[id]/route.ts` | Estado y resultado de un trabajo | las dos | `componentes/SeguirTrabajo.tsx:138`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/trabajos/route.ts` | Lista la cola de trabajos | las dos | Inicio local `componentes/Inicio.tsx:127` · Inicio de equipo `componentes/Inicio.tsx:164` |
| ruta | `app/src/app/api/transcripciones/route.ts` | Pone en cola la transcripción de un bruto | las dos | `componentes/BVideos.tsx:417`, en /videos: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| ruta | `app/src/app/api/trials/al-feed/route.ts` | Marca que un Trial Reel pasó al feed | las dos | `app/api/trials/al-feed/route.ts:19`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/trials/route.ts` | Lista los Trial Reels y los ganadores | las dos | `app/api/trials/route.ts:17`: hace una cosa u otra según el modo |
| ruta | `app/src/app/api/ubicaciones/[id]/route.ts` | Quita una ubicación | las dos | `componentes/ACuentas.tsx:77`, en /cuentas: menú local `componentes/navegacion.ts:66` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/ubicaciones/route.ts` | Lista y crea ubicaciones | las dos | `componentes/ACuentas.tsx:47`, en /cuentas: menú local `componentes/navegacion.ts:66` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/versiones/[id]/poster/route.ts` | Miniatura de una versión | las dos | `componentes/PosterReel.tsx:31`, en /publicar: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/versiones/[id]/video/route.ts` | Sirve el vídeo de una versión | las dos | `componentes/VClip.tsx:230`, en /versiones: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/videos-competencia/[id]/clonar/route.ts` | Clona la edición de un reel de la competencia | las dos | `componentes/CFichaReel.tsx:85`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/videos-competencia/[id]/clonar/vista-previa/route.ts` | Dice lo que cuesta clonar la edición | las dos | `componentes/CFichaReel.tsx:98`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/videos-competencia/[id]/contenido/route.ts` | Saca texto, gancho o guion de un reel | las dos | `componentes/CFichaReel.tsx:85`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/videos-competencia/[id]/contenido/vista-previa/route.ts` | Dice lo que cuesta sacar texto, gancho o guion | las dos | `componentes/CFichaReel.tsx:98`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/videos-competencia/[id]/fotograma/route.ts` | Foto del gancho de un reel de la competencia | las dos | `lib/competencia.ts:446` (la dirección), usada en CTarjetaReel.tsx, en /guiones: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| ruta | `app/src/app/api/videos-competencia/route.ts` | Reels de la competencia, los más virales primero | las dos | `componentes/BCompetencia.tsx:24`, en /competencia: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |

## Menús

| Tipo | Archivo | Qué hace | Modo | Prueba |
|---|---|---|---|---|
| menú | `app/src/componentes/navegacion.ts` | Menú local (⚠ ver «Al separar») | solo local | `componentes/Cabecera.tsx:542` |
| menú | `app/src/componentes/navegacion-v2.ts` | Menú de equipo, uno por rol (⚠ ver «Al separar») | solo equipo | `componentes/Cabecera.tsx:456` |

## Onboardings

| Tipo | Archivo | Qué hace | Modo | Prueba |
|---|---|---|---|---|
| onboarding | `app/src/componentes/Onboarding.tsx` | Entrar, recuperar acceso y pasos básicos; cambia según el modo | las dos | equipo `componentes/Onboarding.tsx:822` · local `componentes/Onboarding.tsx:823` |
| onboarding | `app/src/componentes/OnboardingApp.tsx` | Onboarding de preguntas de la primera vez (⚠ ver «Al separar») | solo local | `componentes/OnboardingApp.tsx:24` |
| onboarding | `app/src/componentes/OnboardingV2.tsx` | Onboarding de equipo: 6 pasos para Mac o Windows (⚠ ver «Al separar») | solo equipo | `componentes/Cabecera.tsx:553` |

## Componentes

| Tipo | Archivo | Qué hace | Modo | Prueba |
|---|---|---|---|---|
| componente | `app/src/componentes/ACuentas.tsx` | Pantalla Cuentas; en equipo añade asignar clippers y las 4 redes | las dos | `componentes/ACuentas.tsx:139` · `app/cuentas/page.tsx:1`: menú local `componentes/navegacion.ts:66` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/AjClaveRecuperacion.tsx` | Tarjeta de Ajustes para sacar otra clave de recuperación (⚠ ver «Al separar») | solo local | `componentes/AjClaveRecuperacion.tsx:19` |
| componente | `app/src/componentes/AjConexiones.tsx` | Tarjeta de Ajustes con el estado de las conexiones | las dos | `componentes/AjConexiones.tsx:76` · `componentes/GAjustes.tsx:22` → `app/ajustes/page.tsx:1`: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/AjContrasena.tsx` | Tarjeta de Ajustes para cambiar la contraseña (⚠ ver «Al separar») | solo equipo | `componentes/AjContrasena.tsx:106` |
| componente | `app/src/componentes/AjGanchos.tsx` | Tarjeta de Ajustes «Ganchos que aprenden» | las dos | `componentes/GAjustes.tsx:23` → `app/ajustes/page.tsx:1`: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/AjOnboarding.tsx` | Botón de Ajustes «Repetir onboarding» de equipo (⚠ ver «Al separar») | solo equipo | `componentes/AjOnboarding.tsx:24` |
| componente | `app/src/componentes/AjPerfil.tsx` | Tarjeta de Ajustes «Mi perfil» (⚠ ver «Al separar») | solo equipo | `componentes/AjPerfil.tsx:103` |
| componente | `app/src/componentes/AjServidor.tsx` | Asistente de Ajustes para montar, unirse o actualizar el servidor | las dos | local `componentes/AjServidor.tsx:430` · equipo `componentes/AjServidor.tsx:428` |
| componente | `app/src/componentes/AjustesGlobales.tsx` | Tarjeta de Ajustes con tarifa, metas y ubicación de la agencia (⚠ ver «Al separar») | solo equipo | `componentes/AjustesGlobales.tsx:140` |
| componente | `app/src/componentes/AvisoMeta.tsx` | Aviso emergente de la meta diaria del clipper (⚠ ver «Al separar») | solo equipo | `componentes/AvisoMeta.tsx:50` |
| componente | `app/src/componentes/BCompetencia.tsx` | Pantalla Competencia | las dos | `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/BGanchos.tsx` | Bloque «Ganchos: tú vs ellos» | las dos | `componentes/BCompetencia.tsx:14` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/BTuVsEllos.tsx` | Bloque «Tú contra ellos» | las dos | `componentes/BCompetencia.tsx:13` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/BVersiones.tsx` | Pantalla Editar | las dos | `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/BVideos.tsx` | Pantalla Vídeos; también lleva «Mis brutos», que solo funciona en equipo | las dos | `componentes/BVideos.tsx:266` · `app/videos/page.tsx:1`: menú local `componentes/navegacion.ts:49` · en equipo no está en el menú, pero se llega desde el Inicio: `componentes/Inicio.tsx:231`, pintado por `componentes/Inicio.tsx:598` |
| componente | `app/src/componentes/Buscador.tsx` | Buscador ⌘K; en equipo también busca personas y clippers | las dos | `componentes/Buscador.tsx:197` · `componentes/Cabecera.tsx:17` → `app/layout.tsx:6`, el marco de toda la app |
| componente | `app/src/componentes/CConfirmarGasto.tsx` | Caja para confirmar antes de gastar créditos | las dos | `componentes/CCuentas.tsx:20` → `componentes/BCompetencia.tsx:15` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CCuentas.tsx` | Cuentas vigiladas de la competencia | las dos | `componentes/BCompetencia.tsx:15` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CFichaReel.tsx` | Ficha de un reel de la competencia | las dos | `componentes/BCompetencia.tsx:17` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CGaleria.tsx` | Rejilla «Lo más viral» | las dos | `componentes/BCompetencia.tsx:16` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CGraficosMas.tsx` | Más gráficas de Métricas | las dos | `componentes/CMetricas.tsx:16` → `app/metricas/page.tsx:1`: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CGraficosMetricas.tsx` | Gráficas base de Métricas | las dos | `componentes/CMetricas.tsx:15` → `app/metricas/page.tsx:1`: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CMetricas.tsx` | Pantalla Métricas | las dos | `app/metricas/page.tsx:1`: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CPublicar.tsx` | Pantalla Publicar | las dos | `app/publicar/page.tsx:2`: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CReels.tsx` | Pantalla Reels | las dos | `app/reels/page.tsx:1`: menú local `componentes/navegacion.ts:69` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CTarjetaReel.tsx` | Tarjeta de un reel de la competencia | las dos | `componentes/GGuiones.tsx:13` → `app/guiones/page.tsx:1`: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/Cabecera.tsx` | Marco de la app: barra lateral y cabecera; elige el menú | las dos | `componentes/Cabecera.tsx:456`: con rol, menú de equipo; sin rol, el local (`componentes/Cabecera.tsx:542`) |
| componente | `app/src/componentes/Campana.tsx` | Campana de avisos de la cabecera (⚠ ver «Al separar») | solo equipo | `componentes/Campana.tsx:128`; solo hay rol con central: `componentes/Cabecera.tsx:241` |
| componente | `app/src/componentes/CampoContrasena.tsx` | Campo de contraseña con botón de ver | las dos | `componentes/AjServidor.tsx:10` → `componentes/GAjustes.tsx:18` → `app/ajustes/page.tsx:1`: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/ClipFicha.tsx` | Ficha de un clipper | solo equipo | solo la abre Clippers `componentes/ClipLista.tsx:13`; lee `componentes/ClipFicha.tsx:104` |
| componente | `app/src/componentes/ClipLista.tsx` | Pantalla Clippers | solo equipo | `app/clippers/page.tsx:1`, pantalla solo de equipo (`componentes/navegacion-v2.ts:133`) |
| componente | `app/src/componentes/Conexion.tsx` | Aviso «sin conexión» y botón Reintentar | las dos | `app/layout.tsx:5`, el marco de toda la app |
| componente | `app/src/componentes/ContrasenaNueva.tsx` | Formulario de contraseña nueva desde el email | solo equipo | `componentes/ContrasenaNueva.tsx:60`, que da 404 sin central (`app/api/central/contrasena-nueva/route.ts:17`) |
| componente | `app/src/componentes/EAjustesEstilo.tsx` | Panel de ajustes de un estilo | las dos | `componentes/EDetalleEstilo.tsx:18` → `componentes/EEstilos.tsx:18` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EAnadirEstilo.tsx` | Formulario «Añadir estilo» | las dos | `componentes/EEstilos.tsx:14` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EComparar.tsx` | Compara el reel original con tu vídeo | las dos | `componentes/EDetalleEstilo.tsx:16` → `componentes/EEstilos.tsx:18` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EDetalleEstilo.tsx` | Ficha de un estilo | las dos | `componentes/EEstilos.tsx:18` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EEstiloEnlace.tsx` | Copiar el estilo de un reel en 3 pasos | las dos | `componentes/EEstilos.tsx:17` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EEstilos.tsx` | Pantalla Estilos | las dos | `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EEstilosCarpetas.tsx` | Carpetas de estilos: publicar y bajar del central (⚠ ver «Al separar») | solo equipo | `componentes/EEstilosCarpetas.tsx:134` |
| componente | `app/src/componentes/EFichaEstilo.tsx` | Dibujo de cómo es un estilo | las dos | `componentes/EEstilos.tsx:16` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EMusicaEstilo.tsx` | Selector de música de un estilo | las dos | `componentes/EDetalleEstilo.tsx:19` → `componentes/EEstilos.tsx:18` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EOrigenEstilo.tsx` | De qué reel se copió un estilo y qué se copió | las dos | `componentes/EDetalleEstilo.tsx:17` → `componentes/EEstilos.tsx:18` → `app/estilos/page.tsx:1`: menú local `componentes/navegacion.ts:51` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/EqClientes.tsx` | Pantalla Clientes y selector de cliente (⚠ ver «Al separar») | solo equipo | `app/clientes/page.tsx:2`, pantalla solo de equipo (`componentes/navegacion-v2.ts:133`); el selector solo sale con rol: `componentes/Cabecera.tsx:531` |
| componente | `app/src/componentes/EqEquipo.tsx` | Pantalla Equipo y roles | solo equipo | `app/equipo/page.tsx:2`, pantalla solo de equipo (`componentes/navegacion-v2.ts:133`) |
| componente | `app/src/componentes/EqInvitar.tsx` | «Invitar a alguien» (solo equipo) y la ventana VentanaF2, que se ve en los dos modos | las dos | VentanaF2 se usa en Trial Reels (`app/trials/page.tsx:11`), que está en local (`componentes/navegacion.ts:65`) y en equipo (`componentes/navegacion-v2.ts:86`); «Invitar» es de equipo: `componentes/EqInvitar.tsx:72` |
| componente | `app/src/componentes/EqPedirAcceso.tsx` | «Pide acceso» en la pantalla de entrar (⚠ ver «Al separar») | solo equipo | `componentes/EqPedirAcceso.tsx:131` |
| componente | `app/src/componentes/Estados.tsx` | Avisos comunes de carga, vacío y fallo | las dos | `app/trials/page.tsx:12`: menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/FijBloc.tsx` | Bloc de frases de los fijados | las dos | `componentes/FijPantalla.tsx:9` → `app/fijados/page.tsx:1`: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/FijPantalla.tsx` | Pantalla Fijados | las dos | `app/fijados/page.tsx:1`: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/FijVersiones.tsx` | Imágenes generadas de Fijados y su «Publicar» | las dos | `componentes/FijPantalla.tsx:10` → `app/fijados/page.tsx:1`: menú local `componentes/navegacion.ts:55` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/Formacion.tsx` | Pantalla Formación | solo equipo | `app/formacion/page.tsx:1`, pantalla solo de equipo (`componentes/navegacion-v2.ts:133`) |
| componente | `app/src/componentes/GAjustes.tsx` | Pantalla Ajustes; monta las tarjetas de los dos modos | las dos | `app/ajustes/page.tsx:1`: menú local `componentes/navegacion.ts:79` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GColoresMarca.tsx` | Colores y letra de la marca | las dos | `componentes/GMarca.tsx:31` → `app/marca/page.tsx:1`: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GCopias.tsx` | Copias de seguridad | las dos | `componentes/GSistema.tsx:13` → `app/sistema/page.tsx:1`: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GGuiones.tsx` | Pantalla Guiones | las dos | `app/guiones/page.tsx:1`: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GMarca.tsx` | Pantalla Mi marca | las dos | `app/marca/page.tsx:1`: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GMusicaMarca.tsx` | Música de la marca | las dos | `componentes/GMarca.tsx:32` → `app/marca/page.tsx:1`: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GProgresoMarca.tsx` | Progreso de Mi marca | las dos | `componentes/GMarca.tsx:33` → `app/marca/page.tsx:1`: menú local `componentes/navegacion.ts:80` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GSacarGuion.tsx` | Botón «Sacar el guion» | las dos | `componentes/GGuiones.tsx:15` → `app/guiones/page.tsx:1`: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/GSistema.tsx` | Pantalla Sistema; las claves cambian según el modo | las dos | `componentes/GSistema.tsx:524` · `app/sistema/page.tsx:1`: menú local `componentes/navegacion.ts:76` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/HoyClipper.tsx` | Inicio «Hoy» del clipper | solo equipo | `componentes/InicioCentral.tsx:17`; a InicioCentral solo se llega con `app/page.tsx:12` |
| componente | `app/src/componentes/Idioma.tsx` | Idioma de la interfaz, español o inglés | las dos | `app/trials/page.tsx:15`: menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/Inicio.tsx` | Inicio local, y el bloque «Lo que toca hoy» que también usa el Inicio de equipo | las dos | local `app/page.tsx:12` · equipo: `InicioHoyCentral` `componentes/Inicio.tsx:586`, usado en `componentes/InicioEquipo.tsx:372` y `componentes/HoyClipper.tsx:177` |
| componente | `app/src/componentes/InicioCentral.tsx` | Elige el Inicio de equipo según el rol | solo equipo | `app/page.tsx:12` |
| componente | `app/src/componentes/InicioEquipo.tsx` | Inicio de equipo con números por rol | solo equipo | `componentes/InicioCentral.tsx:17`; a InicioCentral solo se llega con `app/page.tsx:12` |
| componente | `app/src/componentes/InicioEquipoPortada.tsx` | Filtros, vistas por día y podio del Inicio de equipo | solo equipo | solo la usa InicioEquipo: `componentes/InicioEquipo.tsx:22` |
| componente | `app/src/componentes/InicioMetas.tsx` | Metas del mes en el Inicio local | solo local | `componentes/Inicio.tsx:409`: solo la pinta InicioVista, y esta solo el Inicio local `componentes/Inicio.tsx:582` |
| componente | `app/src/componentes/InicioRendimiento.tsx` | Rendimiento en el Inicio local | solo local | `componentes/Inicio.tsx:407`: solo la pinta InicioVista, y esta solo el Inicio local `componentes/Inicio.tsx:582` |
| componente | `app/src/componentes/JJugo.tsx` | «Sacar todo el jugo»: botón del clip, lista y ficha | las dos | el botón sale en la vista del clip `componentes/VClip.tsx:146`, en Editar: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86`. La lista y la ficha, solo en local (ver /jugo) |
| componente | `app/src/componentes/KCarrusel.tsx` | Detalle de un carrusel | las dos | `app/carruseles/[id]/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KCarruseles.tsx` | Pantalla Carruseles | las dos | `app/carruseles/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KConfirmarGasto.tsx` | Confirmar lo que gasta un carrusel | las dos | `componentes/KCarrusel.tsx:24` → `app/carruseles/[id]/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KDescripcionCarrusel.tsx` | Descripción del carrusel | las dos | `componentes/KCarrusel.tsx:25` → `app/carruseles/[id]/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KFichaCarrusel.tsx` | Ficha del carrusel por casillas | las dos | `componentes/KCarrusel.tsx:26` → `app/carruseles/[id]/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KMarcaCarrusel.tsx` | Kit de marca del carrusel | las dos | `componentes/KCarruseles.tsx:10` → `app/carruseles/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KNuevoCarrusel.tsx` | Formulario «Nuevo carrusel» | las dos | `componentes/KCarruseles.tsx:11` → `app/carruseles/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KSlidesCarrusel.tsx` | Rejilla de slides y corregir | las dos | `componentes/KCarrusel.tsx:28` → `app/carruseles/[id]/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/KVisorImagen.tsx` | Ver una imagen del carrusel en grande | las dos | `componentes/KCarrusel.tsx:29` → `app/carruseles/[id]/page.tsx:1`: menú local `componentes/navegacion.ts:53` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/Logs.tsx` | Pantalla Logs; en equipo añade rol y cliente | las dos | `componentes/Logs.tsx:86` · `app/logs/page.tsx:2`: menú local `componentes/navegacion.ts:77` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/MiniLinea.tsx` | Mini gráfica de los números | las dos | `componentes/CMetricas.tsx:11` → `app/metricas/page.tsx:1`: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PBiblioteca.tsx` | «Mis guiones» | las dos | `componentes/GGuiones.tsx:18` → `app/guiones/page.tsx:1`: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PDescripciones.tsx` | Botón «Escribir descripciones» | las dos | `componentes/BVersiones.tsx:19` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PPaginas.tsx` | Páginas oficiales de lo que se menciona en el vídeo | las dos | `componentes/BVersiones.tsx:20` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PRehacerGuion.tsx` | Botones para rehacer un guion | las dos | `componentes/GGuiones.tsx:19` → `app/guiones/page.tsx:1`: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PTeleprompter.tsx` | Teleprompter | las dos | `componentes/GGuiones.tsx:20` → `app/guiones/page.tsx:1`: menú local `componentes/navegacion.ts:42` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PagMes.tsx` | Pantalla Pagos | solo equipo | `app/pagos/page.tsx:1`, pantalla solo de equipo (`componentes/navegacion-v2.ts:133`) |
| componente | `app/src/componentes/Pantalla.tsx` | Marco común de las pantallas | las dos | `app/trials/page.tsx:8`: menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PosterReel.tsx` | Miniatura de un reel | las dos | `componentes/CPublicar.tsx:17` → `app/publicar/page.tsx:2`: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/PubVideo.tsx` | Miniatura de vídeo con la foto del gancho | las dos | `componentes/CPublicar.tsx:18` → `app/publicar/page.tsx:2`: menú local `componentes/navegacion.ts:64` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/RevCola.tsx` | Pantalla Revisión | solo equipo | `app/revision/page.tsx:1`; lee `componentes/RevCola.tsx:139`, 404 en local (`lib/central/ruta.ts:30`) |
| componente | `app/src/componentes/RevEnvio.tsx` | «Enviar a revisión» del clipper en prueba (⚠ ver «Al separar») | solo equipo | `componentes/RevEnvio.tsx:209` |
| componente | `app/src/componentes/SeguirTrabajo.tsx` | Progreso de un trabajo en cola | las dos | `componentes/BVersiones.tsx:18` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/Tema.tsx` | Botón de tema claro u oscuro | las dos | `componentes/Cabecera.tsx:12` → `app/layout.tsx:6`, el marco de toda la app |
| componente | `app/src/componentes/TrLista.tsx` | Pestañas y tarjetas de Trial Reels | las dos | `app/trials/page.tsx:9`: menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/TrReglas.tsx` | Reglas de Trial Reels | las dos | `app/trials/page.tsx:10`: menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/TusGanchos.tsx` | Bloque «Tus ganchos» | las dos | `componentes/CMetricas.tsx:21` → `app/metricas/page.tsx:1`: menú local `componentes/navegacion.ts:67` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/Unirme.tsx` | Unirse a un servidor (en local) y elegir contraseña de invitado (ya en equipo) | las dos | `componentes/Onboarding.tsx:730`: en local, «unirme»; en equipo, «contrasena_inv» |
| componente | `app/src/componentes/VCalidad.tsx` | Control de calidad de una edición | las dos | `componentes/VEstudio.tsx:17` → `componentes/BVersiones.tsx:30` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VChat.tsx` | Chat del estudio | las dos | `componentes/VEstudio.tsx:18` → `componentes/BVersiones.tsx:30` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VClip.tsx` | Vista de un clip y sus versiones | las dos | `componentes/BVersiones.tsx:29` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VEdiciones.tsx` | Ediciones de un clip para elegir | las dos | `componentes/BVersiones.tsx:31` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VEstudio.tsx` | Estudio de edición con Claude | las dos | `componentes/BVersiones.tsx:30` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VGaleria.tsx` | Galería de clips | las dos | `componentes/BVersiones.tsx:28` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VLineaTiempo.tsx` | Línea de tiempo con los trozos quitados | las dos | `componentes/VEstudio.tsx:16` → `componentes/BVersiones.tsx:30` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VSubir.tsx` | Subir un vídeo o pegar un enlace | las dos | `componentes/BVersiones.tsx:32` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/VTarjetaVideo.tsx` | Marco de vídeo y tarjeta de un clip | las dos | `componentes/BVersiones.tsx:33` → `app/versiones/page.tsx:1`: menú local `componentes/navegacion.ts:50` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/useCarga.ts` | Lee datos de la API y da el estado de carga | las dos | `app/trials/page.tsx:14`: menú local `componentes/navegacion.ts:65` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/useVentanaModal.ts` | Teclado y foco de las ventanas | las dos | `componentes/BGanchos.tsx:8` → `componentes/BCompetencia.tsx:14` → `app/competencia/page.tsx:1`: menú local `componentes/navegacion.ts:40` · menú de equipo `componentes/navegacion-v2.ts:86` |
| componente | `app/src/componentes/CalCalendario.tsx` | Pantalla Calendario | las dos | `app/calendario/page.tsx` |
| componente | `app/src/componentes/Esfera.tsx` | La esfera de Maestro | las dos | `componentes/Maestro.tsx` · `componentes/ResumenDia.tsx` |
| componente | `app/src/componentes/Fondo.tsx` | Fondo de la app: bandera de Maestria o el fondo propio | las dos | `app/layout.tsx` |
| componente | `app/src/componentes/Maestro.tsx` | Mascota flotante de Maestro y su pantalla | las dos | `componentes/Cabecera.tsx` · `app/maestro/page.tsx` |
| componente | `app/src/componentes/MarcoAjustes.tsx` | Índice de temas de Ajustes | las dos | `componentes/GAjustes.tsx` · `componentes/Logs.tsx` |
| componente | `app/src/componentes/ResumenDia.tsx` | Resumen del día a pantalla completa al abrir Inicio | las dos | `componentes/Inicio.tsx` |
| componente | `app/src/componentes/TuNombre.tsx` | Campo «Tu nombre» de Ajustes | solo local | `componentes/TuNombre.tsx`: no se pinta si `/api/sesion` dice modo central |
| componente | `app/src/componentes/Tutorial.tsx` | Recorrido guiado de la primera vez | las dos | `app/layout.tsx` |

## Al separar

Estos archivos son de un solo modo, pero los usa código común o del otro modo. Si se quitan sin más, algo deja de compilar o de funcionar:

- **navegacion.ts** (solo local): sus funciones de títulos y enlace activo también las usa la cabecera en equipo (`componentes/Cabecera.tsx:458`), y es el menú que saldría en equipo si la persona aún no tiene rol.
- **navegacion-v2.ts** (solo equipo): su función `sinMontar` también corre en local (`componentes/Cabecera.tsx:462`).
- **OnboardingApp.tsx** (solo local): su función `Bienvenida` abre la entrada en los dos modos (`app/bienvenida/page.tsx:4`).
- **EEstilosCarpetas.tsx** (solo equipo): lo importan dos piezas comunes (`componentes/EEstiloEnlace.tsx:22`, `componentes/EAnadirEstilo.tsx:17`).
- **EqPedirAcceso.tsx** (solo equipo): lo importa la entrada común (`componentes/Onboarding.tsx:17`).
- **AvisoMeta.tsx** (solo equipo): está montado en el marco de toda la app (`app/layout.tsx:39`).
- **Campana.tsx** (solo equipo): la monta la cabecera común (`componentes/Cabecera.tsx:583`).
- **OnboardingV2.tsx** (solo equipo): lo importa la cabecera común (`componentes/Cabecera.tsx:16`).
- **EqClientes.tsx** (solo equipo): lo importa la cabecera común (`componentes/Cabecera.tsx:18`).
- **RevEnvio.tsx** (solo equipo): lo importa la galería común (`componentes/VGaleria.tsx:10`).
- **AjContrasena.tsx** (solo equipo): lo importa Ajustes, que es común (`componentes/GAjustes.tsx:20`).
- **AjPerfil.tsx** (solo equipo): lo importa Ajustes, que es común (`componentes/GAjustes.tsx:19`).
- **AjustesGlobales.tsx** (solo equipo): lo importa Ajustes, que es común (`componentes/GAjustes.tsx:17`).
- **AjClaveRecuperacion.tsx** (solo local): lo importa Ajustes, que es común (`componentes/GAjustes.tsx:21`).
- **AjOnboarding.tsx** (solo equipo): lo importa la tarjeta de conexiones, que es común (`componentes/AjConexiones.tsx:18`).

Y estos son de «las dos», pero mezclan piezas de cada modo dentro del mismo archivo: **Inicio.tsx**, **EqInvitar.tsx**, **JJugo.tsx**, **BVideos.tsx**, **Unirme.tsx**, **AjServidor.tsx**, **Onboarding.tsx** y **Cabecera.tsx**.

## Fuera de las tres listas

En `app/src/app/` hay además 15 archivos que no son pantalla, ruta ni componente de `componentes/`, y no están en la tabla ni en las cuentas:

- Marco y estilos: `layout.tsx`, `not-found.tsx`, `globals.css`, `onboarding-app.css`, `icon.png`, `favicon.ico`.
- Ayudas de una pantalla o de rutas: `ContenidoPublicado.tsx` (en `publicado/`), `central.ts` (en `api/claves-cli/`), `fijados.ts` (en `api/fijados/`), `guardia.ts` y `token.ts` (en `api/central/servidor/`), `tipos.ts` y tres `datos.ts` (en `api/central/`).

## Dudosas

- **/api/central/unirme:** el código solo responde en local (409 si ya hay servidor), pero su única función es pasar la app a equipo. Falta decidir en qué app se queda esa puerta.
- **/api/central/servidor/primera-cuenta:** la guardia acepta los dos modos, pero solo responde mientras falta la primera cuenta, cuando la app aún está en local. Falta la misma decisión.
