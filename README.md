# Lumi v2 - Tareas con Dino + Voz ElevenLabs + Práctica de escritura

App simple, offline y divertida para que el nene haga sus tareas del día con la mascota dinosaurio, practicando escritura al mismo tiempo.

## Mejoras de la Versión 2

- **Práctica de escritura integrada**: para completar una tarea hay que escribirla correctamente con el teclado del celular.
- **Voz con ElevenLabs**: audios locales (hola, completada, todo listo, etc.). Quedan offline, no dependen de suscripción.
- **Diseño más infantil**: tipografía Fredoka, colores vivos, tarjetas redondeadas, fondo con nubes y estrellas.
- **Animaciones CSS avanzadas**: dinosaurio flotante, entrada de tareas, checkbox giratorio, barra con shimmer, explosión de estrellas al completar.
- **Destildar tareas**: se puede tocar una tarea ya hecha para desmarcarla y rehacerla.
- **Progreso y reinicio diario** automáticos.
- Completamente offline y sin dependencias externas (excepto la fuente de Google Fonts).

## Cómo usarla

1. Abrí `index.html` en el navegador del celular o la compu.
2. Las tareas se guardan solas (localStorage).
3. Cada día se reinician automáticamente.

## Audios (ElevenLabs)

Generá estos archivos y ponelos en la carpeta `audio/`:

| Archivo          | Texto sugerido                          |
|------------------|-----------------------------------------|
| `hola.mp3`       | ¡Hola! ¿Listo para las tareas de hoy?  |
| `muy_bien.mp3`   | ¡Muy bien! Completaste una más.        |
| `excelente.mp3`  | ¡Excelente trabajo!                    |
| `completada.mp3` | ¡Tarea lista!                          |
| `todo_listo.mp3` | ¡Wow! Completaste todas las tareas. ¡Sos un campeón! |

Una vez generados, quedan locales para siempre.

## Tareas por defecto

- Cepillarse los dientes
- Ordenar la pieza
- Beber agua
- Ir al baño
- Ordenar los juguetes

Podés agregar más desde la app.

¡Listo para usar!
