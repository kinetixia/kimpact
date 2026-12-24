// What things are made of, when they break, into which pieces, and what a blast does.
using System;
using System.Collections.Generic;
using System.Linq;

namespace Kimpact
{
    public enum Shape { Box, Ball, Cylinder }
    public enum Style { None, Glass, Stone, Wood }
    /// <summary>One piece of a broken thing. Faces are around Centre, in the axes of the thing. Turn: angle around y of a wall of a round hollow thing.</summary>
    public sealed class Piece { public V3 Centre, Size; public V3[][] Faces; public double Volume, Turn; }

    public sealed class Material
    {
        // kg/m3, friction, bounce, stiffness in GPa, strength in MPa when bent and when crushed. Handbook values, rounded.
        public string Name; public double Density, Friction, Bounce, Stiff, Bend, Crush; public Style Style;
        static Material S(double density, double friction, double bounce, double stiff, double bend = 0, double crush = 0, Style style = Style.None) => new Material { Density = density, Friction = friction, Bounce = bounce, Stiff = stiff, Bend = bend * bend * 1000 / 18 / stiff, Crush = crush * crush * 1000 / 2 / stiff, Style = style };
        static readonly Dictionary<string, Material> all = Fill();
        static Dictionary<string, Material> Fill()
        {
            var d = new Dictionary<string, Material>();
            void Put(string names, Func<Material> m) { foreach (var n in names.Split(' ')) { var x = m(); x.Name = n; d[n] = x; } }
            Put("Wood WoodPlanks", () => S(600, 0.45, 0.3, 10, 70, 40, Style.Wood)); Put("Metal DiamondPlate", () => S(7850, 0.45, 0.3, 200)); Put("CorrodedMetal", () => S(7850, 0.6, 0.25, 200)); Put("Aluminum", () => S(2700, 0.45, 0.3, 70)); Put("Foil", () => S(2700, 0.4, 0.2, 70));
            Put("Concrete Limestone Sandstone Pavement", () => S(2400, 0.65, 0.12, 30, 5, 40, Style.Stone)); Put("Asphalt", () => S(2350, 0.7, 0.12, 5)); Put("Brick", () => S(1900, 0.65, 0.12, 15, 5, 40, Style.Stone)); Put("Cobblestone Granite Slate Marble Rock Basalt Pebble", () => S(2700, 0.62, 0.15, 50, 12, 90, Style.Stone));
            Put("Glass", () => S(2500, 0.4, 0.25, 70, 45, 200, Style.Glass)); Put("Ceramic", () => S(2300, 0.45, 0.2, 70, 60, 200, Style.Glass)); Put("Ice Glacier", () => S(917, 0.05, 0.1, 9, 1.5, 8, Style.Glass)); Put("Plaster", () => S(1000, 0.55, 0.08, 4, 3, 6, Style.Stone));
            Put("Plastic", () => S(950, 0.35, 0.4, 1.5)); Put("SmoothPlastic", () => S(950, 0.32, 0.4, 1.5)); Put("Rubber", () => S(1150, 0.9, 0.75, 0.02)); Put("Fabric", () => S(250, 0.6, 0.05, 0.01)); Put("Cardboard", () => S(130, 0.42, 0.08, 0.05)); Put("Cork", () => S(200, 0.55, 0.4, 0.03)); Put("Foam", () => S(30, 0.55, 0.3, 0.01));
            Put("Ground Mud Grass LeafyGrass Sand Salt", () => S(1600, 0.7, 0.05, 0.05)); Put("Snow", () => S(300, 0.15, 0.02, 0.01)); Put("Flesh", () => S(985, 0.6, 0, 0.5));
            return d;
        }
        /// <summary>By name. Unknown names count as concrete.</summary>
        public static Material Of(string name) => name != null && all.TryGetValue(name, out var m) ? m : all["Concrete"];
        public static IEnumerable<string> Names => all.Keys;

        /// <summary>Joules that a thing takes before it comes apart. Thin things bend and snap, thick ones have to be crushed. A crate or a bottle, with fill below 0.6, gives way at its walls and joints.</summary>
        public double Toughness(Shape shape, V3 s, double fill = 1)
        {
            if (Style == Style.None) return double.PositiveInfinity;
            double v = Matter.Volume(shape, s) * fill;
            return fill < 0.6 ? v * (Bend / 4 + Crush / 50) : v * (Bend + Crush * Math.Min(s.X, Math.Min(s.Y, s.Z)) / Math.Max(s.X, Math.Max(s.Y, s.Z)));
        }
        /// <summary>How much of a blow goes into this when it meets `other`. The softer one takes more.</summary>
        public double Share(Material other) { double a = Math.Pow(Stiff, 0.25), b = Math.Pow(other.Stiff, 0.25); return b / (a + b); }
    }

