package co.aria.widget

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.util.Log

/** Cada cuánto volver a pedir el micrófono si Android lo niega: de una, y luego a 1, 2, 4, 8 y 10 minutos. */
class Reintento {
    private var veces = 0
    private var desde = 0L

    fun toca(ahora: Long): Boolean {
        if (veces > 0 && ahora - desde < minOf(600_000L, 60_000L shl (veces - 1).coerceAtMost(4))) return false
        veces++; desde = ahora
        return true
    }

    fun bien() { veces = 0 }
}

/**
 * Android 11 o más nuevo no le da micrófono a un servicio que arrancó por detrás (al prender el celular o al actualizar la app).
 * Esta pantalla transparente se abre un instante, arranca el servicio desde adelante y se cierra: así sí se lo da.
 */
class MicrofonoActivity : Activity() {
    override fun onCreate(b: Bundle?) { super.onCreate(b); overridePendingTransition(0, 0) }

    override fun onResume() {
        super.onResume()
        BurbujaServicio.arrancar(this, desdePantalla = true)
        window.decorView.postDelayed({ finish(); overridePendingTransition(0, 0) }, 300)
    }

    companion object {
        fun pedir(ctx: Context) {
            if (!Settings.canDrawOverlays(ctx)) return // sin ese permiso Android no deja abrir pantallas desde atrás
            Log.i("Aria", "pido el micrófono desde adelante")
            try { ctx.startActivity(Intent(ctx, MicrofonoActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)) }
            catch (e: Exception) { Log.w("Aria", "micrófono", e) }
        }
    }
}
