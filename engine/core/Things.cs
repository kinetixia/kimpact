// Everything in the game that is no car and no person: crates, bricks, panes, barrels, balls.
// The engine moves them. This gives them their weight, breaks them, and adds water, wind and blasts.
using System;
using System.Collections.Generic;

namespace Kimpact
{
    /// <summary>A solid part with a memory of its speed before the last step.</summary>
    public abstract class Solid { public IBody Body; internal V3? Was; internal bool Wetted, Struck; internal int Waits; }
    public sealed class Thing : Solid
    {
        public Shape Shape; public V3 Size, Whole; public Material Material; public double Fill, Mass, Volume, Strong, Wet; public bool Fixed, Gone; public Piece Piece; public object View, Look;
    }
    public sealed class ThingSpec
    {
        public Shape Shape = Shape.Box; public V3 Size = new V3(1, 1, 1); public string Material = "Wood"; public V3 Position, Velocity, Spin; public Quat Rotation = Quat.Identity; public bool Fixed, Breaks = true;
        /// <summary>How much of it is solid: 0.12 for a crate, 0.3 for a bottle, 1 for a brick.</summary>
        public double Fill = 1; public double? Mass;
        /// <summary>For the game: a colour, a texture, whatever its view understands. Pieces inherit it.</summary>
        public object Look;
    }
    /// <summary>Water in a box. Max.Y is the surface. Density: 1025 for the sea.</summary>
    public sealed class Water { public V3 Min, Max, Flow; public double Density = 1000; }

    public sealed partial class World
    {
        public readonly List<Thing> Things = new List<Thing>(); public readonly List<Water> Waters = new List<Water>(); public V3 Wind;
        /// <summary>The oldest pieces go when there are more than this.</summary>
        public int MostPieces = 240;
        public event Action<Thing> ThingAdded, ThingGone;
        public event Action<Thing, List<Thing>, V3> Broke;
        /// <summary>A thing hit something: where, how fast, joules. For sounds.</summary>
        public event Action<Thing, V3, double, double> Knocked;
        public event Action<V3, double> Exploded;
        readonly List<Thing> pieces = new List<Thing>(); int seed = 1;

