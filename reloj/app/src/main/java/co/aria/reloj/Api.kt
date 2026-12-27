package co.aria.reloj

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom

/**
 * Habla con la función "reloj" de Supabase (Aria en la nube).
 * El reloj se identifica con su propia llave, creada aquí la primera vez y guardada solo en el reloj;
 * el servidor guarda únicamente su huella. La llave queda ligada a la cuenta cuando Juan escribe en la
 * app del celular el código de 6 números que muestra el reloj.
 */
object Api {
    private const val URL_RELOJ = "https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/reloj"
    private const val URL_WIDGET = "https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/widget"
    private const val PREFS = "aria"

    class Respuesta(val codigo: Int, val json: JSONObject)

    fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** La llave de este reloj (64 letras hexadecimales al azar). */
    fun llave(ctx: Context): String {
        val p = prefs(ctx)
        p.getString("llave", null)?.let { return it }
        val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val nueva = bytes.joinToString("") { "%02x".format(it) }
        p.edit().putString("llave", nueva).apply()
        return nueva
    }

    fun vinculado(ctx: Context) = prefs(ctx).getBoolean("vinculado", false)
    fun ponerVinculado(ctx: Context, si: Boolean) = prefs(ctx).edit().putBoolean("vinculado", si).apply()

    /** La voz natural de Aria: el mp3 de la parte [parte] del texto. Null si la nube no la pudo hacer. Bloquea. */
    fun voz(ctx: Context, texto: String, parte: Int): Trozo? {
        val con = (URL(URL_RELOJ).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"; connectTimeout = 5_000; readTimeout = 9_000; doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("x-aria-reloj", llave(ctx))
        }
        try {
            con.outputStream.use { it.write(JSONObject().put("accion", "voz").put("texto", texto).put("parte", parte).toString().toByteArray(Charsets.UTF_8)) }
            if (con.responseCode != 200) return null
            val mp3 = con.inputStream.use { it.readBytes() }
            return if (mp3.isEmpty()) null else Trozo(mp3, java.net.URLDecoder.decode(con.getHeaderField("x-resto").orEmpty().replace("+", "%2B"), "UTF-8"))
        } finally { con.disconnect() }
    }

    /** La voz que Juan escogió en la app: llega con cada respuesta. Null = todavía no se sabe, "" = la de Android. */
    fun vozEscogida(ctx: Context): String? = prefs(ctx).getString("voz", null)
    private fun anotarVoz(ctx: Context, j: JSONObject) { if (j.has("voz")) prefs(ctx).edit().putString("voz", if (j.isNull("voz")) "" else j.getString("voz")).apply() }

    /** POST a la función. Bloquea: llamarla fuera del hilo principal. */
    fun pedir(ctx: Context, cuerpo: JSONObject, segundos: Int = 100): Respuesta = post(ctx, URL_RELOJ, cuerpo, segundos)

    /** Cómo está este reloj (Aparato.kt). Bloquea. */
    fun contarEstado(ctx: Context, j: JSONObject): Respuesta = post(ctx, URL_WIDGET, j, 15)

    private fun post(ctx: Context, url: String, cuerpo: JSONObject, segundos: Int): Respuesta {
        val con = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = segundos * 1000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("x-aria-reloj", llave(ctx))
        }
        try {
            con.outputStream.use { it.write(cuerpo.toString().toByteArray(Charsets.UTF_8)) }
            val codigo = con.responseCode
            val texto = (if (codigo < 400) con.inputStream else con.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
            val json = try { JSONObject(texto) } catch (e: Exception) { JSONObject().put("error", "Respuesta rara del servidor ($codigo)") }
            anotarVoz(ctx, json)
            return Respuesta(codigo, json)
        } finally {
            con.disconnect()
        }
    }
}

/** Quién contestó, para mostrarlo pequeño: "Claude", "Gemini" o null si no hizo falta la IA. */
fun quienContesto(j: JSONObject?): String? = when (j?.optString("proveedor")) { "claude" -> "Claude"; "gemini" -> "Gemini"; else -> null }
