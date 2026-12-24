// Cars, people and things together in one world. The engine moves the solid parts. This asks it what
// the wheels and crumple zones touch and hands it the forces.
using System;
using System.Collections.Generic;

namespace Kimpact
{
    public sealed class Car
    {
        public CarCard Card; public CarSpec Spec; public CarState State; public IBody Body; public CarInput Input; public Occupant Driver; public object View;
        /// <summary>Sideways load in g during the last step, and how much of the car is under water.</summary>
        public double Jolt, Wet, Flood; public double Kmh => Math.Abs(V3.Dot(Body.V, Body.Q * new V3(0, 0, 1))) * 3.6;
        internal double Quiet; internal bool Out; internal Car Leads; internal V3 Was;
    }

    public sealed partial class World
    {
        public readonly IEngine Engine; public readonly List<Car> Cars = new List<Car>(); public readonly List<Person> People = new List<Person>();
        /// <summary>Millimetres of water on the roads.</summary>
        public double RoadWater; public double Time { get; private set; }

        public event Action<Car, V3> Crashed;
        public event Action<Car, Harm> DriverHurt;
        /// <summary>Somebody went through the windscreen, with this speed.</summary>
        public event Action<Car, V3, Harm> Ejected;
        public event Action<Person, Harm> PersonHurt;
        /// <summary>A post of the map broke off.</summary>
        public event Action<IBody, Info> Toppled;

        readonly Dictionary<object, Info> known = new Dictionary<object, Info>();
        public World(IEngine engine) { Engine = engine; }

        /// <summary>Says what a collider of the map is made of. Without it the engine's adapter is asked.</summary>
        public void Describe(object key, Info info) { known[key] = info; }
        Info InfoOf(object key)
        {
            if (key == null) return null;
            if (!known.TryGetValue(key, out var i)) known[key] = i = Engine.Look(key) ?? new Info();
            return i;
        }
        Surface SurfaceOf(in RayHit h) => h.Body?.Tag is Thing t ? Surface.Of(t.Material.Name) : h.Body?.Tag is Car ? Surface.Of("Metal") : Surface.Of(InfoOf(h.Key)?.Surface);
        static Frame FrameOf(IBody b) => Frame.Of(b.P, b.Q, b.V, b.W);
        static V3 PointSpeed(IBody b, V3 at) => b == null || !b.Dynamic ? default : b.V + V3.Cross(b.W, at - b.P);

        /// <summary>position: on the ground, under the centre of mass. angle: around y in radians, 0 looks along -z.</summary>
        public Car AddCar(CarCard card, V3 position, double angle = 0, double speed = 0, bool driver = true, bool belted = true)
        {
            var spec = new CarSpec(card); var state = new CarState(spec); var c = state.Crush; var k = spec.Crush; var q = Quat.Heading(angle);
            // People meet the outside of the car: bumper, bonnet, windscreen, roof.
            double w = k.Width / 2 - 0.03, low = 0.2 - spec.ComHeight, waist = k.Height * 0.6 - spec.ComHeight, lip = k.Height * 0.48 - spec.ComHeight, roof = k.Height - spec.ComHeight, cowl = -k.Nose + k.Nose * 0.52;
            V3[] Both(params double[] v) { var o = new V3[v.Length / 3 * 2]; for (int i = 0; i * 3 < v.Length; i++) { o[i * 2] = new V3(-v[i * 3 + 2], v[i * 3], v[i * 3 + 1]); o[i * 2 + 1] = new V3(v[i * 3 + 2], v[i * 3], v[i * 3 + 1]); } return o; }
            var car = new Car { Card = card, Spec = spec, State = state, Input = new CarInput { Handbrake = driver ? 0 : 1 } };
            car.Body = Engine.Create(new BodySpec
            {
                Name = card.Name, Mass = spec.Mass, Inertia = spec.Inertia, P = position + new V3(0, spec.ComHeight, 0), Q = q, V = q * new V3(0, 0, -speed), Friction = 0.45, Bounce = 0.05, Fast = true, NoSleep = true, Tag = car,
                Parts =
                {
                    new Part { Form = Form.Box, Size = c.Cell, At = c.Middle, Group = Group.Cell },
                    new Part { Form = Form.Hull, Group = Group.Shell, Hull = Both(low, -k.Nose + 0.05, w * 0.9, lip, -k.Nose + 0.02, w * 0.85, waist, cowl, w, low, k.Tail - 0.05, w, waist, k.Tail - 0.05, w) },
                    new Part { Form = Form.Hull, Group = Group.Shell, Hull = Both(waist - 0.02, cowl, w * 0.92, roof, cowl + (roof - waist) * 1.5, w * 0.72, roof, k.Tail - 0.55, w * 0.72, waist - 0.02, k.Tail - 0.1, w * 0.92) }
                }
            });
            if (driver) state.Occupants.Add(car.Driver = new Occupant { Belted = belted, Airbag = card.Airbag });
            if (speed != 0) state.SetSpeed(speed);
            Cars.Add(car);
            return car;
        }
        public void Remove(Car c) { if (Cars.Remove(c)) c.Body.Remove(); }