        public Thing AddThing(ThingSpec k) => Add(k, null, k.Size);
        Thing Add(ThingSpec k, Piece piece, V3 whole)
        {
            var m = Material.Of(k.Material); V3 s = k.Size;
            if (!(Math.Min(s.X, Math.Min(s.Y, s.Z)) > 0)) throw new ArgumentException("A thing needs a size in metres.");
            double volume = piece?.Volume ?? Matter.Volume(k.Shape, s), kg = k.Mass ?? volume * k.Fill * m.Density;
            var t = new Thing { Shape = k.Shape, Size = s, Whole = whole, Material = m, Fill = k.Fill, Mass = kg, Volume = volume, Fixed = k.Fixed, Piece = piece, Look = k.Look, Was = k.Velocity, Strong = k.Breaks && piece == null ? m.Toughness(k.Shape, s, k.Fill) : double.PositiveInfinity };
            var part = new Part { Size = s, Form = piece != null ? Form.Hull : k.Shape == Shape.Ball ? Form.Ball : k.Shape == Shape.Cylinder ? Form.Cylinder : Form.Box, Group = !k.Fixed && kg < 60 ? Group.Light : Group.World };
            if (piece != null) { var points = new List<V3>(); foreach (var f in piece.Faces) foreach (var p in f) if (!points.Exists(o => (o - p).Length < 1e-5)) points.Add(p); part.Hull = points.ToArray(); }
            t.Body = Engine.Create(new BodySpec { Name = m.Name, Mass = Math.Max(kg, 1e-3), Friction = m.Friction, Bounce = m.Bounce, P = k.Position, Q = k.Rotation, V = k.Velocity, W = k.Spin, Fixed = k.Fixed, Fast = piece == null && !k.Fixed, Contacts = !k.Fixed, Tag = t, Parts = { part } });
            Things.Add(t);
            if (piece != null) { pieces.Add(t); while (pieces.Count > MostPieces) Remove(pieces[0]); }
            if (!t.Gone) ThingAdded?.Invoke(t);
            return t;
        }
        public void Remove(Thing t)
        {
            if (t.Gone) return;
            t.Gone = true; Things.Remove(t); pieces.Remove(t); ThingGone?.Invoke(t); t.Body.Remove();
        }
        /// <summary>Breaks a thing now. at: where. joules: what hit it. push: where the pieces go, in m/s.</summary>
        public List<Thing> Shatter(Thing t, V3? where = null, double joules = double.NaN, V3 push = default)
        {
            var made = new List<Thing>();
            if (t.Gone || t.Piece != null) return made;
            bool can = t.Strong < double.PositiveInfinity; if (double.IsNaN(joules)) joules = can ? t.Strong * 2 : 0;
            V3 p = t.Body.P; Quat q = t.Body.Q; V3 v = t.Fixed ? default : t.Body.V, w = t.Fixed ? default : t.Body.W, at = where ?? p; var b = Frame.Of(p, q);
            var parts = Matter.Shatter(t.Material, t.Shape, t.Size, t.Fill, b.In(at - p), can ? joules / t.Strong : 4, seed++);
            // Part of the energy that is left throws the pieces apart.
            double scatter = Math.Min(5, 0.35 * Math.Sqrt(2 * Math.Max(0, joules - (can ? t.Strong : 0)) / t.Mass) + 0.25);
            Remove(t);
            foreach (var k in parts)
            {
                if (k.Volume * t.Material.Density < 1e-3) continue;
                V3 c = b.Out(k.Centre), from = p + c - at; double far = from.Length;
                made.Add(Add(new ThingSpec { Size = new V3(Math.Max(k.Size.X, 1e-3), Math.Max(k.Size.Y, 1e-3), Math.Max(k.Size.Z, 1e-3)), Material = t.Material.Name, Look = t.Look, Position = p + c, Rotation = q, Velocity = v + V3.Cross(w, c) + push / (1 + far * 2.5) + (far > 1e-3 ? from * (scatter / far / (1 + far * 2)) : default) }, k, t.Size));
            }
            Broke?.Invoke(t, made, at);
            return made;
        }
        /// <summary>A blow from outside, such as a car or a bullet. Says whether it broke.</summary>
        public bool Hit(Thing t, V3 at, double mass, V3 velocity, Material by)
        {
            double joules = Matter.Energy(mass, t.Fixed ? double.PositiveInfinity : t.Mass, velocity.Length) * t.Material.Share(by);
            if (joules < t.Strong) return false;
            Shatter(t, at, joules, velocity * (mass / (mass + t.Mass) * 0.7));
            return true;
        }

