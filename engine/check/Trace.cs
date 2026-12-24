// The same scenes as trace.mjs, in the same order.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Kimpact;

static class Trace
{
    static void Put(string label, params double[] v) => Console.WriteLine(label + "\t" + string.Join("\t", v.Select(x => double.IsInfinity(x) ? "1e99" : x.ToString("R", CultureInfo.InvariantCulture))));
    static double B(bool b) => b ? 1 : 0;
    static void Main()
    {
        foreach (var name in CarCards.Names) foreach (var scene in new[] { "drive", "wet", "wall" })
        {
            var card = CarCards.Of(name); var spec = new CarSpec(card); var s = new CarState(spec); bool wall = scene == "wall"; var ground = Surface.Of(scene == "wet" ? "Grass" : "Asphalt");
            var b = Frame.Of(new V3(0, spec.ComHeight), Quat.Identity); var o = new Occupant { Belted = name != "Sedan", Airbag = card.Airbag }; s.Occupants.Add(o);
            if (wall) { s.SetSpeed(15.5); b.V = new V3(0, 0, -15.5); }
            s.Water = scene == "wet" ? 1.5 : 0;
            var body = new Obstacle(); var hits = new List<CrushHit>();
            for (int i = 0; i < (wall ? 60 : 720); i++)
            {
                double t = i / 60.0; var input = wall ? default : new CarInput { Throttle = t < 6 ? 1 : 0, Brake = t > 8 ? 1 : 0, Steer = t > 4 && t < 8 ? Math.Sin(t * 2) * 0.6 : 0 };
                hits.Clear();
                if (wall) { var z = s.Crush.Zones[0]; for (int j = 0; j < z.Columns.Length; j++) { var f = b.P + b.Out(z.Columns[j].At); if (f.X < 0.2) hits.Add(new CrushHit { Zone = 0, Column = j, Point = new V3(f.X, f.Y, -4), Normal = new V3(0, 0, 1), Body = body }); } }
                var g = s.Feel(b, (from, d) => { double k = -from.Y / d.Y; return k >= 0 && k <= 1 ? new CastHit { Hit = true, T = k * d.Length, Normal = new V3(0, 1), Surface = ground } : default; });
                s.Step(ref b, input, g, hits, 1.0 / 60);
                if (i % 20 == 19) Put($"{name} {scene} {i}", new[] { b.P.X, b.P.Y, b.P.Z, b.V.X, b.V.Y, b.V.Z, b.W.X, b.W.Y, b.W.Z, s.Rpm, s.Gear, s.Steer, s.Temp }.Concat(s.Wheels.Select(w => w.Load)).Concat(s.Wheels.Select(w => w.Spin)).Append(s.Crush.Worst).ToArray());
            }
            var h = Human.Seated(o); var m = s.Crush.Bend(new V3(0.4, 0.1, -spec.Crush.Nose + 0.05)); var dents = s.Crush.Write();
            Put($"{name} {scene} driver", new[] { o.Hic, o.ChestG, o.HeadG, h.Damage, h.Death, m.X, m.Y, m.Z }.Concat(Enumerable.Range(0, dents.Length / 2).Select(i => (double)Convert.ToInt32(dents.Substring(i * 2, 2), 16))).ToArray());
        }
        int seed = 3;
        foreach (var (name, shape, x, y, z, fill) in new[] { ("Glass", Shape.Box, 1, 1, 0.004, 1), ("Wood", Shape.Box, 0.5, 0.5, 0.5, 0.12), ("Brick", Shape.Box, 0.25, 0.065, 0.12, 1), ("Glass", Shape.Cylinder, 0.075, 0.28, 0.075, 0.3), ("Concrete", Shape.Ball, 0.6, 0.6, 0.6, 1), ("Wood", Shape.Cylinder, 0.3, 2, 0.3, 1.0) })
        {
            var m = Material.Of(name); var s = new V3(x, y, z); string label = name + " " + shape.ToString().ToLowerInvariant(); int i = 0;
            Put(label, m.Density, m.Friction, m.Bounce, Matter.Volume(shape, s), m.Toughness(shape, s, fill));
            foreach (var p in Matter.Shatter(m, shape, s, fill, new V3(0.1 * x, 0.2 * y, 0), 3, seed++)) Put($"{label} piece {i++}", p.Centre.X, p.Centre.Y, p.Centre.Z, p.Size.X, p.Size.Y, p.Size.Z, p.Volume, p.Faces.Length);
            var b = Matter.Blow(m, 3, 9); Put(label + " blow", b.Damage, b.Stunned, b.Death, B(b.Down));
        }
        foreach (var d in new[] { 0.5, 2, 5, 12, 40 }) { var (p, t, j) = Matter.Blast(5, d); var h = Matter.BlastHarm(p); Put("blast " + d.ToString(CultureInfo.InvariantCulture), p, t, j, h.Damage, h.Stunned, h.Death); }
        foreach (var v in new double[] { 1, 3, 6, 9, 14, 20 }) { var a = Human.Struck(v); var l = Human.Landing(v); Put("speed " + v, a.Damage, a.Legs, a.Stunned, a.Death, l.Damage, l.Legs, l.Death, B(l.Down), Human.Balance(v)); }
    }
}
