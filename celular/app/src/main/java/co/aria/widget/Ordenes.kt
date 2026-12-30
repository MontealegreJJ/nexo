package co.aria.widget

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * Lo que Juan le pide a este celular desde otro aparato ("abre YouTube en el celular" dicho en el reloj o el PC).
 * Corre mientras la burbuja está puesta: Android solo deja abrir apps desde atrás si algo flota en la pantalla.
 * Pregunta solo con el celular desbloqueado, para no gastar batería; el del PhoneBox pregunta siempre.
 */
class Ordenes(private val ctx: Context, private val escuchar: () -> Unit) {
    @Volatile private var vive = true
    private val aviso = Object()
    private val casa = Api.esCasa(ctx)
    private val pantalla = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_SHUTDOWN) thread { Aparato.contar(ctx, Api.aparato(ctx), apagado = true) } // alcanza a despedirse
        else despertar()
    } }

    fun empezar() {
        ctx.registerReceiver(pantalla, IntentFilter().apply { addAction(Intent.ACTION_USER_PRESENT); addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_SHUTDOWN) })
        thread(name = "ordenes", isDaemon = true) { correr() }
    }

    fun parar() { vive = false; try { ctx.unregisterReceiver(pantalla) } catch (_: Exception) {}; despertar() }

    private fun despertar() = synchronized(aviso) { aviso.notifyAll() }
    private fun dormir(ms: Long) = synchronized(aviso) { if (vive) aviso.wait(ms) }

    private fun atento() = casa || (ctx.getSystemService(PowerManager::class.java).isInteractive && !ctx.getSystemService(KeyguardManager::class.java).isKeyguardLocked)

    private fun correr() {
        var fallas = 0
        while (vive) {
            if (!Api.vinculado(ctx) || !atento()) { dormir(60_000); continue }
            Aparato.contar(ctx, Api.aparato(ctx), if (casa) 120_000 else 300_000)
            val r = try { Api.esperarOrden(ctx) } catch (e: Exception) { null }
            if (r == null || r.codigo != 200) { dormir(pausa(++fallas)); continue }
            fallas = 0
            if (Tema.guardar(ctx, r.json.optJSONObject("tema"))) { AriaWidget.pintar(ctx); BurbujaServicio.repintar(ctx) } // cambió el color de la app
            val id = r.json.optLong("id")
            if (id == 0L) continue
            // la app quiere ver las cámaras: se contesta con la otra mitad del saludo, no con un "Listo"
            val oferta = leerOferta(r.json)
            if (oferta != null) { thread(name = "camara-saludo") { camara(id, oferta) }; continue }
            val problema = try { hacer(r.json) } catch (e: Exception) { Log.w("Aria", "orden", e); "No pude hacerlo en el celular." }
            try { Api.ordenHecha(ctx, id, problema) } catch (e: Exception) { Log.w("Aria", "orden", e) }
        }
    }

    private fun camara(id: Long, oferta: String) {
        val mia = try { if (casa) Puente.contestar(ctx, oferta) else null } catch (e: Throwable) { Log.w("Aria", "camara", e); null }
        try { Api.saludoCamara(ctx, id, mia) } catch (e: Exception) { Log.w("Aria", "camara", e) }
    }

    /** null = quedó hecho; si no, qué pasó. */
    private fun hacer(j: JSONObject): String? {
        leerPrender(j)?.let { return if (Prender.mandar(it)) null else "El celular no pudo mandar la señal: revisa que esté en el wifi de la casa." }
        if (casa && pideEscuchar(j)) { Handler(Looper.getMainLooper()).post(escuchar); return null } // tocaron el orbe del PhoneBox y está sin cable
        val p = leerPedido(j) ?: return "El celular no conoce esa orden."
        var problema: String? = null
        val listo = CountDownLatch(1)
        Handler(Looper.getMainLooper()).post { try { problema = Abrir.hacer(ctx, p) } finally { listo.countDown() } }
        return if (listo.await(8, TimeUnit.SECONDS)) problema else "El celular se demoró mucho."
    }
}

fun pideEscuchar(j: JSONObject?): Boolean {
    val lista = j?.optJSONArray("acciones") ?: return false
    return (0 until lista.length()).any { lista.optJSONObject(it)?.optString("tipo") == "escuchar" }
}

/** Cuánto esperar si no hay internet: 5 s, 10 s, 20 s… hasta 2 minutos. */
fun pausa(fallas: Int): Long = minOf(120_000L, 5_000L shl (fallas - 1).coerceIn(0, 5))
