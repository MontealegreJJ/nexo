package co.aria.widget

import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONObject
import java.net.URLEncoder
import java.text.Normalizer

/** Lo que Aria pidió abrir en el celular: una app, o buscar algo dentro de ella. */
data class Pedido(val app: String, val buscar: String?)

fun leerPedido(j: JSONObject?): Pedido? {
    val lista = j?.optJSONArray("acciones") ?: return null
    for (i in 0 until lista.length()) {
        val a = lista.optJSONObject(i) ?: continue
        if (a.optString("tipo") != "abrir_app") continue
        val app = a.optString("app").trim()
        if (app.isNotEmpty()) return Pedido(app, a.optString("buscar").trim().ifEmpty { null })
    }
    return null
}

private fun norma(s: String) = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace(Regex("[^a-z0-9]+"), " ").trim()

/** Como les dice Juan → como pueden llamarse en el celular. */
private val OTROS = mapOf(
    "camara" to listOf("camera"), "galeria" to listOf("gallery", "fotos", "google fotos"), "calculadora" to listOf("calculator"), "reloj" to listOf("clock"),
    "ajustes" to listOf("settings", "configuracion"), "configuracion" to listOf("ajustes", "settings"), "correo" to listOf("gmail"), "mapas" to listOf("maps", "google maps"),
    "maps" to listOf("google maps"), "navegador" to listOf("chrome"), "mensajes" to listOf("messages"), "telefono" to listOf("phone"), "play store" to listOf("google play store"),
    "wasap" to listOf("whatsapp"), "insta" to listOf("instagram"), "face" to listOf("facebook"), "x" to listOf("twitter"), "calendario" to listOf("calendar"),
)

/** De los nombres instalados, el que pidió: igual, o el más corto que empiece así o tenga esas palabras. */
fun elegirApp(pedida: String, nombres: List<String>): String? {
    val q = norma(pedida)
    if (q.isEmpty()) return null
    val quiere = listOf(q) + OTROS[q].orEmpty()
    for (x in quiere) nombres.firstOrNull { norma(it) == x }?.let { return it }
    for (x in quiere) nombres.filter { (" " + norma(it) + " ").contains(" $x ") }.minByOrNull { it.length }?.let { return it }
    val junta = q.replace(" ", "") // "you tube", "tik tok"
    return nombres.firstOrNull { norma(it).replace(" ", "") == junta }
}

/** Dirección para buscar dentro de una app (Android la abre en la app si está instalada). */
fun direccionBuscar(app: String, buscar: String): String {
    val b = URLEncoder.encode(buscar, "UTF-8").replace("+", "%20")
    return when (norma(app).replace(" ", "")) {
        "youtube" -> "https://www.youtube.com/results?search_query=$b"
        "spotify" -> "https://open.spotify.com/search/$b"
        "maps", "googlemaps", "mapas" -> "https://www.google.com/maps/search/?api=1&query=$b"
        "tiktok" -> "https://www.tiktok.com/search?q=$b"
        "playstore", "googleplaystore" -> "https://play.google.com/store/search?q=$b"
        else -> "https://www.google.com/search?q=$b"
    }
}

object Abrir {
    /** Abre lo pedido. null = listo; si no, qué decirle a Juan. */
    fun hacer(ctx: Context, p: Pedido): String? {
        val i = if (p.buscar != null) Intent(Intent.ACTION_VIEW, Uri.parse(direccionBuscar(p.app, p.buscar))) else {
            val pm = ctx.packageManager
            val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
                .map { it.loadLabel(pm).toString() to it.activityInfo }
            val cual = elegirApp(p.app, apps.map { it.first }) ?: return "No encontré ${p.app} en el celular."
            val a = apps.first { it.first == cual }.second
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(a.packageName, a.name)
        }
        return try { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); null } catch (e: Exception) { "No pude abrir ${p.app}." }
    }
}
