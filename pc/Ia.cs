// La IA de este PC (Ollama con un modelo que lee texto e imagenes): hace lo que gastaria tokens, como clasificar correos.
// Juan la prende y la apaga (icono de Aria o "modo juego"): apagada, Ollama se cierra y los correos siguen con Gemini.
// Solo escucha en 127.0.0.1. Se prende cuando llega el primer encargo y suelta la tarjeta de video al minuto de terminar.
// Lo que contesta es solo texto: aqui no se ejecuta nada de lo que diga.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

static class Ia
{
    const string MODELO = "qwen3.5:4b", DIR = "http://127.0.0.1:11434";
    const int LIBRE_MB = 4600; // lo que ocupa el modelo; con menos (un juego abierto) no se mete
    static readonly string Carpeta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "AriaIA");
    static readonly object turno = new object();
    public static string Marca = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "sin-ia.txt"); // si existe, Juan la apago
    public static Action Cambio = delegate { };
    public static bool Puesta { get { return !File.Exists(Marca); } }

    /// Apagada, cierra Ollama de una vez aunque este trabajando: lo que quede a medias lo hace Gemini
    public static void Poner(bool si)
    {
        if (si) File.Delete(Marca); else { File.WriteAllText(Marca, "apagada"); Cerrar(); }
        Cambio();
    }
    static void Cerrar()
    {
        string mia = Path.Combine(Carpeta, "ollama") + Path.DirectorySeparatorChar;
        foreach (var p in Process.GetProcesses())
            using (p) try { if (p.ProcessName.IndexOf("llama", StringComparison.OrdinalIgnoreCase) >= 0 && p.MainModule.FileName.StartsWith(mia, StringComparison.OrdinalIgnoreCase)) p.Kill(); } catch { }
    }

    public static object Pensar(string sistema, string texto, object formato)
    {
        if (string.IsNullOrWhiteSpace(texto)) return new { error = "Falta el texto." };
        lock (turno)
        {
            if (!Puesta) return new { error = "La IA del PC está apagada." };
            if (!Prender()) return new { error = "La IA del PC no prendió." };
            var js = new JavaScriptSerializer { MaxJsonLength = 8000000 };
            if (!Pedir("/api/ps", null, 3000).Contains("\"" + MODELO + "\"") && Libre() < LIBRE_MB) return new { error = "La tarjeta de video está ocupada." };
            var q = new Dictionary<string, object> {
                { "model", MODELO }, { "stream", false }, { "think", false }, { "keep_alive", "1m" },
                { "options", new { temperature = 0, num_ctx = 8192, num_predict = 3000 } },
                { "messages", new object[] { new { role = "system", content = sistema ?? "" }, new { role = "user", content = texto } } }
            };
            if (formato != null) q["format"] = formato;
            if (!Puesta) { Cerrar(); return new { error = "La IA del PC está apagada." }; } // la apagaron mientras prendia
            var r = js.Deserialize<Dictionary<string, object>>(Pedir("/api/chat", js.Serialize(q), 100000));
            return new { texto = Convert.ToString(((Dictionary<string, object>)r["message"])["content"]) };
        }
    }

    static bool Viva() { try { return Pedir("/api/version", null, 1000).Contains("version"); } catch (WebException) { return false; } }
    static bool Prender()
    {
        if (Viva()) return true;
        string exe = Path.Combine(Carpeta, "ollama", "ollama.exe");
        if (!File.Exists(exe)) return false;
        var p = new ProcessStartInfo(exe, "serve") { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Path.GetDirectoryName(exe) };
        p.EnvironmentVariables["OLLAMA_HOST"] = "127.0.0.1:11434";
        p.EnvironmentVariables["OLLAMA_MODELS"] = Path.Combine(Carpeta, "modelos");
        p.EnvironmentVariables["OLLAMA_NO_CLOUD"] = "1";
        p.EnvironmentVariables["OLLAMA_MAX_LOADED_MODELS"] = "1";
        p.EnvironmentVariables["OLLAMA_NUM_PARALLEL"] = "1";
        Process.Start(p);
        for (int i = 0; i < 40; i++) { Thread.Sleep(250); if (Viva()) return true; }
        return false;
    }
    /// Memoria libre de la tarjeta de video, en MB (0 si no se sabe)
    static int Libre()
    {
        try
        {
            var i = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "nvidia-smi.exe"), "--query-gpu=memory.free --format=csv,noheader,nounits") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true };
            using (var p = Process.Start(i)) { string s = p.StandardOutput.ReadLine(); int n; return int.TryParse((s ?? "").Trim(), out n) ? n : 0; }
        }
        catch { return 0; }
    }
    static string Pedir(string ruta, string cuerpo, int ms)
    {
        var r = (HttpWebRequest)WebRequest.Create(DIR + ruta); r.Proxy = null; r.Timeout = ms; r.ReadWriteTimeout = ms;
        if (cuerpo != null)
        {
            var b = Encoding.UTF8.GetBytes(cuerpo); r.Method = "POST"; r.ContentType = "application/json"; r.ContentLength = b.Length;
            using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length);
        }
        using (var x = r.GetResponse()) using (var l = new StreamReader(x.GetResponseStream(), Encoding.UTF8)) return l.ReadToEnd();
    }
}
