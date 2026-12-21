# Aria aprende de Juan — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que Aria aprenda sola de lo que Juan le dice, le pide y hace, y lo use en la app, el reloj y la burbuja.

**Architecture:** Un módulo puro nuevo `js/memoria.js` (fusionar, filtrar, costumbres, armar la charla). `js/aria.js` guarda la charla de ayer, llama a Gemini una vez al día (`aprender`) y arma el system con tres grupos. `nube.js` sube las costumbres en `resumen`; la función `reloj` las usa en su system.

**Tech Stack:** JS plano (módulos ES), pruebas en el navegador (`pruebas/*.test.html`, servidor "aria" puerto 8140), Deno para revisar y armar `reloj`.

**Spec:** `docs/superpowers/specs/2026-12-21-memoria-aprende-design.md`

## Global Constraints
- Tope de 200 cosas con `origen: 'auto'`; lo de Juan ("recuerda que…") nunca se borra solo.
- Nada con plata ni datos de bancos en lo aprendido.
- Una llamada a Gemini al día como máximo, solo con ≥ 2 mensajes de Juan, con sesión e internet.
- Lo que Juan borra va a `ajustes.aria.olvidados` (textos normalizados, máx. 300) y no se vuelve a aprender.
- Publicar = v45 (`nx-v45`, `?v=44`, `VERSION_APP = 45`). `pruebas/` no va a git.

## Review Focus
- Gemini devuelve texto que no es JSON (con ```json, con comentarios): `leerLista` debe sacar el arreglo o devolver [].
- Frases con plata escritas en palabras ("le debo cincuenta mil a Andrés"): se descartan.
- Dos celulares/abiertas a la vez aprendiendo el mismo día: la marca `nexo.aria.aprendido` es local; el duplicado lo frena `fusionar` por parecido.
- Charla de ayer vacía o solo del reloj: igual funciona con la del reloj.
- Costumbres con pocos datos: no inventa (umbrales mínimos).

---

### Task 1: `js/memoria.js` (puro)

**Files:** Create `js/memoria.js`; Test `pruebas/memoria.test.html`.

**Interfaces — Produces:**
- `normal(t: string): string` sin tildes, minúsculas, sin signos, espacios simples.
- `tienePlata(t: string): boolean` — `$`, números de ≥ 4 cifras, "N mil/k/lucas/palos/millón", cifras en palabras + "mil", "cuenta", "clave", "contraseña", "tarjeta terminada".
- `parecido(a, b): boolean` — mismo `normal`, o ≥ 80 % de las palabras de ≥ 3 letras del más corto están en el otro.
- `leerLista(texto: string): string[]` — saca el primer `[...]` y lo parsea; solo strings recortados de 4 a 160 letras; si falla, `[]`.
- `fusionar(memoria, nuevos: string[], olvidados: string[], ahora: number, tope = 200): { agregar: {texto, origen:'auto', creado}[], quitar: string[] }` — descarta plata, parecidos a memoria/olvidados/entre sí; si los `auto` pasan el tope, `quitar` lleva los ids de los auto más viejos.
- `charla(vistaApp, vistaReloj, max = 6000): { texto: string, deJuan: number }` — líneas "Juan: …" / "Aria: …" (solo `de` yo/aria), primero el reloj, recorta por el comienzo hasta `max`.
- `costumbres(D, hoyF = hoy()): string[]` — máx. 6, de las últimas 8 semanas: día de la semana con más gasto (si hay ≥ 15 gastos), las 2 categorías con más gasto, a qué hora suele anotar gastos de comida (por `creado`, si ≥ 8), hora mediana de acostarse y levantarse (`resumenSueno` de 14 días, si no `vacio`), días en que más trabaja (turnos, si ≥ 6).

- [ ] Escribir `pruebas/memoria.test.html` con casos: leerLista con ```json y basura; tienePlata ("le debo 50 mil a Andrés" sí, "le gusta el anime" no, "cincuenta mil" sí); fusionar no duplica, respeta olvidados, quita los auto más viejos al pasar el tope y nunca los de Juan; charla recorta y cuenta deJuan; costumbres con datos inventados da el día y nada si hay pocos datos.
- [ ] Ver que fallan (módulo no existe).
- [ ] Implementar `js/memoria.js` y agregarlo a `ARCHIVOS` en `sw.js`.
- [ ] Ver que pasan todas.

### Task 2: aprender y usar en la app

**Files:** Modify `js/aria.js`, `js/app.js`.

**Interfaces — Consumes:** Task 1. **Produces:** `A.aprender(): Promise<number>` (cuántas guardó), `A.olvidar(id)`.

- [ ] `aria.js`: cuando cambia el día (`vista()` y `cargar()`), guardar la charla vieja en `nexo.aria.ayer` = `{dia, vista}` si tiene algo.
- [ ] `aprender()`: si `nexo.aria.aprendido` ≠ hoy y hay sesión: trae `nexo_reloj_chat.vista` del día de ayer (Nube.cliente, RLS deja leer), arma `charla`, si `deJuan` < 2 marca y sale; llama `Nube.aria({proveedor:'gemini', system, tools:[], messages})` pidiendo un arreglo JSON de frases en tercera persona; `fusionar` y guarda/borra; marca el día solo si la llamada salió bien o no había charla.
- [ ] `olvidar(id)`: borra la memoria y agrega `normal(texto)` a `ajustes.aria.olvidados` (máx. 300). Ajustes usa `A.olvidar` (con deshacer que vuelve a guardar y saca de olvidados).
- [ ] `sistema()`: tres bloques — "Lo que te contó", "Lo que has aprendido de él (puede estar desactualizado; si choca con lo que dice, gana lo que dice)", "Costumbres que has notado" (`costumbres(D)`).
- [ ] `app.js`: llamar `A.aprender()` una vez tras entrar a la cuenta / sincronizar (donde se llama `traerCorreo`); Ajustes → memoria en dos grupos "Me lo dijiste" y "Lo aprendí".
- [ ] Probar en el navegador: `aprender` con `Nube.aria` simulado guarda, no repite el mismo día, y el system tiene los tres bloques.

### Task 3: costumbres en la nube y en el reloj

**Files:** Modify `js/nube.js`, `supabase/functions/reloj/index.ts`.

- [ ] `resumenParaFuera(D)` agrega `costumbres: costumbres(D)`.
- [ ] `reloj` `sistema(D, resumen)`: los mismos tres bloques (memoria por `origen`, costumbres de `resumen?.costumbres`); quien llama pasa `c.resumen`.
- [ ] `deno check` (solo los 3 errores viejos), armar `dist/index.js`, desplegar desde el panel y GET responde ok.

### Task 4: publicar v45
- [ ] Subir versiones (sw `nx-v45`, `?v=44`, `VERSION_APP = 45`), push, y actualizar `CLAUDE.md`.
