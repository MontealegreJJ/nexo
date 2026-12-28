// "Hola Aria" en el PC, sin internet y sin gastar: lo reconoce Vosk (alphacephei.com, Apache 2.0) con el modelo pequeno de espanol.
// Recibe el mismo audio de los aplausos (Aplausos.cs), lo mira y lo bota. La regla es la misma de celular/.../Palabra.kt: si cambia una, cambia la otra.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;

public class Palabra : IDisposable
{
    // Las demas palabras son rivales: sin ellas, "hola Maria" o "la historia" terminan pareciendose a "hola aria".
    public const string GRAMATICA = "[\"hola aria\",\"hola\",\"maría\",\"hola maría\",\"área\",\"historia\",\"la historia\",\"arriba\",\"haría\",\"habría\",\"ahora\",\"diaria\",\"mariana\",\"adriana\",\"aire\",\"una\",\"sola\",\"señora\",\"[unk]\"]";
    // Dicho rapido, "Aria" suena "área": tambien vale si va pegado a "hola".
    static readonly string[] COMO = { "aria", "área", "haría" };
    public const double SEGURA = 0.6; // de 0 a 1, la menos segura de las dos palabras
    const int ESPERA = 4;             // pedazos de 50 ms seguidos con la frase antes de confirmar (por si iba a decir otra cosa)

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibraryExW(string ruta, IntPtr cero, uint modo);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern void vosk_set_log_level(int n);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern IntPtr vosk_model_new(byte[] ruta);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern void vosk_model_free(IntPtr m);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_new_grm(IntPtr m, float hz, byte[] gramatica);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern void vosk_recognizer_set_words(IntPtr r, int si);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern int vosk_recognizer_accept_waveform_s(IntPtr r, short[] x, int n);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_result(IntPtr r);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_partial_result(IntPtr r);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_final_result(IntPtr r);
    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern void vosk_recognizer_free(IntPtr r);

    [DllImport("libvosk.dll", CallingConvention = CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_new(IntPtr m, float hz);

    IntPtr modelo, rec; int seguidos;
    readonly short[] cola = new short[25600]; // los ultimos 1,6 segundos, para la segunda opinion
    double pico = 250;
    public string Nota = ""; // que tan segura estuvo (nunca lo que se dijo)

    public static bool Hay(string carpeta) { return File.Exists(Path.Combine(carpeta, "libvosk.dll")) && Directory.Exists(Path.Combine(carpeta, "modelo", "am")); }

    public Palabra(string carpeta)
    {
        if (LoadLibraryExW(Path.Combine(carpeta, "libvosk.dll"), IntPtr.Zero, 8) == IntPtr.Zero) throw new Exception("libvosk " + Marshal.GetLastWin32Error()); // 8: busca las otras DLL al lado de esta
        vosk_set_log_level(-1);
        modelo = vosk_model_new(Texto(Path.Combine(carpeta, "modelo")));
        if (modelo == IntPtr.Zero) throw new Exception("no abrio el modelo de Vosk");
        rec = vosk_recognizer_new_grm(modelo, 16000, Texto(GRAMATICA));
        if (rec == IntPtr.Zero) { Dispose(); throw new Exception("Vosk no arranco"); }
        vosk_recognizer_set_words(rec, 1);
    }

    /// Pedazos de 50 ms a 16 kHz. true cuando oye "hola aria".
    public bool Oye(short[] x, int n)
    {
        Nota = "";
        x = Reforzar(x, n);
        if (n >= cola.Length) return false;
        Array.Copy(cola, n, cola, 0, cola.Length - n); Array.Copy(x, 0, cola, cola.Length - n, n);
        if (vosk_recognizer_accept_waveform_s(rec, x, n) != 0) { seguidos = 0; return Confirma(Leer(vosk_recognizer_result(rec))); }
        string va = Leer(vosk_recognizer_partial_result(rec));
        seguidos = Array.Exists(COMO, delegate(string c) { return va.Contains("hola " + c); }) ? seguidos + 1 : 0;
        if (seguidos < ESPERA) return false;
        seguidos = 0;
        return Confirma(Leer(vosk_recognizer_final_result(rec))); // no espera a que termine de hablar
    }

    static readonly Regex PALABRA = new Regex("\"conf\"\\s*:\\s*([\\d.]+).*?\"word\"\\s*:\\s*\"([^\"]*)\"", RegexOptions.Singleline | RegexOptions.Compiled);
    bool Confirma(string json)
    {
        double mejor = 0, antes = 0, hola = 0; string previa = "";
        foreach (Match m in PALABRA.Matches(json))
        {
            double c = double.Parse(m.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture); string p = m.Groups[2].Value;
            if (p == "hola") hola = Math.Max(hola, c);
            if (previa == "hola" && Array.IndexOf(COMO, p) >= 0) mejor = Math.Max(mejor, Math.Min(antes, c));
            previa = p; antes = c;
        }
        if (mejor == 0) { if (hola >= SEGURA) Nota = "hola, pero no el nombre"; return false; }
        bool si = mejor >= SEGURA && Segunda();
        Nota = (si ? "HOLA ARIA " : "parecido a hola aria ") + (int)(mejor * 100);
        return si;
    }

    /// Lo mismo, pero con todas las palabras del espanol: si de verdad saludo, sale "hola ..." (Aria la escribe como haria, area, anos...).
    /// Sin esto, "hablar con la funcion de Aria" o "el celular y" la despertaban.
    static readonly Regex SALUDA = new Regex(@"(^|\s)hola(\s+\S+){0,2}\s*$", RegexOptions.Compiled);
    static readonly Regex DICHO = new Regex(@"""text""\s*:\s*""([^""]*)""", RegexOptions.Compiled);
    bool Segunda()
    {
        var r = vosk_recognizer_new(modelo, 16000);
        if (r == IntPtr.Zero) return true;
        try
        {
            var nada = new short[4800];
            vosk_recognizer_accept_waveform_s(r, nada, nada.Length); vosk_recognizer_accept_waveform_s(r, cola, cola.Length); vosk_recognizer_accept_waveform_s(r, nada, nada.Length);
            return SALUDA.IsMatch(DICHO.Match(Leer(vosk_recognizer_final_result(r))).Groups[1].Value);
        }
        finally { vosk_recognizer_free(r); }
    }

    /// De lejos la voz llega bajita: se le sube el volumen hasta 10 veces, segun lo mas fuerte de los ultimos segundos.
    short[] Reforzar(short[] x, int n)
    {
        double e = 0; for (int i = 0; i < n; i++) e += (double)x[i] * x[i];
        pico = Math.Max(250, Math.Max(n > 0 ? Math.Sqrt(e / n) : 0, pico * 0.995));
        double g = Math.Max(1, 2500 / pico); var y = new short[n];
        for (int i = 0; i < n; i++) y[i] = (short)Math.Max(-32768, Math.Min(32767, x[i] * g));
        return y;
    }

    static byte[] Texto(string s) { return Encoding.UTF8.GetBytes(s + "\0"); }
    static string Leer(IntPtr p)
    {
        if (p == IntPtr.Zero) return "";
        int n = 0; while (Marshal.ReadByte(p, n) != 0) n++;
        var b = new byte[n]; Marshal.Copy(p, b, 0, n); return Encoding.UTF8.GetString(b);
    }
    public void Dispose()
    {
        if (rec != IntPtr.Zero) vosk_recognizer_free(rec);
        if (modelo != IntPtr.Zero) vosk_model_free(modelo);
        rec = modelo = IntPtr.Zero;
    }
}
