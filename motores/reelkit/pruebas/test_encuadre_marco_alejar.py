"""F1-4 (tarea 4.4): con marco, si la cara no cabe en la banda se aleja el plano y los lados van del color del marco."""
from __future__ import annotations

import hashlib
import re
from types import SimpleNamespace

import pytest

from test_cierre_cara import _cta, _tops
from test_estilo_replica import construir, estilo
from test_logo_cierre import cierre
from reelkit.kit.engine import core

BANDA = (499, 1421)  # marco del estilo 14: 922 px
CARA = [307, 1318]  # 1.011 px, la medida en la edición real del 24-dic
COLOR = "#112233"
# index.html y composiciones con la cara de 800 px, sacada con el código de antes de la tarea 4.4 (8a39da2).
HUELLA_CABE = "49d383d8c12bbb0b6b7bddb9779a952bd988d838"


def montar(tmp_path, cara, **cambios):
    return construir(tmp_path, {"cara": cara, "marco": {"tipo": "franjas", "alto": 0.48, "color": COLOR},
                                "presenter": {"auto": {"every": 2, "zoom": 1.2}}, **cambios})[0]


def encuadres(index):
    return [tuple(map(float, e)) for e in re.findall(r'"#pres-move",\{x:([-\d.]+),y:([-\d.]+),scale:([\d.]+)', index)]


@pytest.mark.parametrize("cara, banda, zoom", [
    (CARA, BANDA, 0.912), ([300, 1100], BANDA, 1.0), (CARA, None, 1.0), (None, BANDA, 1.0), ([1, "x"], BANDA, 1.0),
    ([900, 300], BANDA, 1.0), ([0, 1920], BANDA, 922 / 1920),  # lo máximo: el vídeo aún tapa la banda
])
def test_zoom_marco(cara, banda, zoom):
    assert estilo.zoom_marco(cara, banda) == pytest.approx(zoom, abs=.001)


@pytest.mark.parametrize("cara", [CARA, [0, 1011], [909, 1920]])
def test_la_cara_que_no_cabe_se_aleja_hasta_verse_entera(tmp_path, cara):
    index = montar(tmp_path, cara)
    e = encuadres(index)
    assert {z for _, _, z in e} >= {0.912, 1.0944}  # 1,0 y 1,2 del estilo, por 922/1011
    for x, y, z in e:
        assert y <= BANDA[0] + .1 and y + z * 1920 >= BANDA[1] - .1  # la banda, tapada en vertical
        if z < 1:
            assert x == pytest.approx((1080 - z * 1080) / 2, abs=.1)  # centrado
        else:
            assert x <= 0 and x + z * 1080 >= 1080 - .1  # tapa todo el ancho: el relleno no se ve
        if z == 0.912:
            assert y + z * cara[0] >= BANDA[0] - .2 and y + z * cara[1] <= BANDA[1] + .2


def test_los_lados_van_del_color_del_marco_por_debajo_del_video(tmp_path):
    index = montar(tmp_path, CARA)
    fondo = re.search(r'<div id="marco-fondo"[^>]*style="([^"]*)"', index)
    assert fondo and "inset:0" in fondo.group(1) and f"background:{COLOR}" in fondo.group(1)
    assert "z-index:4" in fondo.group(1) and "#pres-clip { position:absolute; inset:0; z-index:5; }" in index
    assert index.index('id="bg"') < fondo.start() < index.index('id="pres-clip"')


def test_si_la_cara_cabe_sale_identico_a_antes(tmp_path):
    index = montar(tmp_path, [300, 1100])
    todo = index.encode() + b"".join(p.read_bytes() for p in sorted((tmp_path / "compositions").glob("*.html")))
    assert hashlib.sha1(todo).hexdigest() == HUELLA_CABE


def test_la_cara_calculada_con_zoom_marco_cae_en_la_banda():
    ctx = SimpleNamespace(solo=True, spec={"cara": CARA, "marco": {"tipo": "franjas", "alto": 0.48}})
    E, m = estilo.leer(ctx.spec), estilo.colocar.MARGEN_CARA
    tf = lambda z: estilo.encuadre_y(E, ctx, z)
    a, b = estilo.cara_del_reel(ctx, {estilo.zoom_marco(CARA, BANDA)}, tf)  # sin recortar a la banda
    assert (a + m, b - m) == pytest.approx(BANDA, abs=.1)
    a, b = estilo.cara_del_reel(ctx, {1.0}, tf)  # con el zoom viejo se salía
    assert a + m < BANDA[0] and b - m > BANDA[1]


def test_el_gancho_esquiva_la_cara_ya_alejada(tmp_path):
    # presenter.face baja la cara: por encima queda sitio en la banda y se nota con qué zoom se calculó.
    index = montar(tmp_path, CARA, presenter={"face": [540, 300], "auto": {"every": 2, "zoom": 1.0}},
                   hook={"words": 3, "y": 700, "style": "box"})
    top = int(re.search(r'id="hook"[^>]*top:(\d+)px', index).group(1))
    alto = 88 * 1.05 + 30  # un renglón
    frente = 499 + 922 / 1011 * CARA[0]  # encuadre tope de la banda + cara alejada
    assert top == int(frente - estilo.colocar.MARGEN_CARA - alto)


def test_el_cierre_esquiva_la_cara_ya_alejada(tmp_path):
    cara = [380, 650, 700, 1200]
    montar(tmp_path, CARA, cta=_cta(style="texto", cara=cara))
    z = 922 / 1011
    # La cara del cierre, con el zoom 1 y el del golpe (1,15), por el del marco.
    ys = [min(499, max(1421 - k * 1920, 960 - k * sum(CARA) / 2)) + k * v for k in (z, 1.15 * z) for v in (650, 1200)]
    assert _tops(cierre(tmp_path))["cta-txt"] == 700 + core.desplazar((540, 972), (380, min(ys), 700, max(ys)))
