package co.aria.widget

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom

/**
 * Habla con la función "widget" de Supabase (solo lectura).
 * Igual que el reloj: el celular crea su propia llave la primera vez y la guarda solo aquí; el servidor
 * guarda su huella. Queda ligada a la cuenta cuando Juan escribe en la app el código de 6 números.
 */
object Api {
    private const val URL_WIDGET = "https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/widget"
    const val URL_APP = "https://montealegrejj.github.io/nexo/"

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
    fun pedir(ctx: Context, cuerpo: JSONObject): Respuesta {
        val con = (URL(URL_WIDGET).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 30_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("x-aria-reloj", llave(ctx))
        }
        try {
            con.outputStream.use { it.write(cuerpo.toString().toByteArray(Charsets.UTF_8)) }
            val codigo = con.responseCode
            val texto = (if (codigo < 400) con.inputStream else con.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
            val json = try { JSONObject(texto) } catch (e: Exception) { JSONObject().put("error", "Respuesta rara del servidor ($codigo)") }
            return Respuesta(codigo, json)
        } finally {
            con.disconnect()
        }
    }
}
