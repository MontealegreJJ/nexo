// Dos aplausos en el PC, con el microfono del celular del PhoneBox (CABLE Output). El audio se mira y se bota.
// El detector es el mismo de celular/.../Aplausos.kt (ahi esta explicado): si cambia uno, cambia el otro.
using System;
using System.Runtime.InteropServices;
using System.Threading;

public class Aplausos
{
    public const int MS = 10, CERCA = 180, LEJOS = 1100;
    const double MINIMO = 1800, VECES = 7, BRILLO = 0.10;
    const int APAGA = 150, CALLA = 450, CASTIGO = 900, TECLAS = 3;
    int t, golpe = -1, primero = -1, segundo = -1, sordo;
    double fondo = 200, a, b, c, pico, agudo, fuerza1;
    bool castigado;
    readonly System.Collections.Generic.List<int> teclas = new System.Collections.Generic.List<int>(); int callado;
    public int Duro; // ms desde el primer golpe hasta que avisa
    public string Nota = "";

    public bool Paso(short[] x, int desde, int n)
    {
        double e = 0, d = 0, antes = n > 0 ? x[desde] : 0;
        for (int i = 0; i < n; i++) { double v = x[desde + i]; e += v * v; d += (v - antes) * (v - antes); antes = v; }
        return Paso(n > 0 ? Math.Sqrt(e / n) : 0, e > 0 ? d / e : 0);
    }
    public bool Paso(double nivel, double brillo)
    {
        t += MS; Nota = "";
        double previo = Math.Min(a, Math.Min(b, c));
        a = b; b = c; c = nivel;
        if (golpe >= 0)
        {
            if (nivel > pico) { pico = nivel; agudo = Math.Max(agudo, brillo); }
            if (nivel <= pico * 0.33) { CerrarGolpe(); return false; }
            if (t - golpe > APAGA) { Reiniciar(CASTIGO, "largo"); fondo = Math.Max(fondo, nivel * 0.5); }
            return false;
        }
        if (t >= callado && nivel > 500 && nivel > fondo * 2 && nivel > previo * 2.2 && brillo >= 0.6 && (teclas.Count == 0 || t - teclas[teclas.Count - 1] > 40)) { teclas.Add(t); if (teclas.Count > 9) teclas.RemoveAt(0); }
        if (t < sordo)
        {
            if (castigado && nivel > MINIMO && nivel > fondo * VECES) sordo = t + CASTIGO; // sigue la bulla: hasta que haya silencio
            SeguirFondo(nivel); return false;
        }
        castigado = false;
        if (nivel > MINIMO && nivel > fondo * VECES && nivel > previo * 4) { golpe = t; pico = nivel; agudo = brillo; return false; }
        SeguirFondo(nivel);
        if (segundo >= 0 && t - segundo >= CALLA)
        {
            int p = primero, s = segundo; Duro = t - p;
            bool tecleando = teclas.FindAll(delegate(int x) { return x > p - 2000 && x != p && x != s; }).Count >= TECLAS;
            Reiniciar(CASTIGO, tecleando ? "teclado" : "DOS APLAUSOS"); return !tecleando;
        }
        if (segundo < 0 && primero >= 0 && t - primero > LEJOS) { primero = -1; Nota = "uno solo"; }
        return false;
    }
    void CerrarGolpe()
    {
        int cuando = golpe; golpe = -1; sordo = t + 60; callado = t + 200;
        if (agudo < BRILLO) { Reiniciar(300, "golpe sordo " + (int)pico + " brillo " + (int)(agudo * 100)); return; }
        Nota = "golpe " + (int)pico + " fondo " + (int)fondo + " brillo " + (int)(agudo * 100);
        if (segundo >= 0) Reiniciar(CASTIGO, "mas de dos");
        else if (primero >= 0 && cuando - primero < CERCA) Reiniciar(CASTIGO, "muy seguidos");
        else if (primero >= 0 && (pico > fuerza1 * 4 || fuerza1 > pico * 4)) { primero = cuando; fuerza1 = pico; }
        else if (primero >= 0) segundo = cuando;
        else { primero = cuando; fuerza1 = pico; }
    }
    void SeguirFondo(double nivel) { fondo = Math.Max(20, fondo * 0.985 + nivel * 0.015); }
    void Reiniciar(int ms, string por) { golpe = primero = segundo = -1; sordo = t + ms; castigado = ms == CASTIGO; Nota = por; }
}

