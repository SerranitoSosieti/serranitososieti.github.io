# Serranito Sosieti

La web de https://serranitososieti.github.io

Este repositorio es público: todo lo que se sube se puede leer, también las versiones anteriores.

- `cronicas/`: una crónica por archivo (`mesa-7.md`). Para escribir una nueva, copia `plantilla.md`.
- `sitio/`: la página, las imágenes, los vídeos y la tipografía (Fraunces, licencia OFL).
- `config.json`: dirección, clave del formulario y si la web aparece en Google.
- `generar.mjs`: junta todo. GitHub lo ejecuta y publica en cada cambio de la rama `main`.

Para probarla en local: `node generar.mjs --prueba` y sirve la carpeta `_sitio/`.
