package co.aria.widget

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.graphics.drawable.Icon
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.WindowManager
import android.widget.ImageView
import android.widget.TextView
import kotlin.math.abs

/**
 * El orbe flotante: queda encima de cualquier app. Tocarlo abre [BurbujaActivity] ya escuchando, se arrastra a donde
 * no estorbe (se pega al borde) y se quita soltándolo abajo, en "Quitar". Es una imagen quieta, para no gastar batería.
 * En el celular del PhoneBox no se pone el orbe (ya está en su pantalla): el servicio solo espera los aplausos y las órdenes.
 */
class BurbujaServicio : Service() {
    private var orbe: ImageView? = null
    private var quitar: TextView? = null
    private var ordenes: Ordenes? = null
    private var oido: Oido? = null
    private var conMicrofono = false
    private lateinit var ventanas: WindowManager
    private lateinit var lugar: WindowManager.LayoutParams

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
        try {
            val oye = Oido.puesto(this) && Oido.permiso(this)
            if (Build.VERSION.SDK_INT >= 34) {
                val basico = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                try { startForeground(1, aviso(), if (oye) basico or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else basico) }
                catch (e: SecurityException) { startForeground(1, aviso(), basico) } // desde atrás Android no deja prender el micrófono
            } else startForeground(1, aviso())
        } catch (e: Exception) { Log.w("Aria", "burbuja", e); stopSelf(); return START_NOT_STICKY }
        if (!puesta(this) || !Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY }
        if (!Api.esCasa(this)) { if (orbe == null) poner() else orbe?.setImageBitmap(imagen()) }
        if (ordenes == null) ordenes = Ordenes(this) { hablar(true) }.also { it.empezar() }
        if (Oido.puesto(this)) { if (oido == null) oido = Oido(this, { MicrofonoActivity.pedir(this) }) { hablar(true) }.also { it.empezar() } }
        else { oido?.parar(); oido = null }
        if (intent?.getBooleanExtra(DESDE_PANTALLA, false) == true) conMicrofono = true
        else if (!conMicrofono && Oido.puesto(this) && Oido.permiso(this)) MicrofonoActivity.pedir(this)
        return START_STICKY
    }

    override fun onDestroy() {
        orbe?.let { try { ventanas.removeView(it) } catch (_: Exception) {} }
        ocultarQuitar()
        ordenes?.parar(); ordenes = null
        oido?.parar(); oido = null
        orbe = null
        super.onDestroy()
    }

    override fun onConfigurationChanged(c: android.content.res.Configuration) {
        super.onConfigurationChanged(c)
        val v = orbe ?: return // giró la pantalla: que no quede por fuera
        lugar.x = alBorde(lugar.x, lado(), ancho())
        lugar.y = lugar.y.coerceIn(0, maxOf(0, alto() - lado()))
        ventanas.updateViewLayout(v, lugar)
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun lado() = dp(68)
    private fun ancho() = resources.displayMetrics.widthPixels
    private fun alto() = resources.displayMetrics.heightPixels
    private fun imagen() = OrbePintor(Tema.p1(this), Tema.p2(this), 120).imagen(dp(68))

    private fun capa(w: Int, h: Int, tocable: Boolean) = WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or (if (tocable) 0 else WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE), PixelFormat.TRANSLUCENT)

    private fun poner() {
        ventanas = getSystemService(WINDOW_SERVICE) as WindowManager
        val p = Api.prefs(this)
        lugar = capa(lado(), lado(), true).apply {
            gravity = Gravity.TOP or Gravity.START
            x = alBorde(p.getInt("burbuja_x", ancho()), lado(), ancho())
            y = p.getInt("burbuja_y", alto() / 3).coerceIn(0, maxOf(0, alto() - lado()))
        }
        val v = ImageView(this).apply { setImageBitmap(imagen()); alpha = 0.85f; contentDescription = "Hablarle a Aria"; setOnClickListener { hablar() } }
        var x0 = 0f; var y0 = 0f; var lx = 0; var ly = 0; var mueve = false
        v.setOnTouchListener { _, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> { x0 = e.rawX; y0 = e.rawY; lx = lugar.x; ly = lugar.y; mueve = false; v.alpha = 1f; v.animate().scaleX(0.88f).scaleY(0.88f).setDuration(90) }
                MotionEvent.ACTION_MOVE -> {
                    if (!mueve && abs(e.rawX - x0) + abs(e.rawY - y0) > dp(10)) { mueve = true; mostrarQuitar() }
                    if (mueve) {
                        lugar.x = lx + (e.rawX - x0).toInt(); lugar.y = ly + (e.rawY - y0).toInt()
                        ventanas.updateViewLayout(v, lugar)
                        quitar?.alpha = if (enQuitar(e.rawY, alto(), dp(110))) 1f else 0.6f
                    }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    v.alpha = 0.85f; v.animate().scaleX(1f).scaleY(1f).setDuration(120)
                    ocultarQuitar()
                    if (!mueve) { if (e.actionMasked == MotionEvent.ACTION_UP) v.performClick() }
                    else if (e.actionMasked == MotionEvent.ACTION_UP && enQuitar(e.rawY, alto(), dp(110))) apagar(this)
                    else {
                        lugar.x = alBorde(lugar.x, lado(), ancho()); lugar.y = lugar.y.coerceIn(0, maxOf(0, alto() - lado()))
                        ventanas.updateViewLayout(v, lugar)
                        p.edit().putInt("burbuja_x", lugar.x).putInt("burbuja_y", lugar.y).apply()
                    }
                }
            }
            true
        }
        try { ventanas.addView(v, lugar); orbe = v } catch (e: Exception) { Log.w("Aria", "burbuja", e); stopSelf() }
    }

    private fun hablar(aplauso: Boolean = false) {
        if (!aplauso) orbe?.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        val cual = if (Api.vinculado(this)) BurbujaActivity::class.java else MainActivity::class.java
        startActivity(Intent(this, cual).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(BurbujaActivity.APLAUSO, aplauso))
    }

    private fun mostrarQuitar() {
        if (quitar != null) return
        val t = TextView(this).apply { text = "✕  Quitar"; textSize = 16f; gravity = Gravity.CENTER; setTextColor(0xFFFFFFFF.toInt()); setBackgroundColor(0xB0000000.toInt()); alpha = 0.6f }
        try { ventanas.addView(t, capa(WindowManager.LayoutParams.MATCH_PARENT, dp(84), false).apply { gravity = Gravity.BOTTOM }); quitar = t } catch (_: Exception) {}
    }
    private fun ocultarQuitar() { quitar?.let { try { ventanas.removeView(it) } catch (_: Exception) {} }; quitar = null }

    /** Android pide un aviso fijo mientras algo flota sobre las demás apps. */
    private fun aviso(): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel("burbuja", "Burbuja de Aria", NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
        val abrir = PendingIntent.getActivity(this, 20, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val fuera = PendingIntent.getBroadcast(this, 21, Intent(this, BurbujaArranque::class.java).setAction(QUITAR), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, "burbuja").setSmallIcon(R.drawable.ic_burbuja).setContentTitle(if (Api.esCasa(this)) "Aria espera dos aplausos o que le digas “Hola Aria”" else "La burbuja de Aria está puesta")
            .setContentText(if (Api.esCasa(this)) "El audio no se guarda ni sale del celular." else null)
            .setContentIntent(abrir).setOngoing(true)
            .addAction(Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_burbuja), "Quitar", fuera).build()).build()
    }

    companion object {
        const val QUITAR = "co.aria.widget.QUITAR_BURBUJA"
        private const val DESDE_PANTALLA = "desde_pantalla"
        private fun cual(ctx: Context) = if (Api.esCasa(ctx)) "aplausos" else "burbuja"
        fun puesta(ctx: Context) = Api.prefs(ctx).getBoolean(cual(ctx), false)

        fun prender(ctx: Context) { Api.prefs(ctx).edit().putBoolean(cual(ctx), true).apply(); arrancar(ctx) }
        fun apagar(ctx: Context) { Api.prefs(ctx).edit().putBoolean(cual(ctx), false).apply(); ctx.stopService(Intent(ctx, BurbujaServicio::class.java)) }

        /** La vuelve a poner si estaba puesta (al prender el celular, al actualizar la app o al cambiar el color). */
        fun arrancar(ctx: Context, desdePantalla: Boolean = false) {
            if (!puesta(ctx) || !Settings.canDrawOverlays(ctx)) return
            try { ctx.startForegroundService(Intent(ctx, BurbujaServicio::class.java).putExtra(DESDE_PANTALLA, desdePantalla)) } catch (e: Exception) { Log.w("Aria", "burbuja", e) }
        }
        fun repintar(ctx: Context) = arrancar(ctx)
    }
}

/** Al prender el celular o actualizar la app, la burbuja vuelve sola; y el botón "Quitar" del aviso. */
class BurbujaArranque : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action == BurbujaServicio.QUITAR) BurbujaServicio.apagar(ctx)
        else if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) { BurbujaServicio.arrancar(ctx); AriaWidget.segunCelular(ctx); AriaWidget.pintar(ctx) }
    }
}
