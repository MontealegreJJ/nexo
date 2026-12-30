package co.aria.widget

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Cifra con una llave que vive en el chip de seguridad del celular y no se puede sacar. */
private object Caja {
    private const val ALIAS = "aria_camara"
    private fun llave(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }
    fun cerrar(t: String): String { val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, llave()) }; return Base64.encodeToString(c.iv + c.doFinal(t.toByteArray()), Base64.NO_WRAP) }
    fun abrir(t: String): String? = try {
        val b = Base64.decode(t, Base64.NO_WRAP)
        Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, llave(), GCMParameterSpec(128, b, 0, 12)) }.doFinal(b, 12, b.size - 12).toString(Charsets.UTF_8)
    } catch (_: Exception) { null }
}

/**
 * Las cámaras de la casa: su número, el nombre que les puso Juan y su clave cifrada.
 * La clave y el número nunca salen de este celular; la app solo recibe los nombres.
 */
object Camaras {
    data class Una(val id: Int, val nombre: String)
    private fun todas(ctx: Context) = try { JSONArray(Api.prefs(ctx).getString("camaras", "[]")) } catch (_: Exception) { JSONArray() }
    private fun filas(ctx: Context) = todas(ctx).let { a -> (0 until a.length()).map { a.getJSONObject(it) } }
    private fun guardar(ctx: Context, xs: List<JSONObject>) = Api.prefs(ctx).edit().putString("camaras", JSONArray(xs).toString()).apply()

    fun lista(ctx: Context): List<Una> = filas(ctx).map { Una(it.getInt("id"), it.getString("nombre")) }
    /** Null si no hay clave o si Android cambió la llave (toca escribirla otra vez). */
    fun clave(ctx: Context, id: Int): String? = filas(ctx).firstOrNull { it.getInt("id") == id }?.optString("clave")?.let { Caja.abrir(it) }
    fun poner(ctx: Context, id: Int, nombre: String, clave: String) = guardar(ctx, filas(ctx).filter { it.getInt("id") != id } + JSONObject().put("id", id).put("nombre", nombre).put("clave", Caja.cerrar(clave)))
    fun quitar(ctx: Context, id: Int) = guardar(ctx, filas(ctx).filter { it.getInt("id") != id })

    // ---------- hacia dónde mira cada una y sus posiciones con nombre ----------
    private val cuellos = java.util.concurrent.ConcurrentHashMap<Int, Cuello>()
    /** Uno solo por cámara: la cuenta de pasos vale para todos los que la estén viendo. */
    fun cuello(id: Int, ctx: Context) = cuellos.getOrPut(id) { Cuello.de(Api.prefs(ctx).getString("cuello_$id", null)) }
    fun recordarCuello(ctx: Context) { val e = Api.prefs(ctx).edit(); for ((id, c) in cuellos) e.putString("cuello_$id", c.texto()); e.apply() }

    private fun sitios(ctx: Context, id: Int) = try { JSONObject(Api.prefs(ctx).getString("posiciones_$id", "{}")!!) } catch (_: Exception) { JSONObject() }
    fun posiciones(ctx: Context, id: Int): Map<String, Lugarcito> = sitios(ctx, id).let { j -> j.keys().asSequence().toList().associateWith { k -> j.getJSONArray(k).let { Lugarcito(it.getInt(0), it.getInt(1)) } } }
    /** [donde] null = borrarla. */
    fun ponerPosicion(ctx: Context, id: Int, nombre: String, donde: Lugarcito?) {
        val j = sitios(ctx, id); j.keys().asSequence().toList().filter { it.equals(nombre, true) }.forEach { j.remove(it) }
        if (donde != null) j.put(nombre, JSONArray(listOf(donde.x, donde.y)))
        Api.prefs(ctx).edit().putString("posiciones_$id", j.toString()).apply()
    }

    /** La primera cámara se guardó antes de que hubiera varias, sin número ni nombre: es la del estudio. */
    fun pasarVieja(ctx: Context, id: Int) {
        val vieja = Api.prefs(ctx).getString("camara_clave", null) ?: return
        if (filas(ctx).isEmpty()) guardar(ctx, listOf(JSONObject().put("id", id).put("nombre", "Estudio").put("clave", vieja)))
        Api.prefs(ctx).edit().remove("camara_clave").apply()
    }
}
