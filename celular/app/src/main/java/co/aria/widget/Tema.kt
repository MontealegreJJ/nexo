package co.aria.widget

import android.content.Context
import org.json.JSONObject

/** "#rrggbb" → color opaco; cualquier otra cosa → [siNo]. */
fun leerColor(hex: String?, siNo: Int): Int =
    if (hex != null && Regex("#[0-9a-fA-F]{6}").matches(hex)) (0xFF000000L or hex.substring(1).toLong(16)).toInt() else siNo

/** El color que Juan escogió en la app. Llega en las respuestas del servidor ("tema") y queda guardado aquí. */
object Tema {
    private const val DORADO = 0xFFFFB547.toInt()
    private const val NARANJA = 0xFFFF6A00.toInt()

    /** Guarda los colores que llegaron. true si cambiaron (toca repintar). */
    fun guardar(ctx: Context, tema: JSONObject?): Boolean {
        if (tema == null || !tema.has("p1")) return false
        val p = Api.prefs(ctx)
        val nuevo = tema.toString()
        if (p.getString("tema", null) == nuevo) return false
        p.edit().putString("tema", nuevo).apply()
        return true
    }

    private fun color(ctx: Context, clave: String, siNo: Int): Int {
        val j = Api.prefs(ctx).getString("tema", null)?.let { try { JSONObject(it) } catch (e: Exception) { null } }
        return leerColor(j?.optString(clave), siNo)
    }

    /** El color que tiene puesto, para que el servidor avise apenas cambie. */
    fun tiene(ctx: Context): String = Api.prefs(ctx).getString("tema", null)?.let { try { JSONObject(it).optString("p1") } catch (e: Exception) { null } } ?: ""

    fun p1(ctx: Context) = color(ctx, "p1", DORADO)
    fun p2(ctx: Context) = color(ctx, "p2", NARANJA)
    fun claro(ctx: Context) = color(ctx, "claro", 0xFFFFF3C4.toInt())
    fun texto(ctx: Context) = color(ctx, "texto", 0xFFE8D5B0.toInt())
    fun tenue(ctx: Context) = color(ctx, "muted", 0xFF9C8566.toInt())
    fun fondo(ctx: Context) = color(ctx, "fondo", 0xFF050302.toInt())
}
