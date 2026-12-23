// Sonido de Windows: volumen, y qué micrófono usa el PC. El orden es audífonos > celular (CABLE Output) > el del PC.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class Audio
{
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEnumerador
    {
        void EnumAudioEndpoints(int flujo, int estados, out IColeccion c);
        [PreserveSig] int GetDefaultAudioEndpoint(int flujo, int rol, out IAparato a);
        void GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IAparato a);
    }
    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IColeccion { void GetCount(out uint n); void Item(uint i, out IAparato a); }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAparato
    {
        void Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
        void OpenPropertyStore(int acceso, out IPropiedades p);
        void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        void GetState(out int e);
    }
    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropiedades { void GetCount(out uint n); void GetAt(uint i, out Clave k); void GetValue(ref Clave k, out Valor v); }
    [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Clave { public Guid f; public int p; }
    [StructLayout(LayoutKind.Explicit, Size = 24)] struct Valor { [FieldOffset(0)] public short t; [FieldOffset(8)] public IntPtr s; }
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref Valor v);

    [ComImport, Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolitica
    {
        void a1(); void a2(); void a3(); void a4(); void a5(); void a6(); void a7(); void a8(); void a9(); void a10();
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int rol);
    }
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IVolumen
    {
        void b1(); void b2(); void b3(); void b4();
        void SetMasterVolumeLevelScalar(float v, ref Guid g);
        void b6();
        void GetMasterVolumeLevelScalar(out float v);
        void b8(); void b9(); void b10(); void b11();
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
    }

    public const int SALIDA = 0, ENTRADA = 1;
    static IEnumerador En() { return (IEnumerador)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"))); }

    static KeyValuePair<string, string> Leer(IAparato a)
    {
        string id; a.GetId(out id);
        IPropiedades ps; a.OpenPropertyStore(0, out ps);
        var k = new Clave { f = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), p = 14 };
        Valor v; ps.GetValue(ref k, out v);
        string n = v.t == 31 ? Marshal.PtrToStringUni(v.s) : "";
        PropVariantClear(ref v);
        return new KeyValuePair<string, string>(id, n ?? "");
    }
    /// Los aparatos encendidos: id y nombre.
    public static List<KeyValuePair<string, string>> Lista(int flujo)
    {
        var r = new List<KeyValuePair<string, string>>();
        IColeccion c; En().EnumAudioEndpoints(flujo, 1, out c);
        uint n; c.GetCount(out n);
        for (uint i = 0; i < n; i++) { IAparato a; c.Item(i, out a); r.Add(Leer(a)); }
        return r;
    }
    public static string Actual(int flujo, int rol) { IAparato a; if (En().GetDefaultAudioEndpoint(flujo, rol, out a) != 0 || a == null) return null; string id; a.GetId(out id); return id; }
    public static void Usar(string id) { for (int rol = 0; rol < 3; rol++) UsarRol(id, rol); }
    public static void UsarRol(string id, int rol)
    {
        var p = (IPolitica)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")));
        Marshal.ThrowExceptionForHR(p.SetDefaultEndpoint(id, rol));
    }

    /// Volumen 0..100; null = no tocarlo. Devuelve cómo quedó.
    public static int Volumen(int? poner, int cambio, bool? mudo, out bool quedoMudo)
    {
        IAparato a; En().GetDefaultAudioEndpoint(SALIDA, 1, out a);
        object o; var iid = typeof(IVolumen).GUID; a.Activate(ref iid, 23, IntPtr.Zero, out o);
        var v = (IVolumen)o; var g = Guid.Empty; float x;
        v.GetMasterVolumeLevelScalar(out x);
        if (poner.HasValue || cambio != 0)
        {
            int n = Math.Max(0, Math.Min(100, (poner ?? (int)Math.Round(x * 100)) + cambio));
            v.SetMasterVolumeLevelScalar(n / 100f, ref g);
            if (n > 0 && !mudo.HasValue) mudo = false;
        }
        if (mudo.HasValue) v.SetMute(mudo.Value, ref g);
        v.GetMasterVolumeLevelScalar(out x); v.GetMute(out quedoMudo);
        return (int)Math.Round(x * 100);
    }

    /// El micrófono que conviene: 3 audífonos, 2 el del celular (si está sonando), 1 el del PC, 0 no sirve.
    public static int Puntos(string nombre, bool celular)
    {
        string n = nombre.ToLowerInvariant();
        if (n.Contains("cable output")) return celular ? 2 : 0;
        if (n.Contains("stereo mix") || n.Contains("mezcla") || n.Contains("virtual") || n.Contains("capture input")) return 0;
        if (n.Contains("headset") || n.Contains("auricular") || n.Contains("airpods") || n.Contains("buds") || n.Contains("hands-free") || n.Contains("aud\u00edfono") || n.Contains("usb")) return 3;
        return 1;
    }
    public static KeyValuePair<string, string>? Mejor(bool celular)
    {
        KeyValuePair<string, string>? m = null; int p = 0;
        foreach (var a in Lista(ENTRADA)) { int x = Puntos(a.Value, celular); if (x > p) { p = x; m = a; } }
        return m;
    }
}
