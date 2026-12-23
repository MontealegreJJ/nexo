package co.aria.widget

import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface

/** La señal que prende el PC (Wake-on-LAN): 6 bytes FF y 16 veces la dirección de su tarjeta de red. null = dirección mala. */
fun senalPrender(mac: String): ByteArray? {
    val p = mac.split(":", "-")
    if (p.size != 6 || p.any { !Regex("[0-9a-fA-F]{2}").matches(it) }) return null
    val m = ByteArray(6) { p[it].toInt(16).toByte() }
    return ByteArray(102) { if (it < 6) 0xFF.toByte() else m[it % 6] }
}

/** La dirección del PC, si Aria pidió prenderlo. */
fun leerPrender(j: JSONObject?): String? {
    val lista = j?.optJSONArray("acciones") ?: return null
    return (0 until lista.length()).mapNotNull { lista.optJSONObject(it) }.firstOrNull { it.optString("tipo") == "prender_pc" }?.optString("mac")?.takeIf { it.isNotEmpty() }
}

object Prender {
    /** Manda la señal a toda la red de la casa, varias veces por si una se pierde. Bloquea: fuera del hilo principal. */
    fun mandar(mac: String): Boolean {
        val b = senalPrender(mac) ?: return false
        val destinos = mutableSetOf<InetAddress>(InetAddress.getByName("255.255.255.255"))
        try {
            for (n in NetworkInterface.getNetworkInterfaces()) if (n.isUp && !n.isLoopback)
                n.interfaceAddresses.filter { it.address is Inet4Address }.mapNotNullTo(destinos) { it.broadcast }
        } catch (_: Exception) {}
        var salio = false
        DatagramSocket().use { s ->
            s.broadcast = true
            repeat(4) {
                for (d in destinos) try { s.send(DatagramPacket(b, b.size, d, 9)); salio = true } catch (_: Exception) {}
                Thread.sleep(150)
            }
        }
        return salio
    }
}
