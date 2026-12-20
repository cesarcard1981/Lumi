# Lumi v2 - Tareas con Dino + Voz ElevenLabs

App simple y offline para que el nene haga sus tareas del día con la mascota dinosaurio.

## Cómo usarla

1. Abrí `index.html` en el navegador del celular o la compu.
2. Las tareas se guardan solas en el teléfono (localStorage).
3. Cada día se reinician automáticamente.

## Integrar la voz de ElevenLabs (local)

Generá estos audios cortos en ElevenLabs (español, voz divertida de dinosaurio o la que elijas) y guardalos en la carpeta `audio/` con estos nombres exactos:

| Archivo          | Texto sugerido                          |
|------------------|-----------------------------------------|
| `hola.mp3`       | ¡Hola! ¿Listo para las tareas de hoy?  |
| `muy_bien.mp3`   | ¡Muy bien! Completaste una más.        |
| `excelente.mp3`  | ¡Excelente trabajo!                    |
| `completada.mp3` | ¡Tarea lista!                          |
| `todo_listo.mp3` | ¡Wow! Completaste todas las tareas. ¡Sos un campeón! |

Una vez que pongas los archivos en `audio/`, la app los reproduce sola cuando:
- Se abre la app
- Completa una tarea
- Termina todas las del día

**Importante:** Los audios quedan 100% locales. No hace falta internet ni seguir pagando ElevenLabs después de generarlos.

## Personalizar

- Cambiá las tareas por defecto en el código (array `DEFAULT_TASKS`).
- Agregá más frases de voz editando `VOICE_PHRASES`.
- La mascota está en `images/dino.jpg`.

¡Listo para probar!
