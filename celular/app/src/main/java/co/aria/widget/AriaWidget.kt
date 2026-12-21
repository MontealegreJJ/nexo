package co.aria.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

/** El widget de la pantalla de inicio. Pinta lo último guardado y pide datos nuevos con [Actualizar]. */
class AriaWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) {
        pintar(ctx)
        Actualizar.programar(ctx)
        // WorkManager prende y apaga receptores y eso puede volver a disparar onUpdate: solo se piden datos cada 5 min
        if (debeTraer(Api.prefs(ctx).getLong("traido", 0), System.currentTimeMillis())) Actualizar.ahora(ctx)
    }

    override fun onEnabled(ctx: Context) = Actualizar.programar(ctx)
    override fun onDisabled(ctx: Context) { Actualizar.cancelar(ctx) }

    override fun onReceive(ctx: Context, intent: Intent) {
        super.onReceive(ctx, intent)
        if (intent.action == REFRESCAR) Actualizar.ahora(ctx)
    }

    companion object {
        const val REFRESCAR = "co.aria.widget.REFRESCAR"
        private val BOGOTA: ZoneId = ZoneId.of("America/Bogota")

        /** Repinta todos los widgets con lo guardado en el celular. */
        fun pintar(ctx: Context) {
            val manager = AppWidgetManager.getInstance(ctx)
            val ids = manager.getAppWidgetIds(ComponentName(ctx, AriaWidget::class.java))
            if (ids.isEmpty()) return
            val v = RemoteViews(ctx.packageName, R.layout.widget)
            val p = Api.prefs(ctx)

            if (!Api.vinculado(ctx)) {
                v.setTextViewText(R.id.disponible, "Vincular")
                v.setTextViewText(R.id.disponible_etiqueta, "")
                v.setTextViewText(R.id.bolsillos, "Toca aquí para vincular el widget con tu cuenta")
                v.setTextViewText(R.id.turno, "")
                v.setTextViewText(R.id.pago, "")
                v.setViewVisibility(R.id.aviso, View.GONE)
                v.setOnClickPendingIntent(R.id.raiz, abrirVincular(ctx))
                v.setOnClickPendingIntent(R.id.orbe, abrirVincular(ctx))
                v.setViewVisibility(R.id.ultima, View.GONE)
            } else {
                val ahora = ZonedDateTime.now(BOGOTA)
                val guardado = p.getString("ultimo", null)?.let { try { JSONObject(it) } catch (e: Exception) { null } }
                val vista = guardado?.let { vistaDe(it, ahora) }
                v.setTextViewText(R.id.disponible, vista?.disponible ?: "—")
                v.setTextViewText(R.id.disponible_etiqueta, "disponible")
                v.setTextViewText(R.id.bolsillos, vista?.bolsillos ?: "Cargando…")
                v.setTextViewText(R.id.turno, vista?.turno ?: "")
                v.setTextViewText(R.id.pago, vista?.pago ?: "")
                val vencido = vista?.pago?.startsWith("Vencido") == true
                v.setTextColor(R.id.pago, ctx.getColor(if (vencido) R.color.rojo else R.color.texto))
                val aviso = listOfNotNull(if (p.getBoolean("sin_conexion", false)) "Sin conexión" else null, vista?.aviso).joinToString(" · ")
                v.setTextViewText(R.id.aviso, aviso)
                v.setViewVisibility(R.id.aviso, if (aviso.isEmpty()) View.GONE else View.VISIBLE)
                v.setOnClickPendingIntent(R.id.raiz, abrirUrl(ctx, "#inicio", 1))
                v.setOnClickPendingIntent(R.id.orbe, PendingIntent.getActivity(ctx, 4,
                    Intent(ctx, BurbujaActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                val ultima = Api.ultima(ctx)?.let { (t, cuando) -> textoUltima(t, cuando, System.currentTimeMillis()) }
                v.setTextViewText(R.id.ultima, ultima ?: "")
                v.setViewVisibility(R.id.ultima, if (ultima == null) View.GONE else View.VISIBLE)
            }

            val traido = p.getLong("traido", 0)
            v.setTextViewText(R.id.hora, if (traido > 0) "↻ " + hora12(Instant.ofEpochMilli(traido).atZone(BOGOTA).toLocalTime()) else "↻")
            v.setOnClickPendingIntent(R.id.hora, PendingIntent.getBroadcast(ctx, 0,
                Intent(ctx, AriaWidget::class.java).setAction(REFRESCAR), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            v.setOnClickPendingIntent(R.id.anotar, abrirUrl(ctx, "#nuevo", 3))
            manager.updateAppWidget(ids, v)
        }

        /** Abre una sección de Aria: la app instalada (WebAPK de Chrome) recibe los enlaces de su dirección. */
        private fun abrirUrl(ctx: Context, hash: String, codigo: Int): PendingIntent {
            val i = Intent(Intent.ACTION_VIEW, Uri.parse(Api.URL_APP + hash)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return PendingIntent.getActivity(ctx, codigo, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }

        private fun abrirVincular(ctx: Context): PendingIntent =
            PendingIntent.getActivity(ctx, 9, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
}
