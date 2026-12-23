package co.aria.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.view.View
import android.widget.RemoteViews

/** El widget de la pantalla de inicio. Es solo el orbe, en el color de la app: tocarlo abre [BurbujaActivity]. */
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
        /** En el celular del PhoneBox el widget sobra: se quita de la lista (y de la pantalla, si estaba puesto). */
        fun segunCelular(ctx: Context) {
            val quiero = if (Api.esCasa(ctx)) PackageManager.COMPONENT_ENABLED_STATE_DISABLED else PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
            val yo = ComponentName(ctx, AriaWidget::class.java)
            if (ctx.packageManager.getComponentEnabledSetting(yo) != quiero) ctx.packageManager.setComponentEnabledSetting(yo, quiero, PackageManager.DONT_KILL_APP)
        }

        const val REFRESCAR = "co.aria.widget.REFRESCAR"
        private const val LADO = 420 // píxeles de cada imagen del orbe
        private val CUADROS = intArrayOf(R.id.o1, R.id.o2, R.id.o3, R.id.o4)

        /** Repinta todos los widgets con el color guardado. */
        fun pintar(ctx: Context) {
            val manager = AppWidgetManager.getInstance(ctx)
            val ids = manager.getAppWidgetIds(ComponentName(ctx, AriaWidget::class.java))
            if (ids.isEmpty()) return
            val v = RemoteViews(ctx.packageName, R.layout.widget)
            val pintor = OrbePintor(Tema.p1(ctx), Tema.p2(ctx))
            v.setViewVisibility(R.id.base, View.GONE)
            CUADROS.forEachIndexed { i, id -> v.setImageViewBitmap(id, pintor.imagen(LADO, 0.6f + i * 0.22f, if (i % 2 == 0) -0.02f else 0.04f)) }
            val listo = Api.vinculado(ctx)
            v.setViewVisibility(R.id.aviso, if (listo) View.GONE else View.VISIBLE)
            v.setOnClickPendingIntent(R.id.raiz, if (listo) abrir(ctx, BurbujaActivity::class.java, 4) else abrir(ctx, MainActivity::class.java, 9))
            manager.updateAppWidget(ids, v)
        }

        private fun abrir(ctx: Context, cual: Class<*>, codigo: Int): PendingIntent =
            PendingIntent.getActivity(ctx, codigo, Intent(ctx, cual).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
}