/// Oye el microfono cuyo nombre contiene `parte` y avisa. Si no esta, lo vuelve a buscar cada 20 segundos.
public class Oido
{
    [StructLayout(LayoutKind.Sequential, Pack = 1)] struct Formato { public short tag, canales; public int hz, bps; public short bloque, bits, extra; }
    [StructLayout(LayoutKind.Sequential)] struct Cabeza { public IntPtr datos; public int largo, grabado; public IntPtr usuario; public int marcas, vueltas; public IntPtr sig, res; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Caps { public short mid, pid; public int ver; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string nombre; public int formatos; public short canales, res; }
    [DllImport("winmm.dll")] static extern int waveInGetNumDevs();
    [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern int waveInGetDevCapsW(IntPtr id, ref Caps c, int n);
    [DllImport("winmm.dll")] static extern int waveInOpen(out IntPtr h, int id, ref Formato f, IntPtr ev, IntPtr inst, int modo);
    [DllImport("winmm.dll")] static extern int waveInPrepareHeader(IntPtr h, IntPtr c, int n);
    [DllImport("winmm.dll")] static extern int waveInUnprepareHeader(IntPtr h, IntPtr c, int n);
    [DllImport("winmm.dll")] static extern int waveInAddBuffer(IntPtr h, IntPtr c, int n);
    [DllImport("winmm.dll")] static extern int waveInStart(IntPtr h);
    [DllImport("winmm.dll")] static extern int waveInReset(IntPtr h);
    [DllImport("winmm.dll")] static extern int waveInClose(IntPtr h);

    const int HZ = 16000, CUADRO = HZ * Aplausos.MS / 1000, MUESTRAS = CUADRO * 5, BUFERES = 20; // pedazos de 50 ms
    readonly string parte; readonly Action<bool> avisar; // true: lo llamaron por el nombre
    public volatile bool ConAplausos = true, ConNombre, Fin;
    public string Vosk; // carpeta de "Hola Aria" (Palabra.cs); si no esta, quedan solo los aplausos
    bool Puesto { get { return ConAplausos || ConNombre; } }
    Palabra palabra;
    public Action<string> Registro;
    public Func<double> Quieto; // segundos sin tocar el teclado ni el mouse: para aplaudir hay que soltarlos
    public double Maximo; // el nivel mas alto oido, para revisar que si llega sonido

    public Oido(string parte, Action<bool> avisar) { this.parte = parte; this.avisar = avisar; }
    public void Empezar() { new Thread(Correr) { IsBackground = true, Name = "oido" }.Start(); }

    int Buscar()
    {
        for (int i = 0; i < waveInGetNumDevs(); i++)
        {
            var c = new Caps();
            if (waveInGetDevCapsW((IntPtr)i, ref c, Marshal.SizeOf(typeof(Caps))) == 0 && c.nombre.IndexOf(parte, StringComparison.OrdinalIgnoreCase) >= 0) return i;
        }
        return -1;
    }
    void Correr()
    {
        while (!Fin)
        {
            int id = Puesto ? Buscar() : -1;
            if (id >= 0) try { Oir(id); } catch (Exception e) { if (Registro != null) Registro(e.Message); }
            for (int i = 0; i < (id >= 0 || !Puesto ? 4 : 40) && !Fin; i++) Thread.Sleep(500);
        }
    }
    bool Llamo(short[] x, int n)
    {
        if (!ConNombre) { if (palabra != null) { palabra.Dispose(); palabra = null; } return false; } // apagado no ocupa memoria
        try
        {
            if (palabra == null) palabra = new Palabra(Vosk);
            bool si = palabra.Oye(x, n);
            if (palabra.Nota != "" && Registro != null) Registro(palabra.Nota);
            return si;
        }
        catch (Exception e) { ConNombre = false; if (Registro != null) Registro("hola aria: " + e.Message); return false; }
    }
    void Oir(int id)
    {
        IntPtr h; int tam = Marshal.SizeOf(typeof(Cabeza));
        var f = new Formato { tag = 1, canales = 1, hz = HZ, bps = HZ * 2, bloque = 2, bits = 16 };
        var cab = new IntPtr[BUFERES];
        using (var ev = new AutoResetEvent(false))
        {
            int r = waveInOpen(out h, id, ref f, ev.SafeWaitHandle.DangerousGetHandle(), IntPtr.Zero, 0x50000); // CALLBACK_EVENT
            if (r != 0) throw new Exception("waveInOpen " + r);
            try
            {
                for (int i = 0; i < BUFERES; i++)
                {
                    cab[i] = Marshal.AllocHGlobal(tam);
                    Marshal.StructureToPtr(new Cabeza { datos = Marshal.AllocHGlobal(MUESTRAS * 2), largo = MUESTRAS * 2 }, cab[i], false);
                    waveInPrepareHeader(h, cab[i], tam); waveInAddBuffer(h, cab[i], tam);
                }
                waveInStart(h);
                var det = new Aplausos(); var x = new short[MUESTRAS]; int k = 0;
                while (!Fin && Puesto)
                {
                    if (!ev.WaitOne(5000)) return; // el aparato se fue: se vuelve a buscar
                    while (true)
                    {
                        var c = (Cabeza)Marshal.PtrToStructure(cab[k], typeof(Cabeza));
                        if ((c.marcas & 1) == 0) break; // WHDR_DONE
                        int n = c.grabado / 2; Marshal.Copy(c.datos, x, 0, n);
                        if (waveInAddBuffer(h, cab[k], tam) != 0) return;
                        k = (k + 1) % BUFERES;
                        if (Llamo(x, n)) avisar(true);
                        for (int i = 0; i + CUADRO <= n; i += CUADRO)
                        {
                            bool si = det.Paso(x, i, CUADRO);
                            for (int j = i; j < i + CUADRO; j++) if (Math.Abs((int)x[j]) > Maximo) Maximo = Math.Abs((int)x[j]);
                            if (si && Quieto != null && Quieto() * 1000 < det.Duro + 400) { si = false; det.Nota = "teclado o mouse, no aplausos"; } // el sonido llega un poco tarde
                            if (det.Nota != "" && Registro != null) Registro(det.Nota);
                            if (si && ConAplausos) avisar(false);
                        }
                    }
                }
            }
            finally
            {
                waveInReset(h);
                foreach (var p in cab) if (p != IntPtr.Zero)
                {
                    waveInUnprepareHeader(h, p, tam);
                    Marshal.FreeHGlobal(((Cabeza)Marshal.PtrToStructure(p, typeof(Cabeza))).datos); Marshal.FreeHGlobal(p);
                }
                waveInClose(h);
            }
        }
    }
}
