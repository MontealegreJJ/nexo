package co.aria.widget

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom

/**
 * Habla con la función "widget" de Supabase (solo lectura) y, para hablarle a Aria, con la función "reloj".
 * Igual que el reloj: el celular crea su propia llave la primera vez y la guarda solo aquí; el servidor
 * guarda su huella. Queda ligada a la cuenta cuando Juan escribe en la app el código de 6 números.
 */
object Api {
    private const val URL_WIDGET = "https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/widget"
    private const val URL_RELOJ = "https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/reloj"
    const val URL_APP = "https://montealegrejj.github.io/nexo/"

    /** Lo que este aparato sabe hacer además de hablar (el reloj no lo manda). */
    private const val PUEDE = "abrir_app"

    /** El celular del PhoneBox está fijo en el escritorio: desde ahí, "abre YouTube" es en el PC. */
    fun esCasa(ctx: Context) = ctx.packageManager.getLaunchIntentForPackage("net.oxog.phonebox.deskpanel") != null
    private fun soy(ctx: Context) = if (esCasa(ctx)) "casa" else "celular"
    fun nombre(ctx: Context) = if (esCasa(ctx)) "PhoneBox" else "Widget del celular"

    /** Espera (hasta 25 s) a que otro aparato le mande algo a este. Bloquea. */
    fun esperarOrden(ctx: Context): Respuesta = post(ctx, URL_RELOJ, JSONObject().put("accion", "esperar").put("tema", Tema.tiene(ctx)).put("soy", soy(ctx)), 45_000)

    fun ordenHecha(ctx: Context, id: Long, problema: String?): Respuesta =
        post(ctx, URL_RELOJ, JSONObject().put("accion", "hecho").put("id", id).apply { if (problema != null) put("error", problema) }, 15_000)

    /** La mitad del saludo para que la app vea las cámaras (Puente.kt). Null = no se pudo. */
    fun saludoCamara(ctx: Context, id: Long, respuesta: String?): Respuesta =
        post(ctx, URL_WIDGET, JSONObject().put("accion", "camara").put("id", id).apply { if (respuesta != null) put("respuesta", respuesta) }, 15_000)

    class Respuesta(val codigo: Int, val json: JSONObject)

    fun prefs(ctx: Context) = ctx.getSharedPreferences("aria", Context.MODE_PRIVATE)

    /** La llave de este celular (64 letras hexadecimales al azar). */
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

    /** POST a la función. Bloquea: llamarla fuera del hilo principal. */
    fun pedir(ctx: Context, cuerpo: JSONObject): Respuesta = post(ctx, URL_WIDGET, cuerpo, 30_000)

    /** Cómo está este aparato (Aparato.kt). Bloquea. */
    fun contarEstado(ctx: Context, j: JSONObject): Respuesta = post(ctx, URL_WIDGET, j, 15_000)
    fun aparato(ctx: Context) = soy(ctx)

    /** Le habla a Aria (la misma de la función del reloj, con la llave de este celular). Bloquea. */
    fun hablar(ctx: Context, texto: String): Respuesta =
        post(ctx, URL_RELOJ, JSONObject().put("accion", "hablar").put("texto", texto).put("puede", PUEDE).put("soy", soy(ctx)), 90_000)

    /** Lo mismo pero con la voz grabada (WAV en base64): la función se la pasa a Gemini para entenderla. */
    fun hablarAudio(ctx: Context, wavBase64: String): Respuesta =
        post(ctx, URL_RELOJ, JSONObject().put("accion", "hablar").put("audio", wavBase64).put("puede", PUEDE).put("soy", soy(ctx)), 90_000)

    /** La última respuesta de Aria, para mostrarla en el widget. */
    fun guardarUltima(ctx: Context, texto: String) =
        prefs(ctx).edit().putString("ultima_texto", texto).putLong("ultima_t", System.currentTimeMillis()).apply()

    fun ultima(ctx: Context): Pair<String, Long>? {
        val p = prefs(ctx)
        val t = p.getString("ultima_texto", null) ?: return null
        return t to p.getLong("ultima_t", 0)
    }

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

    private fun post(ctx: Context, url: String, cuerpo: JSONObject, leer: Int): Respuesta {
        val con = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = leer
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
