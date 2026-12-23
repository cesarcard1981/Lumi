# Lumi - Tareas con Dino + Voz ElevenLabs

App offline para que Martino haga sus tareas del día y practique escritura con Lumi, el dinosaurio.

Funciona como sitio estático (GitHub Pages) y se puede instalar como PWA.

## Cómo usarla

1. Abrí la app en el celular o la compu.
2. Tocá una tarea y escribila. Lumi perdona mayúsculas, tildes, puntos y espacios de más, y te marca la siguiente letra si hay un error.
3. **Nueva tarea** queda siempre a la vista: papá dicta, Martino escribe, elige un dibujo y marca **Todos los días** o **Solo hoy**.
4. Las estrellas se acumulan, hay racha diaria y un álbum de stickers.
5. Todo se guarda en el teléfono. Si el almacenamiento está dañado, Lumi vuelve a las tareas de siempre.

## Instalar en el celular

En Chrome o Safari: menú → **Agregar a pantalla de inicio**. Después de la primera carga, la app y las voces funcionan sin internet.

En GitHub Pages la app queda en una ruta como `/Lumi/`. Todos los archivos usan rutas relativas (`./`).

## Voces locales

Los audios están en `audio/` y se reproducen así:

| Archivo | Cuándo suena |
|---------|----------------|
| `hola.mp3` | Al abrir la app o tocar a Lumi |
| `completada.mp3`, `muy_bien.mp3`, `excelente.mp3` | Al completar una tarea (se van turnando) |
| `todo_listo.mp3` | Cuando terminan todas las tareas del día |

## Desarrollo

No hace falta compilar. Serví la carpeta con cualquier servidor estático:

```bash
python3 -m http.server 8080
```

Tests:

```bash
node --test
```

## Personalizar

- Las tareas por defecto están en `lib.js` (`DEFAULT_TASKS`).
- Los stickers del álbum están en `STICKERS`.
- La mascota está en `images/dino.jpg`. Los íconos de la PWA salen de `images/dino-icon.jpg`.
