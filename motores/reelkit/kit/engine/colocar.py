"""PARCHE Maestria Clips (fase 2 de la auditoría, 23-dic): dónde cabe un texto sin tapar la cara y cómo acortar una frase
sin dejarla en «…». Sin dependencias: lo usan el kit (build.py) y el motor de versiones."""
import re

MARGEN_CARA = 30
# Donde una frase hablada se puede cortar y seguir entendiéndose: antes de una conjunción (mejor) o de una preposición.
CONJUNCIONES = set("y e o u pero porque aunque cuando mientras así sino pues and or but because although when while so".split())
PREPOSICIONES = set("para con en sin por desde hasta sobre entre según for with in without from until about between by".split())
# Una frase no acaba en estas palabras.
FLOJAS = CONJUNCIONES | PREPOSICIONES | set(
    "a al de del el la los las un una unos unas lo que se me te nos le les mi mis tu tus su sus es son no ni si como más muy "
    "este esta estos estas ese esa the of to at my your his her our their this that is are not if as very i you we".split())


def _clave(w):
    return w.strip("«»\"“”().,;:¿?¡!…").lower()


def frase_completa(texto, maximo):
    """`texto` entero si cabe en `maximo` letras; si no, hasta una pausa natural (una coma, una conjunción o, si no hay,
    una preposición) y, en último caso, hasta la última palabra que puede cerrar una frase. Nunca con «…». «» si no cabe
    ni una palabra."""
    texto = " ".join(texto.split())
    limpia = lambda t: re.sub(r"[\s,;:…]+$", "", t)
    if len(texto) <= maximo:
        return limpia(texto)
    palabras = texto.split()
    fuerte = floja = ultima = ""
    for i in range(1, len(palabras)):
        corto = limpia(" ".join(palabras[:i]))
        if len(corto) > maximo:
            break
        if _clave(palabras[i - 1]) in FLOJAS:
            continue
        ultima = corto
        if i < 4:
            continue
        if palabras[i - 1][-1] in ",;:.?!" or _clave(palabras[i]) in CONJUNCIONES:
            fuerte = corto
        elif _clave(palabras[i]) in PREPOSICIONES:
            floja = corto
    corto = fuerte or floja or ultima
    for abre, cierra in ("¿?", "¡!"):  # una pregunta cortada sigue siendo pregunta
        if corto.count(abre) > corto.count(cierra):
            corto = corto + cierra if len(corto) < maximo else corto.replace(abre, "", 1)
    return corto


def libres(arriba, abajo, tapados):
    """Los huecos [(a, b), …] entre `arriba` y `abajo` que dejan los tramos `tapados`."""
    out, desde = [], arriba
    for a, b in sorted(tapados):
        if a > desde:
            out.append((desde, min(a, abajo)))
        desde = max(desde, b)
    return [(a, b) for a, b in out + [(desde, abajo)] if b > a]


def sitio(alto, y, huecos):
    """El top más cercano a `y` donde cabe un bloque de `alto`; None si no cabe en ningún hueco."""
    tops = [min(max(y, a), b - alto) for a, b in huecos if b - a >= alto]
    return min(tops, key=lambda t: abs(t - y)) if tops else None


def menos_tapa(alto, tapado, huecos):
    """Sin hueco: el top, dentro de `huecos`, que menos pisa el tramo `tapado`; None si no cabe en ninguno."""
    tops = [t for a, b in huecos if b - a >= alto for t in (a, b - alto)]
    pisa = lambda t: max(0, min(t + alto, tapado[1]) - max(t, tapado[0]))
    return min(tops, key=pisa) if tops else None
