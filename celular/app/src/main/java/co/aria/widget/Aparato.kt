package co.aria.widget

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.BatteryManager
import android.os.Build
import android.os.CancellationSignal
import android.os.SystemClock
import android.util.Log
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Le cuenta a Aria cómo está este aparato: carga, si está cargando y, con el permiso de Juan, dónde.
 * En la nube solo queda lo último (supabase/aparatos.sql). Es el mismo archivo en el celular y el reloj.
 */
object Aparato {
    private var ultima = 0L

    fun puedeUbicar(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    /** También con la app cerrada ("Permitir siempre"). */
    fun siempre(ctx: Context) = puedeUbicar(ctx) && (Build.VERSION.SDK_INT < 29 || ctx.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED)

    /** Bloquea. No hace nada si ya contó hace menos de [cada] milisegundos. */
    fun contar(ctx: Context, cual: String, cada: Long = 0, apagado: Boolean = false) {
        val t = SystemClock.elapsedRealtime()
        synchronized(this) { if (cada > 0 && ultima > 0 && t - ultima < cada) return; ultima = t }
        try { Api.contarEstado(ctx, estado(ctx, cual, apagado)) } catch (e: Exception) { Log.w("Aria", "estado: ${e.message}") }
    }

    private fun estado(ctx: Context, cual: String, apagado: Boolean): JSONObject {
        val j = JSONObject().put("accion", "estado").put("aparato", cual)
        if (apagado) j.put("apagado", true)
        ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.let { b ->
            val n = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1); val de = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
            if (n >= 0 && de > 0) j.put("bateria", n * 100 / de).put("cargando", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0)
        }
        if (!apagado || puedeUbicar(ctx)) lugar(ctx, !apagado)?.let { j.put("lat", it.latitude).put("lon", it.longitude).put("hace", segundos(it)) }
        return j
    }

    private fun segundos(l: Location) = (SystemClock.elapsedRealtimeNanos() - l.elapsedRealtimeNanos) / 1_000_000_000

    /** La última posición que ya sabía el aparato; si es de hace más de 10 minutos, pide una nueva (sin prender el GPS). */
    @SuppressLint("MissingPermission") // lo revisa puedeUbicar()
    private fun lugar(ctx: Context, pedir: Boolean): Location? {
        if (!puedeUbicar(ctx)) return null
        return try {
            val lm = ctx.getSystemService(LocationManager::class.java) ?: return null
            val sabida = lm.getProviders(true).mapNotNull { lm.getLastKnownLocation(it) }.maxByOrNull { it.elapsedRealtimeNanos }
            if (!pedir || Build.VERSION.SDK_INT < 30 || (sabida != null && segundos(sabida) < 600) || !lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) return sabida
            var nueva: Location? = null; val listo = CountDownLatch(1); val fin = CancellationSignal()
            lm.getCurrentLocation(LocationManager.NETWORK_PROVIDER, fin, { it.run() }) { nueva = it; listo.countDown() }
            if (!listo.await(8, TimeUnit.SECONDS)) fin.cancel()
            nueva ?: sabida
        } catch (e: Exception) { Log.w("Aria", "lugar: ${e.message}"); null }
    }
}
