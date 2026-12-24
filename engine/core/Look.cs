// How things look: their shapes, down to the boards of a crate, and textures painted in code, so
// that nothing has to be loaded. The adapter of an engine turns both into its own meshes.
using System;
using System.Collections.Generic;
using System.Linq;

namespace Kimpact
{
    /// <summary>Colour as the eye sees it (sRGB, 0..1). Sheet: the texture to multiply with, or null.</summary>
    public struct Paint { public double R, G, B, Metal, Rough, Alpha; public string Sheet; }

    /// <summary>Triangles, counter-clockwise from outside, three corners each. One metre is one repeat of the texture.</summary>
    public sealed class Mesh3
    {
        public readonly List<V3> Points = new List<V3>(), Normals = new List<V3>(); public readonly List<(double u, double v)> Uv = new List<(double, double)>(); public readonly List<(double r, double g, double b)> Tone = new List<(double, double, double)>();

        static V3 Axis(int i, double v = 1) => new V3(i == 0 ? v : 0, i == 1 ? v : 0, i == 2 ? v : 0);
        void Corner(V3 p, V3 n, double u, double v, (double, double, double) tone) { Points.Add(p); Normals.Add(n); Uv.Add((u, v)); Tone.Add(tone); }
        void Tri(V3 a, V3 b, V3 c, V3 n, double tone, int grain, double off, V3 move = default)
        {
            if (V3.Dot(V3.Cross(b - a, c - a), n) < 0) (b, c) = (c, b);
            int top = Math.Abs(n.Y) > Math.Abs(n.X) ? (Math.Abs(n.Z) > Math.Abs(n.Y) ? 2 : 1) : Math.Abs(n.Z) > Math.Abs(n.X) ? 2 : 0, u = grain != top ? grain : top == 0 ? 1 : 0, v = 3 - top - u;
            foreach (var p in new[] { a, b, c }) Corner(p - move, n, p[u] + off, p[v] * 2 + off * 0.37, (tone, tone, tone));
        }
        static int Longest(V3 s) => s.Y > s.X ? (s.Z > s.Y ? 2 : 1) : s.Z > s.X ? 2 : 0;
        /// <summary>A box with a small bevel, which is what catches the light.</summary>
        void Board(V3 c, V3 s, double tone, double off, double bevel)
        {
            V3 h = s * 0.5; double b = Math.Min(bevel, Math.Min(h.X, Math.Min(h.Y, h.Z)) * 0.6); int grain = Longest(s);
            void Quad(V3 p, V3 q, V3 r, V3 t, V3 n) { n = n.Unit; Tri(c + p, c + q, c + r, n, tone, grain, off); Tri(c + p, c + r, c + t, n, tone, grain, off); }
            for (int a = 0; a < 3; a++)
            {
                int u = (a + 1) % 3, v = (a + 2) % 3; V3 At(double x, double y, double z) => Axis(a, x) + Axis(u, y) + Axis(v, z); double hu = h[u] - b, hv = h[v] - b;
                foreach (int q in new[] { -1, 1 })
                {
                    Quad(At(q * h[a], -hu, -hv), At(q * h[a], hu, -hv), At(q * h[a], hu, hv), At(q * h[a], -hu, hv), Axis(a, q));
                    foreach (int r in new[] { -1, 1 }) Quad(At(q * h[a], r * hu, -hv), At(q * h[a], r * hu, hv), At(q * (h[a] - b), r * h[u], hv), At(q * (h[a] - b), r * h[u], -hv), Axis(a, q) + Axis(u, r));
                }
            }
        }
        void Crate(V3 s)
        {
            double w = Math.Min(s.X, Math.Min(s.Y, s.Z)), rail = w * 0.13, thick = Math.Max(0.012, w * 0.035); int k = 0;
            void Put(V3 c, V3 z) { k++; Board(c, z, 0.8 + 0.22 * (k * 73 % 17 / 17.0), k * 0.61 % 7, 0.004); }
            for (int a = 0; a < 3; a++)
            {
                int u = (a + 1) % 3, v = (a + 2) % 3, run = a == 1 ? 0 : u == 1 ? v : u, across = run == u ? v : u, n = Math.Max(3, (int)Math.Round((s[across] - 2 * rail) / 0.11)); double wide = (s[across] - rail) / n;
                foreach (int q in new[] { -1, 1 })
                {
                    for (int j = 0; j < n; j++) Put(Axis(a, q * (s[a] / 2 - thick * 1.5)) + Axis(across, (j - (n - 1) / 2.0) * wide), Axis(a, thick) + Axis(run, s[run] - rail) + Axis(across, wide - 0.004));
                    // The frame around the boards.
                    foreach (var (x, y, full) in new[] { (run, across, true), (across, run, false) }) foreach (int e in new[] { -1, 1 }) Put(Axis(a, q * (s[a] / 2 - thick / 2)) + Axis(y, e * (s[y] / 2 - rail / 2)), Axis(a, thick) + Axis(x, s[x] - (full ? 0 : 2 * rail)) + Axis(y, rail));
                }
            }
        }
        /// <summary>Turns an outline of (radius, height), from bottom to top, around y.</summary>
        void Lathe((double r, double y)[] line, int around, bool smooth, bool hoops, double radius, double half)
        {
            for (int k = 0; k + 1 < line.Length; k++)
            {
                var (r0, y0) = line[k]; var (r1, y1) = line[k + 1]; double nr = y1 - y0, ny = r0 - r1, l = Math.Sqrt(nr * nr + ny * ny);
                if (l < 1e-9) continue;
                (double, double) N(int j) { if (!smooth || j <= 0 || j >= line.Length - 1) return (nr / l, ny / l); double a = line[j + 1].y - line[j - 1].y, b = line[j - 1].r - line[j + 1].r, m = Math.Sqrt(a * a + b * b); return m < 1e-9 ? (nr / l, ny / l) : (a / m, b / m); }
                var n0 = N(k); var n1 = N(k + 1);
                for (int i = 0; i < around; i++)
                {
                    double a = i * 2 * Math.PI / around, b = (i + 1) * 2 * Math.PI / around;
                    void P(double t, (double r, double y) q, (double r, double y) n)
                    {
                        double y = Math.Abs(q.y / half), dark = hoops && (y > 0.52 && y < 0.62 || y > 0.84 && y < 0.94) && q.r > radius * 0.8 ? 0.2 : 1;
                        Corner(new V3(q.r * Math.Cos(t), q.y, q.r * Math.Sin(t)), new V3(n.r * Math.Cos(t), n.y, n.r * Math.Sin(t)).Unit, q.y, t * radius, dark < 1 ? (0.2, 0.25, 0.36) : (1, 1, 1));
                    }
                    P(a, line[k], n0); P(a, line[k + 1], n1); P(b, line[k + 1], n1); P(a, line[k], n0); P(b, line[k + 1], n1); P(b, line[k], n0);
                }
            }
        }
        public static Mesh3 Of(Thing t)
        {
            var m = new Mesh3(); V3 s = t.Size; double r = s.X / 2, h = s.Y / 2; string kind = Looks.Kind(t.Material.Name);
            if (t.Piece != null)
            {
                int grain = Longest(t.Whole); V3 c = t.Piece.Centre, half = t.Whole * 0.5;
                foreach (var f in t.Piece.Faces)
                {
                    V3 n = default; for (int i = 1; i + 1 < f.Length; i++) n += V3.Cross(f[i] - f[0], f[i + 1] - f[0]);
                    if (n.Length < 1e-9) continue;
                    n = n.Unit; if (V3.Dot(n, f[0]) < 0) n = -n;
                    // Broken faces are darker than the old outside.
                    bool old = false; for (int a = 0; a < 3; a++) old |= Math.Abs(Math.Abs(f[0][a] + c[a]) - half[a]) < 1e-4 && Math.Abs(n[a]) > 0.99;
                    for (int i = 1; i + 1 < f.Length; i++) m.Tri(f[0] + c, f[i] + c, f[i + 1] + c, n, old ? 1 : 0.86, grain, 0, c);
                }
            }
            else if (t.Shape == Shape.Ball) m.Lathe(Enumerable.Range(0, 21).Select(i => (Math.Max(1e-5, r * Math.Sin(Math.PI * i / 20)), -r * Math.Cos(Math.PI * i / 20))).ToArray(), 32, true, false, r, r);
            else if (t.Shape == Shape.Cylinder)
            {
                bool wood = kind == "wood", hollow = t.Fill < 0.6 && (wood || kind == "metal" || kind == "rust" || kind == "plastic");
                (double r, double y)[] side = !hollow ? new[] { (r, -h), (r, h) } : wood ? Enumerable.Range(0, 61).Select(i => { double y = -1 + i / 30.0; return (r * (0.84 + 0.16 * (1 - y * y)), y * h); }).ToArray()
                    : new[] { (0.955, -1), (1, -1), (1, -0.97), (0.955, -0.96), (0.955, -0.38), (1, -0.355), (1, -0.32), (0.955, -0.295), (0.955, 0.295), (1, 0.32), (1, 0.355), (0.955, 0.38), (0.955, 0.96), (1, 0.97), (1, 1), (0.955, 1.0) }.Select(p => (p.Item1 * r, p.Item2 * h)).ToArray();
                double rim = side[0].r * (hollow ? 0.95 : 1), lid = hollow ? 0.94 : 1;
                m.Lathe(side, 40, hollow && wood, wood && hollow, r, h);
                m.Lathe(new[] { (1e-5, -h * lid), (rim, -h * lid), (rim, -h), side[0] }, 40, false, false, r, h); m.Lathe(new[] { side[side.Length - 1], (rim, h), (rim, h * lid), (1e-5, h * lid) }, 40, false, false, r, h);
            }
            else if (kind == "wood" && t.Fill < 0.6) m.Crate(s);
            else m.Board(default, s, 1, 0, kind == "glass" ? 0.0005 : Math.Min(0.006, Math.Min(s.X, Math.Min(s.Y, s.Z)) * 0.08));
            return m;
        }
    }

