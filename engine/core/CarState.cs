// A whole car. The physics engine of your game moves one solid box. This works out every force on
// it in small steps of its own, so a car drives the same at any frame rate.
using System;
using System.Collections.Generic;

namespace Kimpact
{
    public sealed class Wheel { public V3 Mount; public bool Front, Abs, Flat, Grounded; public double Left, Reach, Speed, Spin, Turn, Angle, Load, Heat = 40, Bent, Jam, Drive, Bump, Along; public Tire Tire = new Tire(); }
    /// <summary>Pedals 0..1, steering -1..1 where right is +. Gear and clutch only for a manual gearbox.</summary>
    public struct CarInput { public double Throttle, Brake, Steer, Handbrake, Clutch; public int? Gear; }
    /// <summary>What a wheel stands on.</summary>
    public struct Ground { public bool Hit; public V3 Point, Normal, Velocity; public Surface Surface; }
    public struct CastHit { public bool Hit; public double T; public V3 Normal, Velocity; public Surface Surface; }

    public sealed class CarState
    {
        const double G = M.G, Step1 = 1.0 / 480, RPM = CarSpec.Rpm;
        static readonly double[] rays = { 0, 0.6, -0.6 };
        public readonly CarSpec Spec; public readonly Wheel[] Wheels = new Wheel[4]; public readonly Crush Crush; public readonly List<Occupant> Occupants = new List<Occupant>();
        public double Rpm, Throttle, Boost, Steer, Coolant = 1, Temp = 90, Water, Travelled, Skid; public int Gear = 1; public bool Alive = true; public V3 Accel;
        /// <summary>Forces from elsewhere, such as water or another car, for the next step only.</summary>
        public V3 OutsideForce, OutsideTorque; public V3 Gravity = new V3(0, -G, 0);
        double shifting, since = 1, wait;
        readonly double[] esc = new double[4]; readonly Ground[] ground = new Ground[4];

        public CarState(CarSpec spec)
        {
            Spec = spec; Crush = new Crush(spec.Crush); Rpm = spec.Idle;
            for (int i = 0; i < 4; i++) { bool front = i < 2; double left = i % 2 == 1 ? 1 : -1; var a = front ? spec.Front : spec.Rear; Wheels[i] = new Wheel { Mount = new V3(left * a.Track / 2, a.Mount, a.Z), Front = front, Left = left, Reach = a.Rest, Load = a.Load, Drive = spec.Driven[i] }; }
        }
        /// <summary>Start at `speed` m/s with turning wheels and a fitting gear.</summary>
        public void SetSpeed(double speed)
        {
            double rate = speed / Spec.Tire.Radius;
            foreach (var w in Wheels) { w.Spin = rate; w.Along = speed; }
            if (speed <= 0) return;
            double At(int g) => rate * Spec.Ratios[g - 1] * Spec.Final * RPM;
            Gear = 1; while (Gear < Spec.Ratios.Length && At(Gear) > Spec.Redline * 0.45) Gear++;
            Rpm = Math.Max(Spec.Idle, At(Gear));
        }
        /// <summary>Three rays per wheel. cast(origin, vector) says how far along the vector, in metres, something was met.</summary>
        public Ground[] Feel(in Frame b, Func<V3, V3, CastHit> cast)
        {
            for (int i = 0; i < 4; i++)
            {
                var w = Wheels[i]; var axle = w.Front ? Spec.Front : Spec.Rear; double r = Spec.Tire.Radius, best = double.PositiveInfinity; V3 top = b.P + b.Out(w.Mount);
                V3 down = b.Y * -(axle.Longest + r + 0.15 + Math.Max(0, -V3.Dot(b.V, b.Y)) / 30);
                CastHit hit = default;
                foreach (double part in rays)
                {
                    double ahead = part * r; var h = cast(top - b.Z * ahead, down);
                    if (h.Hit && V3.Dot(h.Normal, b.Y) > 0.3) { double bottom = h.T - Math.Sqrt(r * r - ahead * ahead) + r; /* What is higher than the hub can get stands beside the wheel, not under it. */ if (bottom < best && bottom > axle.Shortest) { best = bottom; hit = h; } }
                }
                ground[i] = hit.Hit ? new Ground { Hit = true, Point = top - b.Y * best, Normal = hit.Normal, Surface = hit.Surface ?? Surface.Of(null), Velocity = hit.Velocity } : default;
            }
            return ground;
        }
        static double TorqueAt(double[][] c, double rpm)
        {
            if (rpm <= c[0][0]) return c[0][1] * Math.Max(0, rpm / c[0][0]);
            for (int i = 1; i < c.Length; i++) if (rpm <= c[i][0]) return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
            return 0;
        }
        void Choose(double speed, double want, double dt)
        {
            int n = Spec.Ratios.Length; double idle = Spec.Idle, red = Spec.Redline;
            since += dt;
            if (shifting > 0) { shifting -= dt; return; }
            if (Gear < 1 || n < 2 || since < 0.35) return;
            double At(int q) => Math.Abs(speed) / Spec.Tire.Radius * Spec.Ratios[q - 1] * Spec.Final * RPM;
            double calm = idle * 2.1 + (red * 0.955 - idle * 2.1) * Math.Pow(want, 1.3); int g = Gear;
            if (g < n && At(g) > calm) g++;
            else if (g > 1 && At(g) < idle * 1.45 + (red * 0.9 - idle * 1.45) * Math.Pow(want, 2.2) && At(g - 1) < Math.Min(calm * 0.94, red * 0.93)) g--;
            if (g != Gear) { Gear = g; shifting = Spec.Shift; since = 0; }
        }
        void Steering(in Frame b, double steer, double speed, double dt)
        {
            double v = Math.Max(Math.Abs(speed), 1), useful = Spec.Wheelbase * Spec.Tire.Grip * G / (v * v) + Spec.Tire.SlipY * 1.15, want = M.Clamp(steer, -1, 1) * Math.Min(Spec.Lock, Math.Max(useful, 0.035));
            if (speed > 4) { double slide = Math.Atan2(V3.Dot(b.V, b.X) + V3.Dot(b.W, b.Y) * Spec.Front.Z, speed); if (Math.Abs(slide) > 0.05) want += slide * Spec.Assist; }
            Steer += M.Clamp(M.Clamp(want, -Spec.Lock, Spec.Lock) - Steer, -Spec.SteerRate * dt, Spec.SteerRate * dt);
        }

