// Los PDF recién descargados, para que la página de Aria encuentre el desprendible de nómina sin que Juan lo suba.
// Solo contesta a la página de Aria de este programa: no es una orden de Control, así que nada de la nube puede pedirlos.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

static class Descargas
{
    const int DIAS = 35, MAXIMO = 3000000, TANDA = 10;
    [DllImport("shell32.dll")] static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid id, uint f, IntPtr t, out IntPtr ruta);

    // La de Windows (puede estar en otro disco) y sus vecinas: cada navegador guarda donde quiere
    public static List<string> Carpetas()
    {
        var r = new List<string>(); IntPtr p;
        if (SHGetKnownFolderPath(new Guid("374DE290-123F-4565-9164-39C4925E467B"), 0, IntPtr.Zero, out p) == 0)
        {
            string w; try { w = Marshal.PtrToStringUni(p); } finally { Marshal.FreeCoTaskMem(p); }
            string raiz = Path.GetDirectoryName(w) ?? w;
            r.Add(w); r.Add(Path.Combine(raiz, "Downloads")); r.Add(Path.Combine(raiz, "Descargas"));
        }
        r.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads"));
        var hay = new List<string>();
        foreach (var c in r) if (Directory.Exists(c) && !hay.Exists(delegate(string x) { return string.Equals(x, c, StringComparison.OrdinalIgnoreCase); })) hay.Add(c);
        return hay;
    }

    // [{ id, datos (base64) }] de los que la página no ha visto, del más viejo al más nuevo
    public static List<object> Nuevos(HashSet<string> vistos)
    {
        var r = new List<object>();
        var fs = new List<FileInfo>();
        foreach (var c in Carpetas()) fs.AddRange(new DirectoryInfo(c).GetFiles("*.pdf"));
        fs.Sort(delegate(FileInfo a, FileInfo b) { return Cuando(a).CompareTo(Cuando(b)); });
        foreach (var f in fs)
        {
            if (Cuando(f) < DateTime.Now.AddDays(-DIAS) || Cuando(f) > DateTime.Now.AddSeconds(-5) || f.Length == 0 || f.Length > MAXIMO) continue;
            string id = f.Name + "|" + f.Length;
            if (vistos.Contains(id)) continue;
            try { r.Add(new { id = id, datos = Convert.ToBase64String(File.ReadAllBytes(f.FullName)) }); }
            catch (IOException) { continue; } // todavia lo estan escribiendo: a la proxima
            catch (UnauthorizedAccessException) { continue; }
            if (r.Count >= TANDA) break;
        }
        return r;
    }
    static DateTime Cuando(FileInfo f) { return f.CreationTime > f.LastWriteTime ? f.CreationTime : f.LastWriteTime; }
}
