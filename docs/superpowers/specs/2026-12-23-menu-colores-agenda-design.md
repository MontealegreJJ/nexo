# Menú, colores y agenda que se reorganiza (v48 y v49)

Pedido y aprobado por Juan el 23 dic.

- **Menú** (`js/menu.js`): abajo, tres accesos que él escoge, el orbe y "Menú" con todas las páginas; en el PC, todas fijas a la izquierda. Página nueva → agregarla en `SECCIONES`. Reemplaza el dial, que obligaba a deslizar de una en una. Deslizar a la vecina sigue sirviendo.
- **Colores** (`js/temas.js`): `ajustes.tema` es un color cualquiera ('' = dorado). Cada dorado pasa al mismo tono del color nuevo, aclarándolo hasta que se lea bien. Rojo, amarillo, verde, tarjetas y categorías no cambian. En CSS no se escriben dorados fijos: `--p1`, `--p2`, `rgba(var(--prgb), …)`.
- **Agenda** (`js/agenda.js`, puro): `ordenar` convierte una orden en cambios que se guardan y se deshacen; `queSeMovio` compara el plan de antes y el de después; `sugerencia` propone máximo una cosa.
  - Lo que él pide se hace de una, con Deshacer. Lo que se le ocurre a Aria solo se propone.
  - Nunca propone quitar sueño. Las metas se cambian solo por esa semana (`ajustes.metasSemana`).
  - Las tareas ya van antes que las metas en el planeador, así que quitarle a juegos no ayuda a una tarea: ahí propone empezar antes o avisa que no cabe.
