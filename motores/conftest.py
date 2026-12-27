"""Utilidades de prueba compartidas por todos los motores.

Los vídeos de prueba se generan con ffmpeg en una carpeta temporal: no se sube ningún
vídeo al repositorio ni se usa material de terceros.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest

MOTORES = Path(__file__).resolve().parent
if str(MOTORES) not in sys.path:
    sys.path.insert(0, str(MOTORES))

ID_TRABAJO = "01JZ0000000000000000000001"
ID_MARCA = "01JZ0000000000000000000002"

# Regla del dueño (2026-12-26): las pruebas no renderizan (ni HyperFrames ni Blender) salvo con MCLIPS_CON_RENDER=1.
SIN_RENDER = os.environ.get("MCLIPS_CON_RENDER") != "1"
SALIDA_BLOQUEADO = 97
AVISO_BLOQUEADO = ("Render bloqueado en las pruebas. Si esta prueba tiene que renderizar de verdad, ponle "
                   "@pytest.mark.render y lánzala con MCLIPS_CON_RENDER=1.")
# De pega, delante en el PATH: deja pasar todo menos `render` (init, check, snapshot… siguen yendo al programa de verdad).
PEGA_HYPERFRAMES = """#!/bin/sh
for a in "$@"; do
  if [ "$a" = render ]; then
    echo "{nombre} $*" >> "$MCLIPS_RENDER_INTENTOS"
    echo "{aviso}" >&2
    exit {salida}
  fi
