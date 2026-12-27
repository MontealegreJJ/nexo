using System;
using System.Runtime.InteropServices;

// Sabe cuando Juan llega al PC por la manana: el mouse o el teclado se mueven despues de horas quietos (o de prenderlo).
public class Presencia
{
    const double QUIETO = 3 * 3600;
    static readonly TimeSpan DESDE = new TimeSpan(4, 30, 0), HASTA = new TimeSpan(12, 0, 0);
    bool vuelve = true; // recien prendido cuenta como volver
    DateTime ultimo = DateTime.MinValue;

    /// true una sola vez al dia. quieto: segundos sin tocar el mouse ni el teclado.
    public bool Llego(DateTime ahora, double quieto)
    {
        if (quieto >= QUIETO) vuelve = true;
        if (quieto > 30 || !vuelve) return false;
        vuelve = false;
        if (ahora.TimeOfDay < DESDE || ahora.TimeOfDay >= HASTA || ultimo.Date == ahora.Date) return false; // si sigue despierto de madrugada, no es "buenos dias"
        ultimo = ahora;
        return true;
    }

    [StructLayout(LayoutKind.Sequential)] struct Entrada { public uint tam, t; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref Entrada e);
    public static double Quieto()
    {
        var e = new Entrada { tam = 8 };
        return GetLastInputInfo(ref e) ? unchecked((uint)Environment.TickCount - e.t) / 1000.0 : double.MaxValue;
    }
}
