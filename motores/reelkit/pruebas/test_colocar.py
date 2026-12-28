"""Fase 2 de la auditoría (23-dic): textos fuera de la cara (F1-1, F2-2, F2-9, F2-16) y frases completas, sin «…»."""
from __future__ import annotations

import re

import pytest

from reelkit.kit.engine import colocar
from test_estilo_replica import construir, estilo

VOZ = ("18.875 dólares es lo que hice en siete días con mi agencia de AI vendiendo aquí en Estados Unidos y en este vídeo "
       "te voy a mostrar los sistemas exactos que utilicé para que los puedas copiar.").split()
PALABRAS = [{"text": t, "start": i * 0.5, "end": i * 0.5 + 0.45} for i, t in enumerate(VOZ + ["hola"] * 38)]
CARA = [620, 1010]


def _px(patron, texto):
    return float(re.search(patron, texto).group(1))


def rotulo(index):
    css = re.search(r"#rotulo-t \{[^}]*\}", index).group(0)
    return _px(r'<div id="rotulo"[^>]*?top:(\d+)px', index), _px(r"font-size:(\d+)px", css), \
        _px(r'<div id="rotulo"[^>]*data-duration="([\d.]+)"', index), css


def subtitulo_cierre(caps):
    return 1920 - int(re.findall(r"\.cap\.cta \{ top:auto; bottom:(\d+)px", caps)[-1]), int(re.findall(r"\.cap\.cta \.in \{[^}]*?font-size:(\d+)px", caps)[-1])


def subtitulo(caps):
    abajo = [1920 - int(x) for x in re.findall(r"\.cap, \.cap\.solo \{ top:auto; bottom:(\d+)px", caps)][-1]
    return abajo - estilo.alto_subtitulo(int(_px(r"\.cap \.in, \.cap\.solo \.in \{ font-size:(\d+)px", caps))), abajo


@pytest.mark.parametrize("texto, maximo, sale", [
    (" ".join(VOZ), 60, "18.875 dólares es lo que hice en siete días"),
    ("Hoy te cuento algo.", 60, "Hoy te cuento algo."),
    ("Tres errores te están frenando, y el último lo comete casi todo el mundo sin saberlo", 60, "Tres errores te están frenando"),
    ("¿Quieres saber cómo vendí mi primera casa en Miami sin tener ni un solo dólar ahorrado?", 60,
     "¿Quieres saber cómo vendí mi primera casa en Miami?"),
    ("Esto…", 60, "Esto"),
])
def test_la_frase_acaba_en_una_pausa_y_nunca_en_puntos(texto, maximo, sale):
    assert colocar.frase_completa(texto, maximo) == sale


def test_sin_pausa_no_acaba_en_una_palabra_que_deja_la_frase_colgando():
    corto = colocar.frase_completa("Nadie sabe realmente cuánto dinero cuesta la mejor cámara", 47)
    assert corto == "Nadie sabe realmente cuánto dinero cuesta"


def test_el_rotulo_y_los_subtitulos_del_estilo_25_dejan_la_cara_libre(tmp_path):
    index, caps = construir(tmp_path, {"cara": CARA, "rotulo": {"y": 910, "size": 44, "lineas": 2},
                                       "look": {"caption": {"size": 44, "y": 910}}}, palabras=PALABRAS)
    top, size, dura, css = rotulo(index)
    arriba, abajo = subtitulo(caps)
    assert "line-clamp" not in css and "…" not in re.search(r'id="rotulo-t">([^<]*)', index).group(1)
    assert arriba >= CARA[1] and abajo <= 1330
    assert top + size * 1.15 <= CARA[0] or top >= abajo
    assert dura > 10


def test_con_zoom_cuenta_la_cara_ampliada(tmp_path):
    _, caps = construir(tmp_path, {"cara": [400, 900], "presenter": {"auto": {"every": 2, "zoom": 1.2}},
                                   "look": {"caption": {"size": 44, "y": 800}}}, palabras=PALABRAS)
    assert subtitulo(caps)[0] >= 560 - 1.2 * 560 + 1.2 * 900


def test_si_la_cara_llena_la_pantalla_el_rotulo_solo_sale_al_principio(tmp_path):
    index, _ = construir(tmp_path, {"cara": [150, 1200], "rotulo": {"y": 600, "size": 64}, "look": {"caption": {"size": 60, "y": 900}}},
                         palabras=PALABRAS)
    assert rotulo(index)[2] == pytest.approx(3.0)


