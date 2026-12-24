// Crumple zones as real forces. The solver of a game stops a car within one step, which is why
// crashes there feel like hitting a wall with a brick. Here only the passenger cell is solid. In
// front of it, columns measure how deep an obstacle has come in and push back like folding steel.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace Kimpact
{
    public struct ZoneSpec { public double Depth, Base, Rate; }
    public sealed class CrushSpec { public double Width, Height, Nose, Tail, Low, High, Lip, CellUp; public ZoneSpec Front, Rear, Side; }
    public sealed class Column { public V3 At; public double Across, Up, Share, Peak, Bent, Force; }
    public sealed class Zone { public string Name; public V3 Axis, Side; public double Face, Depth, Base, Rate; public Column[] Columns; }

    /// <summary>What a car runs into.</summary>
    public sealed class Obstacle
    {
        public V3 Velocity, Moved, Impulse; public double Mass = double.PositiveInfinity, Strength, Force; public bool Broken, Pushed;
        /// <summary>For another car: its crumple zone.</summary>
        public Zone Zone;
        public V3 Points; public int Count; public object Key; public IBody Body; public Car Car; public Thing Thing;
    }
    public sealed class CrushHit { public int Zone, Column; public V3 Point, Normal; public Obstacle Body; public double Theirs; }

    public sealed class Crush
    {
        const double Back = 0.008, Spread = 1.1;
        public Zone[] Zones; public V3 Cell, Middle; public double Hardest, Worst;

        static Zone Make(string name, V3 axis, V3 side, double face, ZoneSpec z, double width, double[][] spots)
        {
            double sum = spots.Sum(s => s[2]);
            return new Zone { Name = name, Axis = axis, Side = side, Face = face, Depth = z.Depth, Base = z.Base, Rate = z.Rate, Columns = spots.Select(s => new Column { At = axis * face + side * (s[0] * width) + new V3(0, s[1], 0), Across = s[0] * width, Up = s[1], Share = s[2] / sum }).ToArray() };
        }
        public Crush(CrushSpec k)
        {
            V3 x = new V3(1), y = new V3(0, 1), z = new V3(0, 0, 1);
            var face = new[] { -0.42, -0.21, 0, 0.21, 0.42 }.SelectMany(a => new[] { new[] { a, k.Low, 0.75 }, new[] { a, k.High, 0.25 } }).ToArray();
            var flank = new[] { -0.4, -0.13, 0.13, 0.4 }.SelectMany(a => new[] { new[] { a, k.Low, 0.6 }, new[] { a, k.High, 0.4 } }).ToArray();
            double half = k.Width / 2 - k.Side.Depth, front = k.Nose - k.Front.Depth, rear = k.Tail - k.Rear.Depth;
            Zones = new[] { Make("front", -z, x, front, k.Front, k.Width, face), Make("rear", z, x, rear, k.Rear, k.Width, face), Make("right", x, z, half, k.Side, front + rear, flank), Make("left", -x, z, half, k.Side, front + rear, flank) };
            V3 mid = z * ((rear - front) / 2);
            foreach (var q in Zones.Skip(2)) foreach (var c in q.Columns) c.At += mid;
            Cell = new V3(half * 2, k.Height * 0.62, front + rear); Middle = mid + y * k.CellUp;
        }
        static double Press(Zone z, Column c, double deep)
        {
            c.Peak = Math.Max(c.Peak, deep);
            double d = c.Peak, most = z.Base * Math.Min(1, d / 0.02) + z.Rate * d + Math.Max(0, d - z.Depth * 0.85) * z.Rate * 10;
            c.Bent = M.Clamp(d - Back, c.Bent, z.Depth);
            return c.Share * most * Math.Max(0, 1 - (d - deep) / Back);
        }
        static double Mine(Zone z, Obstacle o, double way) => o.Zone == null ? way : M.Clamp((way * o.Zone.Rate + o.Zone.Base - z.Base) / (z.Rate + o.Zone.Rate), 0, way);

        struct Way { public double Deep; public CrushHit Hit; }
        readonly Dictionary<int, Way>[] ways = { new Dictionary<int, Way>(), new Dictionary<int, Way>(), new Dictionary<int, Way>(), new Dictionary<int, Way>() };
        readonly HashSet<Obstacle> met = new HashSet<Obstacle>();
        public void Step(List<CrushHit> hits, in Frame b, double dt, ref V3 force, ref V3 torque)
        {
            foreach (var w in ways) w.Clear();
            foreach (var h in hits)
            {
                var o = h.Body;
                if (o.Broken) continue;
                var q = Zones[h.Zone]; V3 a = b.Out(q.Axis), from = b.P + b.Out(q.Columns[h.Column].At); double facing = V3.Dot(a, h.Normal);
                if (facing > -0.2) continue;
                double free = V3.Dot(h.Point + o.Moved - from, h.Normal) / facing, deep = q.Depth + (o.Zone?.Depth ?? 0) - free;
                if (deep > 0) { double own = Mine(q, o, deep); h.Theirs = Math.Max(h.Theirs, deep - own); ways[h.Zone][h.Column] = new Way { Deep = own, Hit = h }; }
            }
            Hardest = 0;
            for (int i = 0; i < 4; i++)
            {
                if (ways[i].Count == 0) continue;
                var q = Zones[i]; V3 a = b.Out(q.Axis);
                foreach (var c in q.Columns)
                {
                    double deep = 0; CrushHit hit = null;
                    foreach (var e in ways[i])
                    {
                        double d = e.Value.Deep - Spread * (Math.Abs(q.Columns[e.Key].Across - c.Across) + 0.6 * Math.Abs(q.Columns[e.Key].Up - c.Up));
                        if (d > deep) { deep = d; hit = e.Value.Hit; }
                    }
                    c.Force = 0;
                    if (hit == null) continue;
                    var o = hit.Body; double f = Press(q, c, deep);
                    if (f <= 0) continue;
                    c.Force = f; Hardest += f; o.Force += f;
                    V3 arm = b.Out(c.At) + a * (q.Depth - deep), slide = b.V + V3.Cross(b.W, arm) - o.Velocity;
                    slide -= hit.Normal * V3.Dot(slide, hit.Normal);
                    V3 push = hit.Normal * (f * Math.Max(0.3, -V3.Dot(a, hit.Normal))) - slide * (0.35 * f / (slide.Length + 0.4));
                    force += push; torque += V3.Cross(arm, push);
                    o.Impulse -= push * dt; o.Pushed = true;
                    if (o.Mass < double.PositiveInfinity) o.Velocity -= push * (dt / o.Mass);
                }
            }
            met.Clear();
            foreach (var h in hits) if (met.Add(h.Body))
            {
                var o = h.Body;
                o.Moved += o.Velocity * dt;
                if (o.Strength > 0 && o.Force > o.Strength) o.Broken = true;
                o.Force = 0;
            }
            foreach (var q in Zones) foreach (var c in q.Columns) Worst = Math.Max(Worst, c.Bent);
        }
        /// <summary>The other half of a crash between two cars: `at`, in the axes of this car, was pushed in along `inward`.</summary>
        public void Dent(V3 at, V3 inward, double deep)
        {
            double best = 0.3; Zone zone = null;
            foreach (var q in Zones) { double facing = -V3.Dot(q.Axis, inward); if (facing > best) { best = facing; zone = q; } }
            if (zone == null) return;
            double across = V3.Dot(at, zone.Side);
            foreach (var c in zone.Columns)
            {
                double d = Math.Min(deep - Spread * (Math.Max(0, Math.Abs(across - V3.Dot(c.At, zone.Side)) - 0.15) + 0.6 * Math.Max(0, Math.Abs(at.Y - c.Up) - 0.15)), zone.Depth);
                if (d > c.Peak) { c.Peak = d; c.Bent = Math.Max(c.Bent, d - Back); Worst = Math.Max(Worst, c.Bent); }
            }
        }
        /// <summary>Mean and deepest lasting crush of a zone (0 front, 1 rear, 2 right, 3 left) in metres.</summary>
        public (double mean, double most) Depth(int zone)
        {
            double sum = 0, most = 0;
            foreach (var c in Zones[zone].Columns) { sum += c.Bent * c.Share; most = Math.Max(most, c.Bent); }
            return (sum, most);
        }
        /// <summary>Changes whenever the bodywork bends further.</summary>
        public double Mark { get { double m = 0; foreach (var q in Zones) foreach (var c in q.Columns) m += c.Bent; return m; } }
        /// <summary>The dents as a short text, to save or to send to other players.</summary>
        public string Write() { var t = new StringBuilder(); foreach (var q in Zones) foreach (var c in q.Columns) t.Append(((int)M.Clamp(Math.Floor(c.Bent * 100 + 0.5), 0, 255)).ToString("x2")); return t.ToString(); }
        public bool Read(string text, double most = double.PositiveInfinity)
        {
            var all = Zones.SelectMany(q => q.Columns.Select(c => (q, c))).ToArray();
            if (text == null || text.Length != all.Length * 2 || text.Any(c => "0123456789abcdef".IndexOf(c) < 0)) return false;
            for (int i = 0; i < all.Length; i++) { var (q, c) = all[i]; c.Bent = Math.Max(c.Bent, Math.Min(Convert.ToInt32(text.Substring(i * 2, 2), 16) / 100.0, Math.Min(q.Depth, most))); c.Peak = Math.Max(c.Peak, c.Bent); Worst = Math.Max(Worst, c.Bent); }
            return true;
        }
        /// <summary>How far a point of the bodywork moves. q is relative to the centre of mass, in metres.</summary>
        public V3 Bend(V3 q)
        {
            V3 m = default;
            for (int i = 0; i < 4; i++)
            {
                var k = Zones[i];
                double far = V3.Dot(q, k.Axis) - k.Face;
                if (far <= 0) continue;
                double across = V3.Dot(q, k.Side), sum = 0, weight = 0;
                if (i > 1) across -= Middle.Z;
                foreach (var c in k.Columns)
                {
                    double dx = (across - c.Across) * 2.4, dy = (q.Y - c.Up) * 1.6, near = 1 / (0.03 + dx * dx + dy * dy);
                    near *= near; sum += c.Bent * near; weight += near;
                }
                double dent = sum / weight;
                if (dent < 0.005) continue;
                double part = Math.Min(far / k.Depth, 1), fold = Math.Sin(part * Math.PI), crease = Math.Sin(q.X * 17.3 + q.Y * 9.1) * Math.Cos(q.Z * 14.7 + q.Y * 21.9) * Math.Min(dent * 0.14, 0.05);
                m -= k.Axis * (dent * part);
                if (i < 2) { m.X += Math.Sign(across) * dent * 0.1 * fold * Math.Min(1, Math.Abs(across)); m.Y += Math.Max(0, q.Y - 0.05) * dent * 1.1 * fold; }
                m += new V3(crease, crease, crease);
            }
            return m;
        }
    }
}