        /// <summary>Call once per physics step, before the engine moves the bodies. dt is the step of the engine.</summary>
        public void Step(double dt)
        {
            Time += dt;
            StepThings(dt);
            // Decide once per step who works out a crash between two cars.
            foreach (var a in Cars) a.Leads = null;
            for (int i = 0; i < Cars.Count; i++) for (int j = 0; j < Cars.Count; j++)
            {
                if (i == j) continue;
                Car a = Cars[i], c = Cars[j]; V3 gap = c.Body.P - a.Body.P; double d = gap.Length;
                if (d < 9 && V3.Dot(a.Body.V, gap) / d > -V3.Dot(c.Body.V, gap) / d + (i > j ? 1e-6 : 0)) a.Leads = c;
            }
            foreach (var c in Cars) Drive(c, dt);
            for (int i = People.Count - 1; i >= 0; i--) Live(People[i], dt);
        }

        bool Near(Car car, V3 p)
        {
            foreach (var o in Cars) if (o != car && !(o.Quiet > 1) && (o.Body.P - p).Length < 8 + o.Body.V.Length * 0.4) return true;
            foreach (var f in People) if (f.Limbs != null && (f.Limbs[0].Body.P - p).Length < 4) return true;
            return false;
        }
        readonly List<CrushHit> hits = new List<CrushHit>(); readonly Dictionary<object, Obstacle> met = new Dictionary<object, Obstacle>();
        void Drive(Car car, double dt)
        {
            var b = FrameOf(car.Body); var s = car.State;
            s.Water = RoadWater;
            bool idle = car.Driver == null && b.V.Length < 0.05 && b.W.Length < 0.05 && s.OutsideForce.Length == 0;
            car.Quiet = idle ? car.Quiet + dt : 0;
            // A parked car costs nothing until something comes near.
            if (car.Quiet > 1.5 && !Near(car, b.P) && WaterAt(b.P, 1.2) == null) { if (!car.Body.Asleep) car.Body.Sleep(); return; }
            Float(car, b, dt);
            var ground = s.Feel(b, (from, down) =>
            {
                double far = down.Length; V3 dir = down / far; var h = Engine.Cast(from, dir, far, car.Body, Group.World | Group.Cell);
                if (!h.Hit || h.T <= 0) return default;
                return new CastHit { Hit = true, T = h.T, Normal = h.Normal, Surface = SurfaceOf(h), Velocity = PointSpeed(h.Body, from + dir * h.T) };
            });
            Zones(car, b, dt);
            double before = s.Crush.Worst; V3 start = b.V;
            var (force, torque) = s.Step(ref b, car.Input, ground, hits, dt);
            car.Body.Force(force); car.Body.Torque(torque);
            b = FrameOf(car.Body);
            car.Jolt = new V3(s.Accel.X, 0, s.Accel.Z).Length / M.G;
            foreach (var o in met.Values)
            {
                if (o.Count == 0) continue;
                V3 at = o.Points / o.Count;
                if (o.Thing != null)
                {
                    // A thing breaks or takes the blow. A pane or a crate does not stop a car.
                    if ((o.Pushed || o.Broken) && Hit(o.Thing, at, car.Spec.Mass, start - o.Velocity, Material.Of("Metal"))) continue;
                    if (o.Thing.Fixed) continue;
                }
                if (o.Broken && o.Body == null) Topple(o, at, car);
                if (!o.Pushed) continue;
                if (o.Car != null)
                {
                    var ob = FrameOf(o.Car.Body); V3 f = o.Impulse / dt;
                    o.Car.State.OutsideForce += f; o.Car.State.OutsideTorque += V3.Cross(at - ob.P, f); o.Car.Quiet = 0;
                    foreach (var h in hits) if (h.Body == o && h.Theirs > 0) o.Car.State.Crush.Dent(ob.In(h.Point - ob.P), ob.In(-h.Normal), h.Theirs);
                }
                else if (o.Body != null && o.Body.Dynamic) o.Body.ImpulseAt(o.Impulse, at);
            }
            if (s.Crush.Worst > before + 0.02) Crashed?.Invoke(car, hits.Count > 0 ? hits[0].Point : b.P);
            foreach (var o in s.Occupants)
            {
                if (o.Ejected.HasValue) { if (!car.Out) { car.Out = true; Ejected?.Invoke(car, b.V + b.Out(o.Ejected.Value), Human.Seated(o)); } }
                else if (o.HeadG > 25 && o.Awake <= 0) { DriverHurt?.Invoke(car, Human.Seated(o)); o.Hic = o.HeadG = o.ChestG = 0; }
            }
        }
        static bool Wall(in RayHit h, V3 a) => h.Hit && h.Normal.Y <= 0.6 && V3.Dot(h.Normal, a) <= -0.2;
        void Zones(Car car, in Frame b, double dt)
        {
            hits.Clear(); met.Clear();
            bool near = false;
            foreach (var o in Cars) near |= o != car && (o.Body.P - b.P).Length < 9;
            var zones = car.State.Crush.Zones;
            for (int i = 0; i < 4; i++)
            {
                var q = zones[i]; V3 a = b.Out(q.Axis);
                if (V3.Dot(b.V, a) < 0.4 && !near) continue;
                double far = q.Depth + b.V.Length * dt * 1.5 + 0.05 + (near ? 1.2 : 0);
                for (int j = 0; j < q.Columns.Length; j++)
                {
                    V3 from = b.P + b.Out(q.Columns[j].At); var h = Engine.Cast(from, a, far, car.Body, Group.World | Group.Cell);
                    // A planter or a low wall is caught by the lower edge of the bumper, before the wheels climb it.
                    var body = car.Spec.Crush;
                    if (!Wall(h, a) && q.Columns[j].Up == body.Low) h = Engine.Cast(from - b.Y * body.Lip, a, far, car.Body, Group.World | Group.Cell);
                    // Ramps and kerbs belong to the wheels.
                    if (!Wall(h, a)) continue;
                    V3 point = from + a * h.T; var other = h.Body?.Tag as Car; object key = other ?? h.Key;
                    if (!met.TryGetValue(key, out var o))
                    {
                        bool loose = h.Body != null && h.Body.Dynamic; var thing = h.Body?.Tag as Thing;
                        o = new Obstacle { Key = h.Key, Body = loose ? h.Body : null, Thing = thing, Velocity = loose ? PointSpeed(h.Body, point) : default, Mass = loose ? h.Body.Mass : double.PositiveInfinity, Strength = thing != null ? thing.Fixed && thing.Strong < double.PositiveInfinity ? thing.Strong / 0.01 : 0 : other != null || loose ? 0 : InfoOf(h.Key).Strength };
                        if (other != null) { o.Car = other; o.Zone = Facing(other, h.Normal); }
                        met[key] = o;
                    }
                    // The faster one of two cars works out the crash for both.
                    if (o.Car != null && o.Car.Leads == car) continue;
                    if (o.Car == null && h.T > q.Depth + (b.V - o.Velocity).Length * dt * 1.5 + 0.05) continue;
                    o.Points += point; o.Count++;
                    hits.Add(new CrushHit { Zone = i, Column = j, Point = point, Normal = h.Normal, Body = o });
                }
            }
        }
        static Zone Facing(Car car, V3 normal)
        {
            var b = FrameOf(car.Body); double best = -2; Zone zone = null;
            foreach (var q in car.State.Crush.Zones) { double f = V3.Dot(b.Out(q.Axis), normal); if (f > best) { best = f; zone = q; } }
            return zone;
        }
        void Topple(Obstacle o, V3 at, Car car)
        {
            var info = InfoOf(o.Key);
            if (info.Down) return;
            info.Down = true;
            var body = Engine.Loosen(o.Key, info.Mass);
            if (body == null) return;
            body.ImpulseAt(car.Body.V * (info.Mass * 0.6), at);
            Toppled?.Invoke(body, info);
        }
        /// <summary>Is there nothing solid between two points?</summary>
        public bool Sees(V3 from, V3 to, IBody own)
        {
            V3 gap = to - from; double d = gap.Length, gone = 0;
            if (d < 0.3) return true;
            V3 dir = gap / d;
            // Light things do not shield anybody from a blast.
            for (int n = 0; n < 8; n++)
            {
                var h = Engine.Cast(from + dir * gone, dir, d - 0.1 - gone, own, Group.World | Group.Cell);
                if (!h.Hit) return true;
                if (!(h.Body?.Tag is Thing t) || t.Mass > 200) return false;
                gone += h.T + t.Size.Length;
                if (gone >= d - 0.1) return true;
            }
            return false;
        }
    }
}