def test_con_un_primer_plano_los_subtitulos_van_bajo_la_barbilla_y_el_rotulo_arriba_todo_el_reel(tmp_path):
    # La cara medida en el bruto de la auditoría (23-dic): 312–1257 px.
    index, caps = construir(tmp_path, {"cara": [312, 1257], "rotulo": {"y": 886, "size": 56, "fondo": "caja"}, "rotulo_frase":
                                       "Hice 18.875 dólares en siete días con mi agencia", "presenter": {"auto": {"every": 2, "zoom": 1.08}},
                                       "look": {"caption": {"size": 60, "y": 725}}}, palabras=PALABRAS)
    arriba, abajo = subtitulo(caps)
    assert arriba >= 1257 and abajo <= 1330 and subtitulo_cierre(caps)[0] == abajo
    top, _, dura, _ = rotulo(index)
    assert top == 120 and dura > 10 and "text-wrap:balance" in index


def test_con_franjas_y_primer_plano_rotulo_y_subtitulos_van_en_la_franja_de_arriba(tmp_path):
    # Estilo 01 con el bruto de la auditoría: el encuadre baja la cara y bajo la barbilla no queda sitio.
    index, caps = construir(tmp_path, {"cara": [312, 1257], "marco": {"tipo": "franjas", "alto": 0.574, "color": "#000000"},
                                       "rotulo": {"y": 255, "size": 62}, "look": {"caption": {"size": 68, "y": 1120}}}, palabras=PALABRAS)
    arriba, abajo = subtitulo(caps)
    top, size, dura, _ = rotulo(index)
    y, size_cierre = subtitulo_cierre(caps)
    assert size_cierre == 68 and y <= 682  # en el cierre tampoco van sobre la nariz
    assert abajo <= 409 and top >= 120 and top + 2 * size * 1.15 <= arriba and dura > 10


def test_sin_cara_los_textos_van_donde_dice_el_estilo(tmp_path):
    index, caps = construir(tmp_path, {"rotulo": {"y": 300, "size": 50}, "look": {"caption": {"size": 60, "y": 725}}}, palabras=PALABRAS)
    assert rotulo(index)[0] == 300 and subtitulo(caps)[0] == 725


def test_la_frase_de_claude_manda_y_va_escapada(tmp_path):
    index, _ = construir(tmp_path, {"rotulo": {}, "rotulo_frase": "Gané <18.875 $> en 7 días"}, palabras=PALABRAS)
    assert 'id="rotulo-t">Gané &lt;18.875 $&gt; en 7 días<' in index


def test_el_emoji_no_cae_encima_del_rotulo_ni_de_la_cara(tmp_path):
    index, _ = construir(tmp_path, {"cara": CARA, "rotulo": {"y": 300, "size": 60}, "look": {"caption": {"size": 50, "y": 1100}},
                                    "graficos_clip": [{"tipo": "icono", "t": 5, "dur": 2, "emoji": "💰", "texto": "7 días"}]},
                         palabras=PALABRAS)
    host = re.search(r'<div id="g0"[^>]*>', index).group(0)
    m = re.search(r"translateY\((-?\d+)px\) scale\(([\d.]+)\)", host)
    dy, k = (float(m.group(1)), float(m.group(2))) if m else (0, 1)
    arriba, alto = dy + k * 230, k * 290
    top, size, _, _ = rotulo(index)
    if 'tl.to("#rotulo-t",{opacity:0' not in index:
        assert arriba + alto <= top or arriba >= top + size * 1.15
    assert arriba + alto <= CARA[0] or arriba >= CARA[1]


@pytest.mark.parametrize("cara", [[307, 1318], [312, 1257], [100, 700]])
@pytest.mark.parametrize("alto", [0.48, 0.5625, 0.574])
def test_con_franjas_la_cara_medida_queda_en_el_centro_del_marco(tmp_path, cara, alto):
    # Edición real del 24-dic (estilo 14, cara en 307–1318): el marco centraba una cara supuesta en 560 y cortaba la boca.
    index, _ = construir(tmp_path, {"cara": cara, "marco": {"tipo": "franjas", "alto": alto, "color": "#000000"},
                                    "presenter": {"auto": {"every": 2, "zoom": 1.2}}}, palabras=PALABRAS)
    encuadres = re.findall(r'"#pres-move",\{x:[-\d.]+,y:([-\d.]+),scale:([\d.]+)', index)
    zm = min(1.0, round(alto * 1920) / (cara[1] - cara[0]))  # F1-4: si la cara no cabe, todo se aleja
    assert {float(z) for _, z in encuadres} >= {round(zm, 4), round(1.2 * zm, 4)}
    for y, z in ((float(y), float(z)) for y, z in encuadres):
        # 960 = centro del marco; solo se aparta si el vídeo dejaría de tapar la banda.
        borde = (1920 - round(alto * 1920)) // 2
        centro = y + z * sum(cara) / 2
        assert centro == pytest.approx(960, abs=1) or y == pytest.approx(borde, abs=.1), (y, z)
