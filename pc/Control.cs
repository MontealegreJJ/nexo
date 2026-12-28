// Lo único que Aria puede hacer en el PC. Es una lista cerrada: abrir programas instalados y páginas https, cambiar
// de ventana o pestaña, cerrarlas (como tocar la X: el programa pregunta si hay algo sin guardar), volumen, música y
// bloquear; y en el PhoneBox, prender o apagar la pantalla y cambiar de pagina; y apagar el PC si Juan lo dice con todas las letras. Tambien le pasa textos a la IA de este PC (Ia.cs). No corre comandos, no borra archivos y no escribe con el teclado.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

// "Apaga el PC": espera por si Juan se arrepiente y apaga como el boton de Windows, sin forzar: si algun programa
// tiene algo sin guardar, Windows pregunta. (shutdown con /t mayor que 0 forzaria el cierre; por eso la espera es de aqui.)
static class Apagado
{
    static int turno; static bool iba;
    public static Action<string> Avisar = delegate { };
    public static Action Ya = delegate { Process.Start(new ProcessStartInfo(Environment.SystemDirectory + @"\shutdown.exe", "/s /t 0") { UseShellExecute = false, CreateNoWindow = true }); };
    public static Action Adios = delegate { }; // la página se despide: así Aria sabe que se apagó y le avisa a Juan al celular
    public static void En(int segundos)
    {
        int mio = Interlocked.Increment(ref turno); iba = true;
        Avisar("En " + segundos + " segundos apago el PC. Toca aquí para cancelar.");
        new Thread(delegate() { Thread.Sleep(segundos * 1000); if (mio != turno || !iba) return; Adios(); Thread.Sleep(2500); if (mio == turno && iba) { iba = false; Ya(); } }) { IsBackground = true }.Start();
    }
    public static bool Cancelar() { bool x = iba; iba = false; Interlocked.Increment(ref turno); return x; }
}

static class Control
{
    delegate bool Cada(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(Cada f, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte sc, int f, UIntPtr e);
    [DllImport("user32.dll")] static extern bool LockWorkStation();
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);

    static readonly string[] NAVEGADORES = { "chrome", "msedge", "opera", "brave", "firefox", "vivaldi" };
    static Dictionary<string, string> apps; // id -> nombre
    static DateTime appsHora;