    public static class Looks
    {
        public static string Kind(string material)
        {
            switch (material)
            {
                case "Wood": case "WoodPlanks": return "wood"; case "Glass": return "glass"; case "Ice": case "Glacier": return "ice"; case "Brick": return "brick";
                case "Metal": case "DiamondPlate": case "Aluminum": case "Foil": return "metal"; case "CorrodedMetal": return "rust"; case "Cardboard": case "Cork": return "card"; case "Rubber": return "rubber";
                case "Plastic": case "SmoothPlastic": return "plastic"; case "Ceramic": return "ceramic"; case "Fabric": case "Foam": return "cloth"; default: return "stone";
            }
        }
        public static Paint Of(Thing t)
        {
            Paint P(int rgb, double metal, double rough, string sheet = null, double alpha = 1) => new Paint { R = (rgb >> 16) / 255.0, G = (rgb >> 8 & 255) / 255.0, B = (rgb & 255) / 255.0, Metal = metal, Rough = rough, Sheet = sheet, Alpha = alpha };
            switch (Kind(t.Material.Name))
            {
                case "wood": return P(0xc39a66, 0, 0.78, "wood"); case "glass": return P(0xcfe3df, 0, 0.03, null, 0.26); case "ice": return P(0xdcecf2, 0, 0.16, null, 0.72);
                case "brick": return Math.Max(t.Whole.X, Math.Max(t.Whole.Y, t.Whole.Z)) > 0.6 ? P(0xffffff, 0, 0.94, "wall") : P(0xa4553c, 0, 0.94, "brick");
                case "metal": return P(0x8d9296, 0.85, 0.38, "metal"); case "rust": return P(0x8a5a3c, 0.35, 0.7, "rust"); case "card": return P(0xb98f5f, 0, 0.94, "card"); case "rubber": return P(0x1f2022, 0, 0.85);
                case "plastic": return P(0xc8cbc9, 0, 0.35); case "ceramic": return P(0xebe8e0, 0, 0.12); case "cloth": return P(0xa39c8c, 0, 0.94); default: return P(0xa8a59d, 0, 0.94, "stone");
            }
        }
        public const int Side = 512;
        /// <summary>A texture that repeats, Side x Side pixels of red, green and blue.</summary>
        public static byte[] Sheet(string name)
        {
            const int N = Side; var c = new float[N * N * 3]; uint state = 11; double Rnd(double a = 0, double b = 1) { state = (uint)((ulong)state * 16807 % 2147483647); return a + (state - 1) / 2147483646.0 * (b - a); }
            void Fill(int rgb) { for (int i = 0; i < c.Length; i += 3) { c[i] = rgb >> 16; c[i + 1] = rgb >> 8 & 255; c[i + 2] = rgb & 255; } }
            void Dot(int x, int y, double r, double g, double b, double a) { int i = ((y % N + N) % N * N + (x % N + N) % N) * 3; c[i] += (float)((r - c[i]) * a); c[i + 1] += (float)((g - c[i + 1]) * a); c[i + 2] += (float)((b - c[i + 2]) * a); }
            void Speck(int n, double lo, double hi, double size, double a) { for (int i = 0; i < n; i++) { double v = Rnd(lo, hi), q = Rnd(0.08, a); int x = (int)Rnd(0, N), y = (int)Rnd(0, N), w = Math.Max(1, (int)Rnd(0.7, size)), h = Math.Max(1, (int)Rnd(0.7, size)); for (int j = 0; j < h; j++) for (int k = 0; k < w; k++) Dot(x + k, y + j, v, v, v, q); } }
            void Blot(double x, double y, double rx, double ry, double r, double g, double b, double a) { for (int j = (int)-ry; j <= ry; j++) for (int i = (int)-rx; i <= rx; i++) { double d = Math.Sqrt(i * i / (rx * rx) + j * j / (ry * ry)); if (d < 1) Dot((int)x + i, (int)y + j, r, g, b, a * (1 - d)); } }
            switch (name)
            {
                case "wood":
                    Fill(0xe6e0d6);
                    var knots = Enumerable.Range(0, 4).Select(_ => (x: Rnd(0, N), y: Rnd(0, N), r: Rnd(8, 16))).ToArray();
                    for (double y = 0; y < N; y += 1.3)
                    {
                        double pick = Rnd(), p = Rnd(0, 6.283), a = pick > 0.86 ? Rnd(0.3, 0.6) : Rnd(0.05, 0.3); var (r, g, b) = pick > 0.86 ? (86, 58, 32) : pick > 0.5 ? (120, 88, 56) : (255, 250, 240);
                        for (int x = 0; x < N; x++)
                        {
                            double q = y + 3 * Math.Sin(x * 2 * Math.PI / N) + 1.4 * Math.Sin(x * 4 * Math.PI / N + p);
                            foreach (var k in knots) { double d = Math.Sqrt(Math.Pow((x - k.x) / 2.6, 2) + Math.Pow(y - k.y, 2)); if (d < k.r * 3) q += (y > k.y ? 1 : -1) * (k.r * 3 - d) / 3.2; }
                            int top = (int)Math.Floor(q); double part = q - top; Dot(x, top, r, g, b, a * (1 - part)); Dot(x, top + 1, r, g, b, a * part);
                        }
                    }
                    foreach (var k in knots) { Blot(k.x, k.y, k.r * 1.5, k.r, 110, 72, 42, 0.9); Blot(k.x, k.y, k.r * 0.8, k.r * 0.5, 64, 38, 20, 1); }
                    break;
                case "brick": Fill(0xdcd6d2); Speck(16000, 90, 255, 4, 0.3); Speck(260, 40, 90, 7, 0.6); break;
                case "wall":
                    // Four bricks of 25 cm to a metre, and twelve rows of 8.3 cm: v runs twice as fast as u.
                    Fill(0xc9c3b8);
                    for (int row = 0; row < 6; row++) for (int i = 0; i < 4; i++) { double v = Rnd(0.72, 1.02); int x0 = i * 128 + row % 2 * 64 + 3, y0 = row * N / 6 + 5, y1 = (row + 1) * N / 6 - 5; for (int y = y0; y < y1; y++) for (int x = x0; x < x0 + 122; x++) Dot(x, y, 176 * v, 94 * v, 70 * v, 1); }
                    Speck(20000, 40, 235, 3, 0.28); break;
                case "metal": Fill(0xd6d6d6); for (int i = 0; i < 900; i++) { double v = Rnd(150, 255); int x = (int)Rnd(0, N), y = (int)Rnd(0, N), w = (int)Rnd(20, 160); for (int k = 0; k < w; k++) Dot(x + k, y, v, v, v, 0.16); } Speck(500, 90, 160, 3, 0.4); break;
                case "rust": Fill(0xd8c8bc); for (int i = 0; i < 130; i++) { double r = Rnd(12, 70); Blot(Rnd(0, N), Rnd(0, N), r, r, Rnd(90, 170), Rnd(50, 80), 30, 0.5); } Speck(14000, 50, 220, 3, 0.3); break;
                case "card": Fill(0xe4dfd6); for (int y = 0; y < N; y += 8) for (int j = 0; j < 3; j++) for (int x = 0; x < N; x++) Dot(x, y + j, 120, 90, 60, 0.1); Speck(9000, 90, 250, 3, 0.22); break;
                default: Fill(0xdedcd8); Speck(26000, 90, 255, 3.2, 0.32); Speck(160, 50, 110, 5, 0.6); break;
            }
            var o = new byte[c.Length]; for (int i = 0; i < o.Length; i++) o[i] = (byte)Math.Max(0, Math.Min(255, c[i]));
            return o;
        }
    }
}
