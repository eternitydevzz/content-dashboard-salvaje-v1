"""F2-22 (fase 4.1): sombra suave automática cuando el texto cae sobre una zona clara. El motor mide el brillo de la
zona del rótulo y de los subtítulos en imágenes que ya existen (el vídeo montado y el B-roll); el kit pone la sombra solo
donde el estilo no trae ninguna. Sobre fondo oscuro, el HTML es idéntico al de siempre."""
from __future__ import annotations

import pytest

from test_estilo_replica import construir

cv2 = pytest.importorskip("cv2")
np = pytest.importorskip("numpy")

LOOK = {"caption": {"size": 60, "weight": 500, "color": "white", "shadow": "none", "stroke": 0, "y": 1300}}
ROTULO = {"texto": "gancho", "y": 300, "size": 48, "color": "#FFFFFF", "fondo": "ninguno", "sombra": "ninguna"}
SUAVE = "0 4px 18px rgba(0,0,0,.55)"


def imagen(tmp_path, nombre, gris):
    ruta = tmp_path / nombre
    cv2.imwrite(str(ruta), np.full((1920, 1080, 3), gris, dtype=np.uint8))
    return ruta


def test_imagen_blanca_marca_las_dos_zonas_y_negra_no_toca_el_spec(tmp_path):
    from reelkit import ejecutar

    spec = {"look": LOOK, "rotulo": ROTULO}
    assert ejecutar.fondo_claro(spec, [imagen(tmp_path, "blanca.png", 255)])["fondo_claro"] == {"rotulo": True, "subtitulos": True}
    assert ejecutar.fondo_claro(spec, [imagen(tmp_path, "negra.png", 0)]) == spec  # ni la clave
    # un valor de una edición anterior no vale: se mide otra vez
    assert "fondo_claro" not in ejecutar.fondo_claro({**spec, "fondo_claro": {"rotulo": True}}, [imagen(tmp_path, "n2.png", 0)])
    # sin nada que medir, o con un archivo que no se lee, el spec sale igual (no rompe)
    assert ejecutar.fondo_claro(spec, []) == spec
    assert ejecutar.fondo_claro(spec, [tmp_path / "no-existe.mp4"]) == spec


def test_solo_la_zona_clara_cuenta(tmp_path):
    from reelkit import ejecutar

    # claro solo arriba (donde va el rótulo); abajo, oscuro
    cuadro = np.zeros((1920, 1080, 3), dtype=np.uint8)
    cuadro[200:600] = 255
    ruta = tmp_path / "arriba.png"
    cv2.imwrite(str(ruta), cuadro)
    assert ejecutar.fondo_claro({"look": LOOK, "rotulo": ROTULO}, [ruta])["fondo_claro"] == {"rotulo": True}


def test_el_html_lleva_la_sombra_solo_con_fondo_claro(tmp_path):
    (tmp_path / "oscuro").mkdir()
    (tmp_path / "claro").mkdir()
    base = {"look": LOOK, "rotulo": ROTULO}
    index0, caps0 = construir(tmp_path / "oscuro", base)
    index1, caps1 = construir(tmp_path / "claro", {**base, "fondo_claro": {"rotulo": True, "subtitulos": True}})
    assert SUAVE not in index0 and SUAVE not in caps0  # el estilo no trae sombra y el fondo es oscuro: como siempre
    assert SUAVE in index1  # el rótulo
    assert SUAVE in caps1  # los subtítulos
    # y sin zonas claras el HTML es idéntico al de un spec que nunca tuvo la clave
    (tmp_path / "oscuro2").mkdir()
    index2, caps2 = construir(tmp_path / "oscuro2", {**base, "fondo_claro": {}})
    assert (index2, caps2) == (index0, caps0)


def test_letra_oscura_no_necesita_sombra_sobre_fondo_claro(tmp_path):
    oscura = {"look": {"caption": {**LOOK["caption"], "color": "ink"}}, "rotulo": {**ROTULO, "color": "#101010"}}
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    assert construir(tmp_path / "a", oscura) == construir(tmp_path / "b", {**oscura, "fondo_claro": {"rotulo": True, "subtitulos": True}})


def test_no_pisa_la_sombra_que_ya_trae_el_estilo(tmp_path):
    dura = {"look": {"caption": {**LOOK["caption"], "shadow": "hard"}}, "rotulo": {**ROTULO, "sombra": "dura"}}
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    a, _ = construir(tmp_path / "a", dura)
    b, _ = construir(tmp_path / "b", {**dura, "fondo_claro": {"rotulo": True, "subtitulos": True}})
    assert a == b


# ------------------------------------------------------------------ F2-19: «Pero de Qué»
def test_f2_19_la_mayuscula_tras_un_signo_de_apertura_no_queda_en_medio_del_renglon(tmp_path):
    textos = ["Pero", "de", "¿Qué", "hablamos?", "¿Qué", "es", "¡IA", "hoy!"]
    # una pausa tras «hablamos?» (≥ 0,14 s): el segundo «¿Qué» empieza renglón
    inicios = [0, 0.5, 1.0, 1.5, 2.4, 2.9, 3.4, 3.9]
    palabras = [{"text": t, "start": a, "end": a + 0.45} for t, a in zip(textos, inicios)]
    palabras += [{"text": "hola", "start": 5 + i * 0.5, "end": 5.4 + i * 0.5} for i in range(60)]
    _, caps = construir(tmp_path, palabras=palabras)
    assert ">Pero</span>" in caps and ">qué</span>" in caps  # «Pero de qué», no «Pero de Qué»
    assert ">Qué</span>" in caps  # al empezar el renglón, la mayúscula se queda
    assert ">IA</span>" in caps  # una sigla no se toca

