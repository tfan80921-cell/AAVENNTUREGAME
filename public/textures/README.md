# Texturas KTX2 (opcional)

El juego genera texturas procedurales en runtime. Si colocas aquí archivos
`.ktx2` con estos nombres, se usarán **en lugar** del canvas (menos VRAM):

| Archivo           | Uso                          |
|-------------------|------------------------------|
| `grass.ktx2`      | Suelo pradera                |
| `road.ktx2`       | Carretera pradera            |
| `desertSand.ktx2` | Suelo Guajira                |
| `guajiraRoad.ktx2`| Carretera Guajira            |
| `coastalSand.ktx2`| Suelo costa                  |
| `coastalRoad.ktx2`| Carretera costa              |
| `wayuuPattern.ktx2` | Patrón Wayuu               |

## Cómo generar (KTX-Software / toktx)

```bash
# Instalar KTX-Software (toktx) en el sistema, luego:
toktx --t2 --encode etc1s --assign_oetf srgb grass.ktx2 grass.png
```

O con basisu:

```bash
basisu -ktx2 -uastc grass.png
```

Copia el `.ktx2` a esta carpeta y añade su nombre (sin extensión) a
`ktx2-manifest.json`. Así el navegador solo solicita texturas que existen. El
loader está en `src/game/ktx2.ts`.
