// La pantalla del PhoneBox (el celular del escritorio): "a descansar" la apaga y "despierta" o dos aplausos la prenden.
// Apagada, el microfono sigue oyendo. Va por el mismo cable que ya usa PhoneBox (adb), y solo al celular que lo tiene abierto.
// El ahorro de bateria de Android no sirve aqui: no se deja encender mientras el celular esta cargando.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text.RegularExpressions;
using System.Threading;

static class PhoneBox
{
    const string APP = "net.oxog.phonebox.deskpanel", AGENTE = "http://127.0.0.1:8765";
    static readonly string[] PAGINAS = { "home", "aria", "claude", "macros", "pc", "discord", "obs" };
    static readonly object turno = new object();
    static DateTime hasta = DateTime.MinValue; // descansa toda la noche; pasadas estas horas, despertarlo es para quedarse prendido
    static int cuenta;

    /// null = listo; si no, lo que salio mal
    public static string Descansar() { hasta = DateTime.Now.AddHours(8); Interlocked.Increment(ref cuenta); return Pantalla(false); }
    public static string Despertar() { hasta = DateTime.MinValue; Interlocked.Increment(ref cuenta); return Pantalla(true); }
    /// Lo llamaron con aplausos: se prende para la charla y, si estaba descansando, al minuto se vuelve a apagar
    public static void Atender()
    {
        Pantalla(true);
        if (DateTime.Now >= hasta) return;
        int mia = Interlocked.Increment(ref cuenta);
        new Thread(delegate() { Thread.Sleep(60000); if (mia == cuenta && DateTime.Now < hasta) Pantalla(false); }) { IsBackground = true }.Start();
    }
    public static string Pagina(string cual)
    {
        if (!PAGINAS.Contains(cual)) return "Esa página no está en el PhoneBox.";
        string mal = Pantalla(true);
        try { var r = (HttpWebRequest)WebRequest.Create(AGENTE + "/api/goto/" + cual + "?countdown=0"); r.Method = "POST"; r.ContentLength = 0; r.Proxy = null; r.Timeout = 3000; using (r.GetResponse()) { } }
        catch { return "El PhoneBox no me contestó."; }
        return mal;
    }

    static string Pantalla(bool prender)
    {
        lock (turno)
        {
            string s = Celular();
            if (s == null) return "No encontré el celular del PhoneBox conectado al PC.";
            Adb("-s " + s + " shell input keyevent " + (prender ? "224" : "223")); // WAKEUP / SLEEP: no hacen nada si ya esta asi
            for (int i = 0; i < 8; i++)
            {
                if (Adb("-s " + s + " shell dumpsys power").Contains("mWakefulness=Awake") == prender) return null;
                Thread.Sleep(250);
            }
            return prender ? "No pude prender la pantalla del PhoneBox." : "No pude apagar la pantalla del PhoneBox.";
        }
    }
    static string Celular()
    {
        foreach (Match m in Regex.Matches(Adb("devices"), @"^([\w.:\-]+)\tdevice", RegexOptions.Multiline))
            if (Adb("-s " + m.Groups[1].Value + " shell pidof " + APP).Trim().Length > 0) return m.Groups[1].Value;
        return null;
    }
    static string Adb(string args)
    {
        string exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Android\Sdk\platform-tools\adb.exe");
        if (!File.Exists(exe)) return "";
        var i = new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true };
        using (var p = Process.Start(i))
        {
            var t = p.StandardOutput.ReadToEndAsync();
            if (!t.Wait(6000)) { try { p.Kill(); } catch { } return ""; }
            return t.Result;
        }
    }
}