        readonly List<Solid> loose = new List<Solid>(); readonly List<Contact> touches = new List<Contact>();
        struct Crack { public Thing Thing; public V3 At, Was; public double Joules, Mass, All; public Solid Striker; }
        readonly List<Crack> cracks = new List<Crack>(); readonly HashSet<Solid> done = new HashSet<Solid>();
        void StepThings(double dt)
        {
            loose.Clear();
            foreach (var t in Things) if (!t.Fixed && !t.Body.Asleep) loose.Add(t);
            foreach (var p in People) if (p.Limbs != null) loose.AddRange(p.Limbs);
            Blows(dt);
            double windy = Wind.Length;
            foreach (var s in loose)
            {
                if (s is Thing t)
                {
                    if (t.Gone) continue;
                    t.Wet = Swim(t, t.Size, t.Volume, 0, dt);
                    if (t.Wet < 1) Air(t.Body, t.Piece != null ? Shape.Box : t.Shape, t.Size, t.Piece != null ? Math.Min(1, t.Volume / Matter.Volume(Shape.Box, t.Size) + 0.3) : 1);
                }
                else if (s is Limb l && l.Person.Limbs != null)
                {
                    double v = l.Body.Mass / (l.Name == "UpperTorso" ? 900 : 1010), k = Math.Pow(v / 2.5, 1.0 / 3); V3 size = new V3(k, 2.5 * k, k);
                    Swim(l, size, v, 0.6, dt);
                    if (windy > 0) Air(l.Body, Shape.Cylinder, size, 1);
                }
            }
            if (windy > 4) foreach (var t in Things) if (!t.Fixed && t.Body.Asleep && 0.6 * Matter.Rough(t.Shape) * Matter.Facing(t.Shape, t.Size, FrameOf(t.Body), Wind / windy) * windy * windy > t.Material.Friction * t.Mass * M.G * 0.7) t.Body.Wake();
        }
        /// <summary>Who hit whom since the last step, and does anything give way?</summary>
        void Blows(double dt)
        {
            cracks.Clear(); done.Clear();
            var flesh = Material.Of("Flesh"); const double inf = double.PositiveInfinity;
            foreach (var s in loose)
            {
                V3 v = s.Body.V, was = s.Was ?? v, jump = v - (was + new V3(0, -M.G * dt * (1 + s.Waits))); double size = jump.Length;
                s.Struck = false;
                if (size < 0.8) continue;
                var t = s as Thing; var who = (s as Limb)?.Person;
                V3 n = jump / size; var my = t?.Material ?? flesh; double mass = t?.Mass ?? 0.5 * who.Mass;
                touches.Clear(); s.Body.Touches(touches);
                // Some engines brake a fast body one step before they name what it met.
                s.Struck = touches.Count == 0;
                object last = null;
                foreach (var c in touches)
                {
                    if (c.Key == last) continue; last = c.Key;
                    object tag = c.Body?.Tag;
                    var thing = tag as Thing; var car = tag as Car; var man = tag as Person ?? (tag as Limb)?.Person;
                    if (thing != null && thing.Gone) continue;
                    V3 its = thing != null ? (thing.Fixed ? default : thing.Was ?? default) : car != null ? car.Was : (tag as Limb)?.Was ?? default; double speed = -V3.Dot(n, was - its);
                    if (speed < 0.8) continue;
                    var other = thing != null ? thing.Material : man != null ? flesh : car != null ? Material.Of("Metal") : Material.Of(InfoOf(c.Key)?.Surface ?? "Concrete");
                    double joules = Matter.Energy(mass, thing != null ? (thing.Fixed ? inf : thing.Mass) : man != null ? man.Mass : car != null ? car.Spec.Mass : inf, speed);
                    if (t != null) Knocked?.Invoke(t, c.At, speed, joules);
                    double part = thing != null ? thing.Material.Share(my) : 0;
                    if (thing != null && joules * part > thing.Strong) cracks.Add(new Crack { Thing = thing, At = c.At, Joules = joules * part, Striker = s, Was = was, Mass = mass, All = joules });
                    // What gives way pushes back only until it breaks.
                    double back = Math.Min(joules, thing != null ? thing.Strong / part : inf) * my.Share(other);
                    if (t != null && back > t.Strong) cracks.Add(new Crack { Thing = t, At = c.At, Joules = back });
                    if (t != null && man != null && man.Limbs == null) Injure(man, Matter.Blow(my, t.Mass, speed));
                }
            }
            foreach (var c in cracks)
            {
                if (c.Thing.Gone || !done.Add(c.Thing)) continue;
                Shatter(c.Thing, c.At, c.Joules, c.Striker != null ? c.Was * (0.6 * c.Mass / (c.Mass + c.Thing.Mass)) : default);
                // It broke, so it did not stop whatever came through.
                if (c.Striker != null && !done.Contains(c.Striker) && !((c.Striker as Thing)?.Gone ?? false)) c.Striker.Body.V = c.Was * Math.Sqrt(Math.Max(0, 1 - c.Thing.Strong / c.All));
            }
            foreach (var c in Cars) c.Was = c.Body.V;
            foreach (var s in loose) if (!done.Contains(s) && !((s as Thing)?.Gone ?? false)) { if (s.Struck && s.Waits < 2) s.Waits++; else { s.Was = s.Body.V; s.Waits = 0; } }
        }
        void Air(IBody body, Shape shape, V3 size, double part)
        {
            V3 r = Wind - body.V; double v = r.Length;
            if (v < 1.5) return;
            V3 dir = r / v; double m = body.Mass, f = 0.6 * Matter.Rough(shape) * Matter.Facing(shape, size, FrameOf(body), dir) * part * v * v;
            // Something as light as paper reaches the speed of the wind at once, and no more.
            body.Force(dir * Math.Min(f, m * v / 0.05));
        }
        public Water WaterAt(V3 p, double reach = 0)
        {
            foreach (var w in Waters) if (p.X > w.Min.X && p.X < w.Max.X && p.Z > w.Min.Z && p.Z < w.Max.Z && p.Y + reach > w.Min.Y && p.Y - reach < w.Max.Y) return w;
            return null;
        }
        /// <summary>Lift and drag of water. Returns how much of the body is under water.</summary>
        double Swim(Solid s, V3 size, double volume, double dry, double dt)
        {
            var body = s.Body; V3 p = body.P; double reach = size.Length / 2; var w = WaterAt(p, reach);
            if (w == null) { if (s.Wetted) { s.Wetted = false; body.Damp(0, dry); } return 0; }
            var b = FrameOf(body); double high = (Math.Abs(b.X.Y) * size.X + Math.Abs(b.Y.Y) * size.Y + Math.Abs(b.Z.Y) * size.Z) / 2, density = w.Density, wet = 0;
            var cells = new (V3 at, double part)[8]; int count = 0;
            for (int i = 0; i < 8; i++)
            {
                V3 c = p + b.Out(new V3((i & 1) * 2 - 1, (i & 2) - 1, (i & 4) / 2 - 1).Times(size) * 0.25); double part = M.Clamp((w.Max.Y - (c.Y - high / 2)) / high, 0, 1) / 8;
                if (part > 0) { cells[count++] = (c, part); wet += part; }
            }
            if (wet == 0) return 0;
            // A thing has to push water aside to move, so foam does not shoot out of a pool.
            double own = body.Mass, lift = density * M.G * volume * wet, slow = own / (own + 0.5 * density * volume * wet), felt = own * M.G + (lift - own * M.G) * slow;
            for (int i = 0; i < count; i++) body.ForceAt(new V3(0, felt * cells[i].part / wet), cells[i].at);
            s.Wetted = true;
            V3 r = w.Flow - b.V; double v = r.Length;
            if (v > 0.02) { double f = 0.5 * density * Matter.Facing(Shape.Box, size, b, r / v) * v * v * wet * slow; body.Force(r * (Math.Min(f, 0.3 * own * v / dt) / v)); }
            // Making waves takes energy, so bobbing dies down.
            body.Damp(Math.Min(1.8, 14 * wet), Math.Max(dry, Math.Min(2.5, 16 * wet)));
            return wet;
        }
        /// <summary>What water does to a car: it floats until enough has leaked in.</summary>
        void Float(Car car, in Frame b, double dt)
        {
            var k = car.Spec.Crush; double length = k.Nose + k.Tail; var w = WaterAt(b.P, 1.2);
            car.Wet = 0;
            if (w == null) return;
            V3 size = new V3(k.Width, k.Height * 0.62, length), mid = new V3(0, -car.Spec.ComHeight + 0.18 + size.Y / 2, (k.Tail - k.Nose) / 2);
            double high = (Math.Abs(b.X.Y) * size.X + Math.Abs(b.Y.Y) * size.Y + Math.Abs(b.Z.Y) * size.Z) / 2, metal = car.Spec.Mass / 5500, room = size.X * size.Y * size.Z * 0.62 * (1 - car.Flood), wet = 0, m = car.Spec.Mass;
            V3 force = default, torque = default;
            for (int i = 0; i < 8; i++)
            {
                V3 arm = b.Out(mid + new V3((i & 1) * 2 - 1, (i & 2) - 1, (i & 4) / 2 - 1).Times(size) * 0.25); double s = M.Clamp((w.Max.Y - (b.P.Y + arm.Y - high / 2)) / high, 0, 1); V3 f = new V3(0, 1000 * M.G * (metal + room) * s / 8);
                force += f; torque += V3.Cross(arm, f); wet += s / 8;
            }
            if (wet == 0) return;
            // About a minute or two until a car with closed windows goes under.
            car.Flood = Math.Min(1, car.Flood + dt * wet / 45);
            if (wet > 0.45) car.State.Alive = false;
            V3 r = w.Flow - b.V; double v = r.Length;
            if (v > 0.02) force += r * (Math.Min(400 * Matter.Facing(Shape.Box, size, b, r / v) * v * v * wet + 0.5 * m * v * wet, 0.3 * m * v / dt) / v);
            torque += b.W * (-1.2 * m * wet);
            car.State.OutsideForce += force; car.State.OutsideTorque += torque; car.Wet = wet;
        }