done
exec "{real}" "$@"
"""
PEGA_BLENDER = """#!/bin/sh
echo "blender $*" >> "$MCLIPS_RENDER_INTENTOS"
echo "{aviso}" >&2
exit {salida}
"""
_carpeta_barrera: str | None = None


def cerrar_renders() -> None:
    """Segunda barrera: un `hyperframes … render` o un Blender lanzado por una prueba sin la marca `render` no arranca,
    y queda apuntado en MCLIPS_RENDER_INTENTOS para que esa prueba falle (_sin_renders). Vale también para los motores
    que la prueba lanza como proceso aparte: heredan el PATH y MCLIPS_BLENDER.
    shortcut: no cubre un HyperFrames llamado por su ruta completa ni un MCLIPS_HYPERFRAMES puesto por la propia prueba;
    esas pruebas llevan la marca `render`. Solo macOS y Linux (en Windows queda la marca)."""
    global _carpeta_barrera
    if os.name == "nt" or _carpeta_barrera:
        return
    _carpeta_barrera = tempfile.mkdtemp(prefix="mclips-sin-render-")
    carpeta = Path(_carpeta_barrera)
    os.environ["MCLIPS_RENDER_INTENTOS"] = str(carpeta / "intentos.txt")  # uno por proceso: con xdist, uno por worker
    (carpeta / "intentos.txt").touch()
    for nombre in ("npx", "hyperframes"):
        # El de verdad se busca una sola vez: un worker de xdist hereda el PATH con la pega del proceso principal.
        real = os.environ.get(f"MCLIPS_{nombre.upper()}_REAL") or shutil.which(nombre)
        if not real:
            continue  # sin el programa, `hace_falta` tiene que seguir saltando la prueba
        os.environ[f"MCLIPS_{nombre.upper()}_REAL"] = real
        pega = carpeta / nombre
        pega.write_text(PEGA_HYPERFRAMES.format(nombre=nombre, aviso=AVISO_BLOQUEADO, salida=SALIDA_BLOQUEADO, real=real),
                        encoding="utf-8")
        pega.chmod(0o755)
    blender = carpeta / "blender-bloqueado"
    blender.write_text(PEGA_BLENDER.format(aviso=AVISO_BLOQUEADO, salida=SALIDA_BLOQUEADO), encoding="utf-8")
    blender.chmod(0o755)
    os.environ["MCLIPS_BLENDER"] = str(blender)
    os.environ["PATH"] = f"{carpeta}{os.pathsep}{os.environ.get('PATH', '')}"


def renders_intentados() -> int:
    """Tamaño del registro de intentos de render de este proceso (0 si no hay barrera)."""
    registro = os.environ.get("MCLIPS_RENDER_INTENTOS")
    return os.path.getsize(registro) if registro and os.path.exists(registro) else 0


def pytest_configure(config):
    config.addinivalue_line("markers", "lento: usa Whisper con un modelo real (se salta si no hay modelo)")
    config.addinivalue_line("markers", "render: renderiza de verdad con HyperFrames o Blender (solo con MCLIPS_CON_RENDER=1)")
    if SIN_RENDER:
        cerrar_renders()


def pytest_unconfigure(config):
    global _carpeta_barrera
    if _carpeta_barrera:
        shutil.rmtree(_carpeta_barrera, ignore_errors=True)
        _carpeta_barrera = None


def pytest_collection_modifyitems(config, items):
    """Primera barrera: la prueba marcada `render` se salta si no se ha pedido renderizar."""
    if not SIN_RENDER:
        return
    saltar = pytest.mark.skip(reason="renderiza de verdad: solo con MCLIPS_CON_RENDER=1")
    for item in items:
        if "render" in item.keywords:
            item.add_marker(saltar)


@pytest.fixture(autouse=True)
def _sin_renders():
    antes = renders_intentados()
    yield
    if renders_intentados() > antes:
        with open(os.environ["MCLIPS_RENDER_INTENTOS"], encoding="utf-8") as f:
            f.seek(antes)
            intento = f.read().strip().splitlines()[-1]
        pytest.fail(f"Esta prueba intentó renderizar de verdad ({intento[:200]}). {AVISO_BLOQUEADO}", pytrace=False)


def hace_falta(*programas: str) -> None:
    for p in programas:
        if shutil.which(p) is None:
            pytest.skip(f"falta el programa {p}")


@pytest.fixture(scope="session")
def clip_sintetico(tmp_path_factory) -> Path:
    """Clip vertical de 10 s con imagen de prueba, tono y metadatos «delatores»."""
    hace_falta("ffmpeg")
    ruta = tmp_path_factory.mktemp("clips") / "clip.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-f", "lavfi", "-i", "testsrc=size=180x320:rate=30:duration=10",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=10",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-metadata", "title=Titulo secreto", "-metadata", "comment=comentario",
        "-metadata", "artist=Alguien", "-metadata", "location=+40.4168-003.7038/",
        "-metadata", "creation_time=2026-01-02T03:04:05Z",
        "-movflags", "+use_metadata_tags", str(ruta),
    ], check=True)
    return ruta


@pytest.fixture(scope="session")
def clip_distinto(tmp_path_factory) -> Path:
    """Otro clip de 10 s con imagen distinta, para comprobar que la huella cambia."""
    hace_falta("ffmpeg")
    ruta = tmp_path_factory.mktemp("clips") / "otro.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-f", "lavfi", "-i", "mandelbrot=size=180x320:rate=30",
        "-t", "10", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(ruta),
    ], check=True)
    return ruta


def preparar_trabajo(base: Path, motor: str, archivos: dict[str, Path], opciones: dict | None = None) -> Path:
    """Crea base/trabajo con entrada.json y copia los archivos de entrada; devuelve la ruta de entrada.json.

    Para fixtures de módulo que ejecutan un motor caro una sola vez (con tmp_path_factory); en una prueba, crear_trabajo.
    """
    carpeta = base / "trabajo"
    (carpeta / "entrada").mkdir(parents=True, exist_ok=True)
    entradas = {}
    for clave, origen in archivos.items():
        destino = carpeta / "entrada" / Path(origen).name
        shutil.copyfile(origen, destino)
        entradas[clave] = f"entrada/{Path(origen).name}"
    entrada = {
        "version_contrato": 1,
        "trabajo_id": ID_TRABAJO,
        "motor": motor,
        "marca_id": ID_MARCA,
        "entradas": entradas,
        "opciones": opciones or {},
        "carpeta_salida": "salida/",
    }
    ruta = carpeta / "entrada.json"
    ruta.write_text(json.dumps(entrada, ensure_ascii=False), encoding="utf-8")
    return ruta


@pytest.fixture()
def crear_trabajo(tmp_path):
    """Crea una carpeta de trabajo con entrada.json y copia los archivos de entrada.

    Uso: crear_trabajo("huella", {"video": origen}, opciones={}) -> ruta de entrada.json
    """
    def _crear(motor: str, archivos: dict[str, Path], opciones: dict | None = None) -> Path:
        return preparar_trabajo(tmp_path, motor, archivos, opciones)
    return _crear


def ejecutar_motor(nombre: str, entrada: Path, entorno: dict | None = None, timeout: float = 600):
    """Lanza motores/<nombre>/ejecutar.py como lo hará el servidor y devuelve (proceso, resultado)."""
    import os
    env = dict(os.environ)
    if entorno:
        env.update(entorno)
    proc = subprocess.run(
        [sys.executable, str(MOTORES / nombre / "ejecutar.py"), "--entrada", str(entrada)],
        capture_output=True, text=True, env=env, timeout=timeout,
    )
    ruta = entrada.parent / "resultado.json"
    resultado = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else None
    return proc, resultado


def esquema(nombre: str) -> dict:
    return json.loads((MOTORES / "comun" / "esquemas" / nombre).read_text(encoding="utf-8"))