    public static class Matter
    {
        const double Inf = double.PositiveInfinity;
        /// <summary>Outer volume in cubic metres. A cylinder stands upright.</summary>
        public static double Volume(Shape shape, V3 s) => s.X * s.Y * s.Z * Math.PI / (shape == Shape.Ball ? 6 : shape == Shape.Cylinder ? 4 : Math.PI);
        /// <summary>Joules of a blow between two masses at a closing speed. Infinity for something that stands fast.</summary>
        public static double Energy(double a, double b, double speed) => 0.5 * (b == Inf ? a : a == Inf ? b : a * b / (a + b)) * speed * speed;
        static double Risk(double mid, double wide, double x) => Math.Max(0, 1 / (1 + Math.Exp((mid - x) / wide)) - 1 / (1 + Math.Exp(mid / wide)));
        /// <summary>A thing hits a person.</summary>
        public static Harm Blow(Material m, double mass, double speed)
        {
            double e = Energy(mass, 75, speed) * Material.Of("Flesh").Share(m), severe = Risk(150, 40, e), death = Risk(400, 90, e);
            return new Harm { Damage = Injury.Damage(death, severe), Stunned = severe * 5, Down = severe > 0.3, Death = death };
        }
        /// <summary>The pressure wave of an explosion of `kg` kilograms of TNT. Kinney and Graham, Explosive Shocks in Air. Pascals, seconds, and pascal seconds on a surface that faces it.</summary>
        public static (double pressure, double time, double impulse) Blast(double kg, double distance)
        {
            const double P0 = 101325; double w = Math.Pow(kg, 1.0 / 3), z = Math.Max(distance / w, 0.15); double Q(double x) => x * x;
            double p = P0 * 808 * (1 + Q(z / 4.5)) / Math.Sqrt((1 + Q(z / 0.048)) * (1 + Q(z / 0.32)) * (1 + Q(z / 1.35)));
            double t = 0.98 * w * (1 + Math.Pow(z / 0.54, 10)) / ((1 + Math.Pow(z / 0.02, 3)) * (1 + Math.Pow(z / 0.74, 6)) * Math.Sqrt(1 + Q(z / 6.9)));
            return (p, t, 0.37 * p * t * Math.Min(2.5, (8 * p + 14 * P0) / (p + 7 * P0)));
        }
        /// <summary>What the pressure alone does to a person.</summary>
        public static Harm BlastHarm(double pressure)
        {
            double death = Risk(600, 100, pressure / 1000), severe = Risk(250, 50, pressure / 1000);
            return new Harm { Damage = Injury.Damage(death, severe), Stunned = M.Clamp(pressure / 60e3, 0, 6), Down = pressure > 40e3, Death = death };
        }
        /// <summary>Square metres that a thing turns towards a direction.</summary>
        public static double Facing(Shape shape, V3 s, in Frame b, V3 dir)
        {
            if (shape == Shape.Ball) return Math.PI * s.X * s.X / 4;
            V3 d = b.In(dir);
            return s.Y * s.Z * Math.Abs(d.X) + (shape == Shape.Cylinder ? Math.PI / 4 : 1) * s.X * s.Z * Math.Abs(d.Y) + s.X * s.Y * Math.Abs(d.Z);
        }
        public static double Rough(Shape s) => s == Shape.Ball ? 0.47 : s == Shape.Cylinder ? 0.9 : 1.05;

