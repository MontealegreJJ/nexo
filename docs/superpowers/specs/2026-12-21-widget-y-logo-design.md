# Widget de Aria para el celular y logo nuevo

## Para qué
Juan quiere ver lo importante y hablarle a Aria sin abrir la app: le cuesta anotar y todo tiene que ser de un toque.
Además, la app instalada en el PC todavía dice "Nexo" y tiene el logo gris de antes.

## Qué se ve (aprobado por Juan el 21 dic)
```
┌──────────────────────────────────┐
│ ARIA                    9:40 p.m.│
│ $300.000 disponible              │
│ Efect 50k · Nequi 150k · BBVA 100k│
│ Turno hoy 6:00 p.m. – 12:00 a.m. │
│ Pagar tarjeta: $100.000 en 3 días│
│ [ 🎤 Hablar ]  [ + Anotar ]      │
└──────────────────────────────────┘
```
- Plata disponible y cada bolsillo; el próximo turno; el pago de tarjeta más cercano.
- "Hablar" abre Aria escuchando (`#aria?hablar=1`); "Anotar" abre la hoja de gasto (`#nuevo`).
- Dorado sobre negro, como la app. Se actualiza cada 30 min y al tocar la hora.
- La primera vez muestra un código de 6 números que se escribe en Ajustes → Aria en el reloj.

## Cómo se hace (decisión de Claude)
### Enfoques
1. **App nativa de Android con widget (elegido).** Android solo deja poner widgets a apps nativas; ya hay Android Studio, el SDK y el celular se conecta por ADB.
2. Widget dentro de la app de Claude: depende de otra app y no se integra con Aria.
3. Solo atajos del ícono (ya existen): no muestran datos, no es un widget.

### Partes
- **Nube:** función nueva `widget` (Verify JWT apagado), aparte de `reloj` para no arriesgar el reloj. Se autentica igual: encabezado `x-aria-reloj` con la llave del aparato y su huella en `nexo_relojes`. Acciones `pedir_codigo` y `resumen`. Devuelve lo que ya calcula la app en `nexo_avisos.resumen` (bolsillos, tarjetas) más el próximo turno sacado de `nexo_datos.turnos`. No escribe nada en los datos de Juan.
- **Android:** proyecto `celular/` (paquete `co.aria.widget`, minSdk 26), con `AppWidgetProvider` + `RemoteViews`, `WorkManager` cada 30 min y una pantalla para vincular.
- **Logo:** `icon.svg` nuevo (orbe dorado con anillo segmentado sobre negro), PNG 192/512 regenerados, `theme_color` negro. El mismo dibujo es el ícono del widget.

### No se hace
- No se cambia la URL ni el nombre interno (`nexo`).
- El widget no anota ni borra nada: solo lee y abre la app.