        /// <summary>Moves everything on by one frame. Returns the mean force and torque in world axes about the centre of mass, without gravity. b becomes where the car would be if nothing else touched it.</summary>
        public (V3 force, V3 torque) Step(ref Frame b, CarInput input, Ground[] ground, List<CrushHit> hits, double time)
        {
            var k = Spec; var tk = k.Tire; int n = Math.Max(1, (int)Math.Ceiling(time / Step1 - 0.01)); double dt = time / n, r = tk.Radius;
            V3 total = default, twist = default;
            double fwd = -V3.Dot(b.V, b.Z), hold = M.Clamp(input.Handbrake, 0, 1), gas = M.Clamp(input.Throttle, 0, 1), stop = M.Clamp(input.Brake, 0, 1); bool touching = hits != null && hits.Count > 0, manual = input.Gear.HasValue;
            if (manual) { if (input.Gear.Value != Gear && shifting <= 0) { Gear = Math.Max(-1, Math.Min(k.Ratios.Length, input.Gear.Value)); shifting = k.Shift; } }
            else
            {
                wait = stop > 0 && gas == 0 && Math.Abs(fwd) < 0.4 && hold == 0 ? wait + time : 0;
                if (wait > 0.35 && Gear > 0) Gear = -1; else if (gas > 0 && fwd > -0.6 && Gear < 1) Gear = 1;
                if (Gear == -1) (gas, stop) = (stop, gas);
                Choose(fwd, gas, time);
            }
            if (!Alive) gas = 0;
            if (gas == 0 && stop == 0 && Math.Abs(fwd) < 0.3 && !manual) stop = 0.4;
            Steering(b, input.Steer, fwd, time);

            double gear = Gear == 0 ? 0 : Gear < 0 ? -k.Reverse * k.Final : k.Ratios[Gear - 1] * k.Final, iw = tk.Inertia, L = k.Wheelbase; V3 I = k.Inertia;
            Skid = 0;
            for (int q = 0; q < n; q++)
            {
                V3 force = default, torque = default;
                double speed = -V3.Dot(b.V, b.Z), yaw = V3.Dot(b.W, b.Y), turning = 0;
                foreach (var w in Wheels) turning += w.Drive * w.Spin;
                bool locked = k.Idle == 0 || Math.Abs(turning * gear) * RPM >= k.Idle * 1.6;
                double cap = double.PositiveInfinity;
                if (k.Card.Tc && gear != 0)
                {
                    cap = 0; double heavy = iw + k.EngineInertia * gear * gear / 2; int way = Math.Sign(gear);
                    foreach (var w in Wheels) if (w.Drive > 0) cap += Math.Max(0, w.Tire.Fx * way * r + heavy * ((Math.Max(w.Along * way, 0) * (1 + 0.9 * tk.SlipX) + 0.35) / r - w.Spin * way) / 0.05);
                    cap /= Math.Abs(gear) * k.Efficiency;
                }
                Throttle += (gas - Throttle) * Math.Min(1, dt / 0.06);
                Boost += (Throttle - Boost) * Math.Min(1, dt / (Throttle > Boost ? k.Lag : 0.1));
                double rpm = Rpm, now = shifting > 0 || rpm > k.Redline ? 0 : Throttle, drag = k.Drag0 + k.Drag1 * rpm, te;
                if (Alive)
                {
                    te = Math.Min(TorqueAt(k.Torque, rpm) * (k.Lag > 0 ? 0.55 + 0.45 * Boost : 1) * k.Scale * now, locked ? cap : double.PositiveInfinity) - drag * (1 - now);
                    if (k.Idle > 0 && rpm < k.Idle * 1.1) te += (k.Idle * 1.1 - rpm) * 0.35;
                }
                else te = -drag - (rpm > 1 ? 20 : 0);

                Array.Clear(esc, 0, 4);
                if (k.Card.Esc && speed > 6 && hold == 0)
                {
                    double most = 0.95 * tk.Grip * G / speed, ask = M.Clamp(-speed * Steer / (L * (1 + Math.Pow(speed / CarSpec.Calm, 2))), -most, most), off = yaw - ask;
                    if (Math.Abs(off) > 0.09)
                    {
                        double press = Math.Min((Math.Abs(off) - 0.09) * 9000, 2600);
                        if (off * (Math.Abs(ask) > 0.02 ? Math.Sign(ask) : Math.Sign(yaw)) > 0) esc[yaw > 0 ? 1 : 0] = press; else esc[ask > 0 ? 2 : 3] = press * 0.6;
                    }
                }
                double rollF = (Wheels[1].Reach - Wheels[0].Reach) * k.Front.Bar, rollR = (Wheels[3].Reach - Wheels[2].Reach) * k.Rear.Bar;

                for (int i = 0; i < 4; i++)
                {
                    var w = Wheels[i]; var axle = w.Front ? k.Front : k.Rear; V3 arm = b.Out(w.Mount); var g = ground[i]; var tire = w.Tire; double radius = w.Flat ? r * 0.75 : r, m = tk.Mass, angle = w.Bent;
                    if (w.Front && Steer != 0) { double t = Math.Tan(Steer); angle += Math.Atan(L * t / (L + CarSpec.Ackermann * w.Left * -t * axle.Track / 2)); }
                    w.Angle = angle;
                    double away = double.PositiveInfinity, up = 1; V3 moving = g.Velocity;
                    if (g.Hit) { up = V3.Dot(b.Y, g.Normal); if (up > 0.2) away = V3.Dot(b.P + arm - g.Point, g.Normal) / up - radius; }
                    if (g.Hit && g.Surface.Rough > 0) { w.Bump = g.Surface.Rough * (Math.Sin(Travelled * 9.7 + (i + 1) * 2.1) + 0.6 * Math.Sin(Travelled * 23.3 + (i + 1) * 4.3)) * 0.5; away -= w.Bump; }
                    double squeeze = w.Reach - away, fz = 0;
                    if (g.Hit && squeeze > 0) fz = Math.Max(0, tk.Stiffness * squeeze + 350 * (w.Speed - V3.Dot(b.V + V3.Cross(b.W, arm) - moving, g.Normal) / up));
                    double damp = (w.Speed < 0 ? axle.Bump : axle.Rebound) / (1 + Math.Abs(w.Speed) * 0.35), over = axle.Shortest + 0.02 - w.Reach, fs = Math.Max(0, axle.Spring * (axle.Free - w.Reach)) + (w.Front ? rollF : rollR) * -w.Left;
                    if (over > 0) fs += (over * 90e3 + over * over * 1.5e6) * (w.Speed > 0 ? 0.3 : 1);
                    w.Speed += (fs + m * G - fz * up) / m * dt;
                    w.Speed /= 1 + damp * dt / m;
                    fs -= damp * w.Speed;
                    w.Reach += w.Speed * dt;
                    if (w.Reach > axle.Longest) { w.Reach = axle.Longest; w.Speed = Math.Min(0, w.Speed); if (fz == 0) fs = 0; }
                    else if (w.Reach < axle.Shortest - 0.03) { w.Reach = axle.Shortest - 0.03; w.Speed = Math.Max(0, w.Speed); }
                    V3 push = b.Y * (fs + (fz > 0 ? m * G : 0));
                    force += push; torque += V3.Cross(arm, push);
                    w.Load = fz; w.Grounded = fz > 0;
                    double vx = 0, rolling = r - M.Clamp(squeeze, 0, 0.05) / 3;
                    if (g.Hit && fz > 0)
                    {
                        V3 ahead = b.Z * -Math.Cos(angle) + b.X * Math.Sin(angle);
                        ahead = (ahead - g.Normal * V3.Dot(ahead, g.Normal)).Unit;
                        V3 right = V3.Cross(ahead, g.Normal), v = b.V + V3.Cross(b.W, arm - b.Y * (w.Reach + radius)) - moving;
                        vx = V3.Dot(v, ahead);
                        double mu = tk.Grip * g.Surface.Grip * g.Surface.Wetness(Water, Math.Abs(vx), tk.Pressure) * (w.Flat ? 0.45 : 1);
                        tire.Step(tk, g.Surface, mu, vx, V3.Dot(v, right), w.Spin * rolling, fz, -w.Left * axle.Camber, dt);
                        V3 f = ahead * tire.Fx + right * tire.Fy;
                        force += f; torque += V3.Cross(arm - b.Y * (w.Reach + radius - axle.Link), f);
                        if (tire.Slip > 1.6 && Math.Abs(vx) + Math.Abs(w.Spin * r) > 2) Skid = Math.Max(Skid, Math.Min(1, (tire.Slip - 1.6) / 2));
                    }
                    else tire.Step(tk, Surface.Of(null), 0, 0, 0, 0, 0, 0, dt);
                    w.Spin -= tire.Fx * rolling / iw * dt;
                    w.Along = vx;
                    double want = stop * axle.Brake * (1 - 0.5 * M.Clamp((w.Heat - 450) / 400, 0, 1));
                    w.Abs = false;
                    if (k.Card.Abs && Math.Abs(vx) > 1.5 && fz > 0)
                    {
                        int way = Math.Sign(vx); double goal = vx * (1 - 0.95 * Math.Max(tire.PeakX, 0.05)) / r, most = Math.Max(0, -tire.Fx * way * r + iw * (w.Spin - goal) * way / 0.012);
                        w.Abs = want > most; want = Math.Min(want, most);
                    }
                    want += esc[i] + (w.Front ? 0 : hold * k.HandBrake) + w.Jam;
                    double slow = (want + (g.Hit && fz > 0 ? g.Surface.Rolling * (w.Flat ? 6 : 1) * fz * r : 0.4)) / iw * dt;
                    w.Heat += (want * Math.Abs(w.Spin) / 4200 - (w.Heat - 25) * (0.004 + Math.Abs(speed) * 0.0006)) * dt;
                    w.Spin = Math.Abs(w.Spin) <= slow ? 0 : w.Spin - Math.Sign(w.Spin) * slow;
                }

                double we = rpm / RPM + te / k.EngineInertia * dt;
                if (gear != 0)
                {
                    double wg = 0, inv = 0, grab = k.Peak * 1.6; bool halt = false;
                    foreach (var w in Wheels) { wg += w.Drive * w.Spin * gear; inv += w.Drive * w.Drive * gear * gear / iw; halt |= w.Abs && w.Drive > 0; }
                    if (shifting > 0) grab = 0;
                    else if (!locked) grab = gas == 0 && !manual ? 0 : M.Clamp((we * RPM - (k.Idle * 1.05 + (k.Launch - k.Idle) * Throttle)) * 1.1, gas > 0 ? 12 : 0, k.Peak * 1.6);
                    if (!locked) grab = Math.Min(grab, Math.Max(12, cap));
                    if (halt) grab = 0;
                    if (input.Clutch > 0) grab *= 1 - M.Clamp(input.Clutch, 0, 1);
                    double pass = M.Clamp((we - wg) / (1 / k.EngineInertia + inv) / dt, -grab, grab), drive = pass * gear * (pass > 0 ? k.Efficiency : 1);
                    we -= pass / k.EngineInertia * dt;
                    foreach (var w in Wheels) w.Spin += drive * w.Drive / iw * dt;
                    foreach (var (i, j, still, part) in k.Locks)
                    {
                        Wheel a1 = Wheels[i], c1 = Wheels[j]; double most = still + part * Math.Abs(drive), t = M.Clamp((a1.Spin - c1.Spin) * iw / 2 / dt, -most, most);
                        a1.Spin -= t / iw * dt; c1.Spin += t / iw * dt;
                    }
                }
                Rpm = M.Clamp(we * RPM, 0, k.Redline * 1.15);

                double flow = b.V.Length;
                if (flow > 1)
                {
                    double lift = -0.6125 * speed * speed; V3 f = b.Y * (lift * k.LiftFront), h = b.Y * (lift * k.LiftRear);
                    force += f + h - b.V * (0.6125 * k.AeroDrag * flow);
                    torque += V3.Cross(b.Z * k.Front.Z, f) + V3.Cross(b.Z * k.Rear.Z, h);
                }
                if (touching) Crush.Step(hits, b, dt, ref force, ref torque);
                force += OutsideForce; torque += OutsideTorque;
                total += force; twist += torque;
                V3 a = force / k.Mass;
                b.V += (a + Gravity) * dt; b.P += b.V * dt;
                V3 wb = b.In(b.W), t2 = b.In(torque) - V3.Cross(wb, new V3(wb.X * I.X, wb.Y * I.Y, wb.Z * I.Z));
                wb += new V3(t2.X / I.X * dt, t2.Y / I.Y * dt, t2.Z / I.Z * dt);
                b.W = b.Out(wb);
                b.X = (b.X + V3.Cross(b.W, b.X) * dt).Unit;
                V3 y = b.Y + V3.Cross(b.W, b.Y) * dt;
                b.Y = (y - b.X * V3.Dot(y, b.X)).Unit;
                b.Z = V3.Cross(b.X, b.Y);
                Travelled += Math.Abs(speed) * dt;
                Accel = b.In(a) - new V3(0, G, 0);
                if (touching || Accel.Length > 25) foreach (var o in Occupants) o.Step(new V3(Accel.X, 0, Accel.Z), dt, touching ? Crush.Depth(o.Door > 0 ? 2 : 3).most : 0);
                else foreach (var o in Occupants) if (o.Awake > 0) o.Step(default, dt);
            }
            foreach (var w in Wheels) { double t = (w.Turn + w.Spin * time) % (2 * Math.PI); w.Turn = t < 0 ? t + 2 * Math.PI : t; }
            OutsideForce = OutsideTorque = default;
            Wear(time);
            return (total / n, twist / n);
        }

        /// <summary>What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres.</summary>
        void Wear(double dt)
        {
            if (Crush.Worst > 0.02)
            {
                double mean = Crush.Depth(0).mean; var front = Crush.Zones[0].Columns;
                if (mean > 0.18) Coolant = Math.Max(0, Coolant - dt * mean / 25);
                if (mean > 0.62) Alive = false;
                for (int i = 0; i < 2; i++)
                {
                    double deep = front[i == 1 ? 8 : 0].Bent; var w = Wheels[i];
                    w.Bent = Math.Max(Math.Abs(w.Bent), M.Clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.Left;
                    if (deep > 0.5) { w.Jam = 1500 * Math.Min(1, (deep - 0.5) * 8); w.Flat = true; }
                }
            }
            Temp += (90 + (1 - Coolant) * 160 - Temp) * dt * (0.01 + 0.03 * Rpm / 6000);
            if (Temp > 135) Alive = false;
        }
    }
}