    static object Dijo(string mal) { return mal == null ? Bien() : Mal(mal); }
    public static object Hacer(IDictionary<string, object> o)
    {
        string a = Txt(o, "accion");
        switch (a)
        {
            case "listar": return new { ventanas = Ventanas(), pestanas = Pestanas() };
            case "apps": return new { apps = Apps().Select(x => new { id = x.Key, nombre = x.Value }).ToArray() };
            case "abrir_app":
            {
                string id = Txt(o, "app");
                if (!Apps().ContainsKey(id)) return Mal("No encontré ese programa.");
                Process.Start("explorer.exe", "\"shell:AppsFolder\\" + id + "\"");
                return Bien();
            }
            case "web":
            {
                Uri u;
                if (!Uri.TryCreate(Txt(o, "url"), UriKind.Absolute, out u) || (u.Scheme != "https" && u.Scheme != "http")) return Mal("Esa dirección no la puedo abrir.");
                Process.Start(u.AbsoluteUri);
                return Bien();
            }
            case "ir": case "cerrar": case "minimizar": case "maximizar":
            {
                IntPtr h = Ventana(o);
                if (h == IntPtr.Zero) return Mal("Esa ventana ya no está.");
                if (a == "ir") Traer(h);
                else if (a == "cerrar") PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); // WM_CLOSE
                else ShowWindow(h, a == "minimizar" ? 6 : 3);
                return Bien();
            }
            case "ir_pestana": case "cerrar_pestana": return Pestana(o, a == "cerrar_pestana");
            case "escritorio": Tecla(0x5B, 0x44); return Bien(); // Win+D
            case "pausa": Tecla(0xB3); return Bien();
            case "siguiente": Tecla(0xB0); return Bien();
            case "anterior": Tecla(0xB1); return Bien();
            case "bloquear": LockWorkStation(); return Bien();
            case "descansar": return Dijo(PhoneBox.Descansar());
            case "despertar": return Dijo(PhoneBox.Despertar());
            case "pagina": return Dijo(PhoneBox.Pagina(Txt(o, "que")));
            case "apagar": Apagado.En(20); return Bien();
            case "no_apagar": return new { ok = true, iba = Apagado.Cancelar() };
            case "red": return Red();
            case "ia_poner": Ia.Poner(o.ContainsKey("puesta") && Equals(o["puesta"], true)); return Bien();
            case "ia": return Ia.Pensar(Txt(o, "sistema"), Txt(o, "texto"), o.ContainsKey("formato") ? o["formato"] : null);
            case "volumen":
            {
                int? poner = o.ContainsKey("poner") && o["poner"] != null ? (int?)Convert.ToInt32(o["poner"]) : null;
                bool? mudo = o.ContainsKey("mudo") && o["mudo"] != null ? (bool?)Convert.ToBoolean(o["mudo"]) : null;
                bool quedo; int n = Audio.Volumen(poner, o.ContainsKey("cambio") ? Convert.ToInt32(o["cambio"]) : 0, mudo, out quedo);
                return new { ok = true, volumen = n, mudo = quedo };
            }
        }
        return Mal("Eso no lo puedo hacer en el PC.");
    }

    // La tarjeta de red por cable, para que el celular pueda prender este PC
    static object Red()
    {
        foreach (var n in NetworkInterface.GetAllNetworkInterfaces())
            if (n.NetworkInterfaceType == NetworkInterfaceType.Ethernet && n.OperationalStatus == OperationalStatus.Up && n.GetIPProperties().GatewayAddresses.Count > 0)
                return new { mac = BitConverter.ToString(n.GetPhysicalAddress().GetAddressBytes()).Replace('-', ':').ToLowerInvariant() };
        return Mal("Este PC no esta conectado por cable.");
    }

    static object Bien() { return new { ok = true }; }
    static object Mal(string t) { return new { error = t }; }
    static string Txt(IDictionary<string, object> o, string k) { object v; return o.TryGetValue(k, out v) && v != null ? v.ToString() : ""; }

    static void Tecla(params byte[] ks)
    {
        foreach (var k in ks) keybd_event(k, 0, 0, UIntPtr.Zero);
        for (int i = ks.Length - 1; i >= 0; i--) keybd_event(ks[i], 0, 2, UIntPtr.Zero);
    }
    static void Traer(IntPtr h)
    {
        if (IsIconic(h)) ShowWindow(h, 9);
        Tecla(0xE8); // tecla sin uso: Windows deja pasar una ventana al frente si el programa acaba de recibir teclado
        SetForegroundWindow(h);
    }

    // ---- ventanas ----
    static string Titulo(IntPtr h) { var s = new StringBuilder(400); GetWindowText(h, s, 400); return s.ToString(); }
    static string Clase(IntPtr h) { var s = new StringBuilder(100); GetClassName(h, s, 100); return s.ToString(); }
    static string Proceso(IntPtr h) { int p; GetWindowThreadProcessId(h, out p); try { using (var x = Process.GetProcessById(p)) return x.ProcessName.ToLowerInvariant(); } catch { return ""; } }
    static bool Normal(IntPtr h)
    {
        if (!IsWindowVisible(h) || (GetWindowLong(h, -20) & 0x80) != 0 || Titulo(h) == "") return false;
        int oculta; if (DwmGetWindowAttribute(h, 14, out oculta, 4) == 0 && oculta != 0) return false; // apps de la tienda dormidas
        string c = Clase(h);
        return c != "Progman" && c != "WorkerW" && c != "Shell_TrayWnd";
    }
    static List<IntPtr> Todas() { var r = new List<IntPtr>(); EnumWindows(delegate(IntPtr h, IntPtr l) { if (Normal(h)) r.Add(h); return true; }, IntPtr.Zero); return r; } // de la de adelante a la de atrás
    static object[] Ventanas()
    {
        IntPtr f = GetForegroundWindow();
        return Todas().Select(h => (object)new { h = h.ToInt64(), titulo = Titulo(h), proceso = Proceso(h), activa = h == f }).ToArray();
    }
    static IntPtr Ventana(IDictionary<string, object> o)
    {
        long n; long.TryParse(Txt(o, "h"), out n);
        var h = new IntPtr(n);
        return n != 0 && IsWindow(h) && Normal(h) ? h : IntPtr.Zero;
    }

    // ---- pestañas del navegador (por accesibilidad, sin leer lo que hay dentro de las páginas) ----
    static List<AutomationElement> PestanasDe(IntPtr h)
    {
        var r = new List<AutomationElement>();
        for (int intento = 0; intento < 3 && r.Count == 0; intento++)
        {
            if (intento > 0) Thread.Sleep(250); // el navegador arma esa lista la primera vez que se la piden
            try
            {
                var cola = new Queue<AutomationElement>(); cola.Enqueue(AutomationElement.FromHandle(h));
                int vistos = 0;
                while (cola.Count > 0 && vistos++ < 1500)
                {
                    var e = cola.Dequeue();
                    foreach (AutomationElement x in e.FindAll(TreeScope.Children, Condition.TrueCondition))
                    {
                        var t = x.Current.ControlType;
                        if (t == ControlType.TabItem) r.Add(x);
                        else if (t != ControlType.Document) cola.Enqueue(x);
                    }
                }
            }
            catch (ElementNotAvailableException) { }
            catch (COMException) { }
        }
        return r;
    }
    static bool Elegida(AutomationElement e) { object p; return e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p) && ((SelectionItemPattern)p).Current.IsSelected; }
    static object[] Pestanas()
    {
        var r = new List<object>();
        foreach (var h in Todas())
        {
            if (Array.IndexOf(NAVEGADORES, Proceso(h)) < 0) continue;
            int i = 0;
            foreach (var e in PestanasDe(h)) try { r.Add(new { h = h.ToInt64(), i = i++, titulo = e.Current.Name, activa = Elegida(e) }); } catch (ElementNotAvailableException) { }
        }
        return r.ToArray();
    }
    static object Pestana(IDictionary<string, object> o, bool cerrar)
    {
        IntPtr h = Ventana(o);
        if (h == IntPtr.Zero || Array.IndexOf(NAVEGADORES, Proceso(h)) < 0) return Mal("Esa pestaña ya no está.");
        int i; int.TryParse(Txt(o, "i"), out i);
        var ps = PestanasDe(h);
        if (i < 0 || i >= ps.Count || ps[i].Current.Name != Txt(o, "titulo")) return Mal("Las pestañas cambiaron mientras la buscaba. Dímelo otra vez.");
        object p;
        if (!cerrar)
        {
            Traer(h);
            if (ps[i].TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { ((SelectionItemPattern)p).Select(); return Bien(); }
            return Mal("Ese navegador no me deja cambiar de pestaña.");
        }
        // la X de la pestaña; si no se ve (muchas pestañas), se pasa a ella y aparece
        for (int v = 0; v < 2; v++)
        {
            var b = ps[i].FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button));
            if (b != null && b.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { ((InvokePattern)p).Invoke(); return Bien(); }
            if (ps[i].TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { ((SelectionItemPattern)p).Select(); Thread.Sleep(300); }
        }
        return Mal("Ese navegador no me deja cerrar pestañas.");
    }

    // ---- programas instalados (los mismos del menú Inicio) ----
    static Dictionary<string, string> Apps()
    {
        if (apps != null && DateTime.Now - appsHora < TimeSpan.FromMinutes(10)) return apps;
        var r = new Dictionary<string, string>();
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
        foreach (dynamic it in (IEnumerable)shell.NameSpace("shell:AppsFolder").Items())
        {
            string id = it.Path, n = it.Name, m = (n ?? "").ToLowerInvariant();
            if (string.IsNullOrEmpty(id) || id.Contains("\"") || id.StartsWith("http") || m.Contains("uninstall") || m.Contains("desinstal")) continue;
            r[id] = n;
        }
        apps = r; appsHora = DateTime.Now;
        return r;
    }
}