        // Breaking: the body is cut into the cells around random points, as cracks do.
        static List<V3[]> Block(V3 lo, V3 hi)
        {
            V3 P(int x, int y, int z) => new V3(x == 1 ? hi.X : lo.X, y == 1 ? hi.Y : lo.Y, z == 1 ? hi.Z : lo.Z);
            return new List<V3[]> { new[] { P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0) }, new[] { P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1) }, new[] { P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1) }, new[] { P(0, 1, 0), P(0, 1, 1), P(1, 1, 1), P(1, 1, 0) }, new[] { P(0, 0, 0), P(0, 1, 0), P(1, 1, 0), P(1, 0, 0) }, new[] { P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1) } };
        }
        // rings: height and radius from bottom to top, both as a share of half the size.
        static List<V3[]> Round(V3 s, params double[] rings)
        {
            const int N = 12; int n = rings.Length / 2;
            V3 At(int k, int i) => new V3(s.X / 2 * rings[k * 2 + 1] * Math.Cos(i * 2 * Math.PI / N), s.Y / 2 * rings[k * 2], s.Z / 2 * rings[k * 2 + 1] * Math.Sin(i * 2 * Math.PI / N));
            var faces = new List<V3[]>();
            for (int k = 0; k + 1 < n; k++) for (int i = 0; i < N; i++) faces.Add(new[] { At(k, i), At(k + 1, i), At(k + 1, i + 1), At(k, i + 1) });
            faces.Add(Enumerable.Range(0, N).Select(i => At(0, i)).ToArray()); faces.Add(Enumerable.Range(0, N).Select(i => At(n - 1, N - i)).ToArray());
            return faces;
        }
        /// <summary>Keeps the part of a convex body where dot(n, p) is below d.</summary>
        static List<V3[]> Cut(List<V3[]> faces, V3 n, double d)
        {
            var kept = new List<V3[]>(); var rim = new List<V3>(); var g = new List<V3>(); bool touched = false;
            foreach (var f in faces)
            {
                g.Clear();
                for (int i = 0; i < f.Length; i++)
                {
                    V3 a = f[i], b = f[(i + 1) % f.Length]; double da = V3.Dot(n, a) - d, db = V3.Dot(n, b) - d;
                    if (da <= 0) g.Add(a); else touched = true;
                    if (da <= 0 != db <= 0) { V3 p = a + (b - a) * (da / (da - db)); g.Add(p); rim.Add(p); }
                }
                if (g.Count > 2) kept.Add(g.ToArray());
            }
            if (!touched) return faces;
            if (rim.Count > 2 && kept.Count > 0)
            {
                V3 c = default; foreach (var p in rim) c += p; c /= rim.Count;
                V3 u = V3.Cross(n, Math.Abs(n.X) < 0.8 * n.Length ? new V3(1) : new V3(0, 1)).Unit, w = V3.Cross(n, u).Unit;
                var list = rim.OrderBy(p => Math.Atan2(V3.Dot(p - c, w), V3.Dot(p - c, u))).ToArray();
                var cap = list.Where((p, i) => (p - list[(i + list.Length - 1) % list.Length]).Length > 1e-6).ToArray();
                if (cap.Length > 2) kept.Add(cap);
            }
            return kept;
        }
        struct Start { public List<V3[]> Faces; public V3 Half, Mid; public double A; }
        /// <summary>Pieces of a broken thing, in its own axes. at: where it was hit. force: joules of the blow as a share of its toughness.</summary>
        public static List<Piece> Shatter(Material m, Shape shape, V3 s, double fill = 1, V3 at = default, double force = 1, int seed = 1)
        {
            var (least, most, grain, close) = m.Style == Style.Glass ? (8.0, 22.0, 1.0, 1.0) : m.Style == Style.Wood ? (2, 6, 0.18, 0.5) : (3, 9, 1, 0.5);
            long state = Math.Abs((long)seed) % 2147483646 + 1; double Random() { state = state * 16807 % 2147483647; return (state - 1) / 2147483646.0; }
            V3 h = s * 0.5; var starts = new List<Start>(); bool hollow = fill < 0.6 && shape != Shape.Ball;
            if (!hollow) starts.Add(new Start { Faces = shape == Shape.Ball ? Round(s, -0.95, 0.31, -0.7, 0.71, -0.26, 0.966, 0.26, 0.966, 0.7, 0.71, 0.95, 0.31) : shape == Shape.Cylinder ? Round(s, -1, 1, 1, 1) : Block(-h, h), Half = h });
            else
            {
                double wall = Math.Min(s.X, Math.Min(s.Y, s.Z)) / 2 * (1 - Math.Pow(1 - fill, 1.0 / 3));
                void Slab(V3 lo, V3 hi, double a = 0)
                {
                    V3 c = (lo + hi) * 0.5; double k = Math.Cos(a), q = Math.Sin(a); V3 T(V3 p) => new V3(p.X * k + p.Z * q, p.Y, p.Z * k - p.X * q);
                    starts.Add(new Start { Faces = Block(lo, hi).Select(f => f.Select(T).ToArray()).ToList(), Half = (hi - lo) * 0.5, A = a, Mid = T(c) });
                }
                if (shape == Shape.Cylinder)
                {
                    const double lid = 0.7; const int N = 10; double half = h.X * Math.Tan(Math.PI / N);
                    Slab(new V3(-h.X * lid, -h.Y, -h.Z * lid), new V3(h.X * lid, -h.Y + wall, h.Z * lid)); Slab(new V3(-h.X * lid, h.Y - wall, -h.Z * lid), new V3(h.X * lid, h.Y, h.Z * lid));
                    for (int i = 0; i < N; i++) Slab(new V3(-half, -h.Y, h.Z - wall), new V3(half, h.Y, h.Z), i * 2 * Math.PI / N);
                }
                else
                {
                    double y = h.Y - wall;
                    Slab(-h, new V3(h.X, -h.Y + wall, h.Z)); Slab(new V3(-h.X, h.Y - wall, -h.Z), h); Slab(new V3(-h.X, -y, -h.Z), new V3(h.X, y, -h.Z + wall));
                    Slab(new V3(-h.X, -y, h.Z - wall), new V3(h.X, y, h.Z)); Slab(new V3(-h.X, -y, -h.Z + wall), new V3(-h.X + wall, y, h.Z - wall)); Slab(new V3(h.X - wall, -y, -h.Z + wall), new V3(h.X, y, h.Z - wall));
                }
            }
            var pieces = new List<Piece>();
            foreach (var st in starts)
            {
                V3 half = st.Half, mid = st.Mid, rel = at - mid; double a = st.A, k = Math.Cos(a), q = Math.Sin(a), big = Math.Max(half.X, Math.Max(half.Y, half.Z)), more = Math.Pow(M.Clamp(big * 2 / 0.5, 1, 8), 0.6);
                int n = hollow ? big < 0.2 ? 2 : m.Style == Style.Wood ? 3 : 4 : (int)Math.Floor(M.Clamp((least + 2 * Math.Sqrt(Math.Max(0, force))) * more, least, most * more));
                V3 hit = new V3(M.Clamp(rel.X * k - rel.Z * q, -half.X, half.X), M.Clamp(rel.Y, -half.Y, half.Y), M.Clamp(rel.X * q + rel.Z * k, -half.Z, half.Z));
                // Wood splits along its longest side.
                V3 g = new V3(half.X == big ? grain : 1, half.Y == big && half.X != big ? grain : 1, half.Z == big && half.X != big && half.Y != big ? grain : 1);
                var seeds = new V3[n];
                for (int i = 0; i < n; i++)
                {
                    double rx = Random(), ry = Random(), rz = Random(); V3 p = new V3((rx * 2 - 1) * half.X, (ry * 2 - 1) * half.Y, (rz * 2 - 1) * half.Z); double pull = Random();
                    if (Random() < close) p = hit + (p - hit) * Math.Sqrt(pull);
                    // Thin things break right through.
                    if (half.X < big * 0.12) p.X = 0; if (half.Y < big * 0.12) p.Y = 0; if (half.Z < big * 0.12) p.Z = 0;
                    seeds[i] = p;
                }
                for (int i = 0; i < n; i++)
                {
                    V3 p = seeds[i]; var body = st.Faces;
                    for (int j = 0; j < n && body.Count > 3; j++)
                    {
                        if (j == i) continue;
                        V3 o = seeds[j], l = new V3((o.X - p.X) * g.X, (o.Y - p.Y) * g.Y, (o.Z - p.Z) * g.Z), w = new V3(l.X * k + l.Z * q, l.Y, l.Z * k - l.X * q);
                        double d = (o.X * o.X * g.X + o.Y * o.Y * g.Y + o.Z * o.Z * g.Z - p.X * p.X * g.X - p.Y * p.Y * g.Y - p.Z * p.Z * g.Z) / 2;
                        if (w.Length > 1e-9) body = Cut(body, w, d + V3.Dot(w, mid));
                    }
                    if (body.Count < 4) continue;
                    V3 o0 = body[0][0], c = default; double volume = 0;
                    foreach (var f in body) for (int e = 1; e + 1 < f.Length; e++) { V3 x = f[0] - o0, y = f[e] - o0, z = f[e + 1] - o0; double t = Math.Abs(V3.Dot(x, V3.Cross(y, z))) / 6; volume += t; c += (x + y + z) * (t / 4); }
                    if (volume < 1e-9) continue;
                    V3 centre = o0 + c / volume, lo = new V3(Inf, Inf, Inf), hi = new V3(-Inf, -Inf, -Inf);
                    var local = body.Select(f => f.Select(r => r - centre).ToArray()).ToArray();
                    foreach (var f in local) foreach (var e in f) { double x = e.X * k - e.Z * q, z = e.X * q + e.Z * k; lo = new V3(Math.Min(lo.X, x), Math.Min(lo.Y, e.Y), Math.Min(lo.Z, z)); hi = new V3(Math.Max(hi.X, x), Math.Max(hi.Y, e.Y), Math.Max(hi.Z, z)); }
                    pieces.Add(new Piece { Centre = centre, Faces = local, Volume = volume, Size = hi - lo, Turn = a });
                }
            }
            return pieces;
        }
    }
}