        struct Wave { public double Pressure, Impulse, D; public V3 Dir; }
        /// <summary>An explosion. kg: kilograms of TNT. A gas bottle is about 5, a hand grenade 0.2.</summary>
        public void Blast(V3 at, double kg)
        {
            double reach = 45 * Math.Pow(kg, 1.0 / 3);
            bool Meet(V3 p, IBody own, out Wave e)
            {
                V3 gap = p - at; double d = Math.Max(gap.Length, 0.2); e = default;
                if (d > reach) return false;
                var (pressure, _, impulse) = Matter.Blast(kg, d); double open = Sees(at, p, own) ? 1 : 0.3;
                e = new Wave { Pressure = pressure * open, Impulse = impulse * open, Dir = gap / d, D = d };
                return true;
            }
            var things = new List<(Thing, Wave)>(); var folk = new List<(Person, Wave)>(); var cars = new List<(Car, Wave)>();
            foreach (var t in Things) if (Meet(t.Body.P, t.Body, out var e)) things.Add((t, e));
            foreach (var p in People) if (Meet(p.Middle, p.Walker, out var e)) folk.Add((p, e));
            foreach (var c in Cars) if (Meet(c.Body.P, c.Body, out var e)) cars.Add((c, e));
            foreach (var (t, e) in things)
            {
                double J = e.Impulse * Matter.Facing(t.Shape, t.Size, FrameOf(t.Body), e.Dir), joules = J * J / (2 * t.Mass);
                if (joules > t.Strong) Shatter(t, t.Body.P - e.Dir * Math.Min(e.D, t.Size.Length / 2), Math.Min(joules, t.Strong * 40), e.Dir * Math.Min(60, J / t.Mass));
                else if (!t.Fixed) { V3 j = e.Dir * Math.Min(J, 60 * t.Mass); t.Body.ImpulseAt(j, t.Body.P + new V3(0.05 * t.Size.X, -0.1 * t.Size.Y)); t.Was = (t.Was ?? t.Body.V) + j / t.Mass; t.Waits = 0; }
            }
            foreach (var (p, e) in folk)
            {
                V3 v = (e.Dir + new V3(0, 0.25)) * Math.Min(40, e.Impulse * 0.6 / p.Mass); var harm = Matter.BlastHarm(e.Pressure);
                if (p.Limbs != null) foreach (var l in p.Limbs) { l.Body.Impulse(v * l.Body.Mass); l.Was = (l.Was ?? l.Body.V) + v; }
                else if (harm.Down || v.Length > 1.5) Fall(p, p.Walker.V + v, Math.Max(0.6, harm.Stunned));
                Injure(p, harm);
            }
            foreach (var (c, e) in cars) { var k = c.Spec.Crush; c.Quiet = 0; c.Body.ImpulseAt(e.Dir * (e.Impulse * Matter.Facing(Shape.Box, new V3(k.Width, k.Height, k.Nose + k.Tail), FrameOf(c.Body), e.Dir)), c.Body.P + new V3(0, -0.15)); }
            Exploded?.Invoke(at, kg);
        }
    }
}
