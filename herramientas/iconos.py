"""Genera el logo de Aria (orbe dorado con anillo segmentado sobre negro).

Uso: python herramientas/iconos.py   (desde la carpeta ARIA)
Escribe icon.svg, icon-192.png, icon-512.png y icon-maskable-512.png.
El mismo dibujo, en vector, está en celular/app/src/main/res/drawable/ic_aria.xml.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
FONDO = (5, 3, 2)
DORADO = (245, 176, 65)
NARANJA = (255, 138, 31)
CLARO = (255, 243, 196)

# Medidas sobre un lienzo de 512 (todo cabe en la zona segura de 0,8 para íconos "maskable")
ANILLO_R, ANILLO_ANCHO = 168, 24          # anillo exterior partido en 12 segmentos
SEGMENTOS, HUECO = 12, 9                  # grados de hueco entre segmentos
INTERIOR_R, INTERIOR_ANCHO = 124, 6       # anillo interior fino
NUCLEO_R = 76                             # orbe del centro


def svg() -> str:
    paso = 360 / SEGMENTOS
    trozo = paso - HUECO
    import math
    arcos = []
    for i in range(SEGMENTOS):
        a0 = math.radians(-90 + i * paso + HUECO / 2)
        a1 = math.radians(-90 + i * paso + HUECO / 2 + trozo)
        x0, y0 = 256 + ANILLO_R * math.cos(a0), 256 + ANILLO_R * math.sin(a0)
        x1, y1 = 256 + ANILLO_R * math.cos(a1), 256 + ANILLO_R * math.sin(a1)
        arcos.append(f'M{x0:.1f} {y0:.1f}A{ANILLO_R} {ANILLO_R} 0 0 1 {x1:.1f} {y1:.1f}')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="n" cx="50%" cy="45%" r="55%">
      <stop offset="0" stop-color="#fff3c4"/><stop offset=".55" stop-color="#f5b041"/><stop offset="1" stop-color="#ff8a1f"/>
    </radialGradient>
    <radialGradient id="h" r="50%"><stop offset="0" stop-color="#ff8a1f" stop-opacity=".45"/><stop offset="1" stop-color="#ff8a1f" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="#050302"/>
  <circle cx="256" cy="256" r="150" fill="url(#h)"/>
  <path d="{' '.join(arcos)}" fill="none" stroke="#f5b041" stroke-width="{ANILLO_ANCHO}" stroke-linecap="round"/>
  <circle cx="256" cy="256" r="{INTERIOR_R}" fill="none" stroke="#ff8a1f" stroke-width="{INTERIOR_ANCHO}" stroke-opacity=".8"/>
  <circle cx="256" cy="256" r="{NUCLEO_R}" fill="url(#n)"/>
</svg>
'''


def png(lado: int, redondo: bool) -> Image.Image:
    k = 4 * lado / 512                      # se dibuja a 4x y se reduce, para bordes suaves
    L = int(512 * k)
    c = L / 2
    img = Image.new('RGBA', (L, L), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if redondo:
        d.rounded_rectangle([0, 0, L - 1, L - 1], radius=int(112 * k), fill=FONDO)
    else:
        d.rectangle([0, 0, L, L], fill=FONDO)

    # halo naranja suave
    halo = Image.new('RGBA', (L, L), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse([c - 130 * k, c - 130 * k, c + 130 * k, c + 130 * k], fill=NARANJA + (110,))
    img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(40 * k)))
    d = ImageDraw.Draw(img)

    paso = 360 / SEGMENTOS
    r, w = ANILLO_R * k, ANILLO_ANCHO * k
    caja = [c - r - w / 2, c - r - w / 2, c + r + w / 2, c + r + w / 2]
    for i in range(SEGMENTOS):
        a0 = -90 + i * paso + HUECO / 2
        d.arc(caja, a0, a0 + paso - HUECO, fill=DORADO, width=int(w))

    r, w = INTERIOR_R * k, INTERIOR_ANCHO * k
    d.ellipse([c - r - w / 2, c - r - w / 2, c + r + w / 2, c + r + w / 2], outline=NARANJA + (205,), width=int(w))

    # núcleo con degradado: círculos concéntricos de afuera hacia adentro
    R = NUCLEO_R * k
    pasos = int(R)
    for j in range(pasos, 0, -1):
        t = j / pasos                          # 1 en el borde, 0 en el centro
        if t > 0.55:
            u = (t - 0.55) / 0.45
            col = tuple(round(DORADO[i] + (NARANJA[i] - DORADO[i]) * u) for i in range(3))
        else:
            u = t / 0.55
            col = tuple(round(CLARO[i] + (DORADO[i] - CLARO[i]) * u) for i in range(3))
        rr = R * t
        dy = -0.1 * R * (1 - t)               # el brillo un poco hacia arriba
        d.ellipse([c - rr, c - rr + dy, c + rr, c + rr + dy], fill=col)
    return img.resize((lado, lado), Image.LANCZOS)


def vector_android() -> str:
    """Frente del ícono adaptable de Android (el fondo negro lo pone ic_launcher.xml)."""
    import math
    paso = 360 / SEGMENTOS
    arcos = []
    for i in range(SEGMENTOS):
        a0 = math.radians(-90 + i * paso + HUECO / 2)
        a1 = math.radians(-90 + i * paso + paso - HUECO / 2)
        x0, y0 = 256 + ANILLO_R * math.cos(a0), 256 + ANILLO_R * math.sin(a0)
        x1, y1 = 256 + ANILLO_R * math.cos(a1), 256 + ANILLO_R * math.sin(a1)
        arcos.append(f'M{x0:.1f},{y0:.1f}A{ANILLO_R},{ANILLO_R} 0,0 1,{x1:.1f},{y1:.1f}')
    circulo = lambda r: f'M{256 - r},256a{r},{r} 0,1 0,{2 * r},0a{r},{r} 0,1 0,{-2 * r},0'
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por herramientas/iconos.py: el mismo logo de la app web -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="512" android:viewportHeight="512">
    <group android:pivotX="256" android:pivotY="256" android:scaleX="0.62" android:scaleY="0.62">
        <path android:pathData="{' '.join(arcos)}" android:strokeColor="#F5B041" android:strokeWidth="{ANILLO_ANCHO}" android:strokeLineCap="round" />
        <path android:pathData="{circulo(INTERIOR_R)}" android:strokeColor="#CCFF8A1F" android:strokeWidth="{INTERIOR_ANCHO}" />
        <path android:pathData="{circulo(NUCLEO_R)}" android:fillColor="#FF8A1F" />
        <path android:pathData="{circulo(NUCLEO_R - 10)}" android:fillColor="#F5B041" />
        <path android:pathData="{circulo(30)}" android:fillColor="#FFF3C4" />
    </group>
</vector>
'''


if __name__ == '__main__':
    destino = RAIZ / 'celular/app/src/main/res/drawable/ic_aria_frente.xml'
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(vector_android(), encoding='utf-8')
    (RAIZ / 'icon.svg').write_text(svg(), encoding='utf-8')
    png(192, True).save(RAIZ / 'icon-192.png', optimize=True)
    png(512, True).save(RAIZ / 'icon-512.png', optimize=True)
    png(512, False).save(RAIZ / 'icon-maskable-512.png', optimize=True)
    print('Listo: icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png')
