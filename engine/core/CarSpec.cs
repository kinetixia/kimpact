// From the numbers of a data sheet to a whole car.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace Kimpact
{
    /// <summary>A data sheet. Metres, kilograms, kW, Nm. Leave out what you do not know, except the first two lines.</summary>
    public sealed class CarCard
    {
        public string Name = "Car", Body = "hatch", Tyre, Drive = "fwd"; public double[] Gears; public double[][] TorqueCurve;
        public double Mass, Wheelbase, Track, Length, Width, Height, Kw, Nm, Redline, Final;
        public bool Turbo, Electric, Abs = true, Tc = true, Esc = true, Airbag = true;
        public double Front = 0.55, Grip = 1.02, GripSide = 0.86, Idle = 800, Travel = 0.09, TyreStiffness = 230e3, Ride = 1.35, BarFront = 0.55, Lsd, Split = 0.4, Scale = 1, Shift = 0.2, Lock = 35, SteerRate = 80, Assist = 0.55, Cd = 0.31, LiftFront = 0.05, LiftRear = 0.08, CrushFront = 0.9, Crush56 = 0.6;
        public double? ComHeight, PowerAt, TorqueAt, Launch, Reverse, Efficiency, Area, Overhang, BarRear;
    }

    public sealed class Axle { public double Track, Z, Mount, Rest, Free, Longest, Shortest, Spring, Bump, Rebound, Bar, Load, Camber, Link, Brake; }

    public sealed class CarSpec
    {
        internal const double Rpm = 9.5493;
        public CarCard Card; public double Mass, Wheelbase, ComHeight; public V3 Inertia, Size; public Axle Front, Rear; public TireSpec Tire; public CrushSpec Crush;
        // Engine
        public double[][] Torque; public double Peak, Idle, Redline, Launch, EngineInertia, Drag0, Drag1, Lag, Scale;
        // Gearbox and differentials: the two wheels, the torque that always locks them, and its share of the drive.
        public double[] Ratios, Driven; public double Final, Reverse, Shift, Efficiency; public List<(int a, int b, double still, double part)> Locks = new List<(int, int, double, double)>();
        public double HandBrake, Lock, SteerRate, Assist, AeroDrag, LiftFront, LiftRear;
        public const double Ackermann = 0.8, Calm = 27;

        static double[][] Curve(CarCard k)
        {
            if (k.TorqueCurve != null) return k.TorqueCurve;
            double red = k.Redline, watts = k.Kw * 1000, full = watts / k.Nm * Rpm;
            double[] P(double n, double t) => new[] { n, t };
            if (k.Electric) return new[] { P(1, k.Nm), P(full, k.Nm) }.Concat(Enumerable.Range(1, 6).Select(i => { double n = full + (red - full) * i / 6; return P(n, watts * (1 - 0.1 * i / 6) / n * Rpm); })).ToArray();
            double at = k.PowerAt ?? red * 0.88;
            if (k.Turbo) { double from = Math.Max(k.Idle * 1.8, 1500), top = Math.Max(at, full + 100); return new[] { P(k.Idle, k.Nm * 0.5), P(from, k.Nm), P(Math.Max(from + 200, Math.Min(full, at)), k.Nm), P(top, watts / top * Rpm), P(red, watts / red * Rpm * 0.92) }; }
            double peak = k.TorqueAt ?? red * 0.62;
            return new[] { P(k.Idle, k.Nm * 0.66), P(peak * 0.55, k.Nm * 0.88), P(peak, k.Nm), P(at, watts / at * Rpm), P(red, watts / red * Rpm * 0.9) };
        }
        /// <summary>What is wrong with a card, or null.</summary>
        public static string Check(CarCard k)
        {
            if (k.Tyre == null) return "Tyre is missing.";
            if (k.Gears == null || k.Gears.Length == 0) return "A car needs at least one gear.";
            foreach (var (name, v, lo, hi) in new[] { ("Mass", k.Mass, 300, 40000.0), ("Wheelbase", k.Wheelbase, 1.4, 7), ("Track", k.Track, 0.9, 2.6), ("Length", k.Length, 2, 13), ("Width", k.Width, 1.1, 2.6), ("Height", k.Height, 0.9, 4), ("Kw", k.Kw, 5, 1500), ("Nm", k.Nm, 20, 3000), ("Redline", k.Redline, 1500, 25000), ("Final", k.Final, 0.5, 20) }) if (!(v >= lo && v <= hi)) return $"{name} is {v}. It has to lie between {lo} and {hi}. Lengths are in metres, mass in kilograms.";
            if (k.Wheelbase >= k.Length) return "The wheelbase has to be shorter than the car.";
            return k.Drive == "fwd" || k.Drive == "rwd" || k.Drive == "awd" ? null : "Drive is fwd, rwd or awd.";
        }
        public CarSpec(CarCard k)
        {
            var problem = Check(k); if (problem != null) throw new ArgumentException($"{k.Name}: {problem}");
            var t = Regex.Match(k.Tyre, @"^(\d+)/(\d+)\s*[ZR]+\s*(\d+)$");
            if (!t.Success) throw new ArgumentException($"Write the tyre size like 225/45 R17, not \"{k.Tyre}\".");
            double N(int i) => double.Parse(t.Groups[i].Value, CultureInfo.InvariantCulture);
            const double G = M.G;
            double width = N(1) / 1000, radius = N(3) * 0.0127 + width * N(2) / 100, share = k.Front, L = k.Wheelbase, up = k.ComHeight ?? M.Clamp(k.Height * 0.37, 0.4, 1.4), zf = -L * (1 - share), zr = L * share, m = k.Mass, hub = 32 + 20 * radius, grip = k.Grip;
            Axle Make(bool front)
            {
                double load = m * G * (front ? share : 1 - share) / 2, hz = k.Ride * (front ? 1 : 1.12), sprung = load / G - hub, spring = sprung * Math.Pow(2 * Math.PI * hz, 2), critical = 2 * Math.Sqrt(spring * sprung), rest = 0.45;
                return new Axle { Track = k.Track, Z = front ? zf : zr, Mount = radius - load / k.TyreStiffness - up + rest, Rest = rest, Free = rest + sprung * G / spring, Longest = rest + k.Travel, Shortest = rest - k.Travel, Spring = spring, Bump = critical * 0.24, Rebound = critical * 0.42, Bar = spring * (front ? k.BarFront : k.BarRear ?? (k.Drive == "fwd" ? 0.7 : 0.3)), Load = load, Camber = 0.012, Link = 0.12 * up };
            }
            Front = Make(true); Rear = Make(false);
            double move = m * G * 1.1 * up / L / 2;
            Front.Brake = (Front.Load + move) * grip * 1.35 * radius; Rear.Brake = Math.Max(Rear.Load - move, Rear.Load * 0.3) * grip * 1.35 * radius;
            double split = k.Drive == "fwd" ? 1 : k.Drive == "rwd" ? 0 : k.Split;
            if (split > 0) Locks.Add((0, 1, 15, k.Drive == "fwd" ? k.Lsd : k.Lsd * 0.5));
            if (split < 1) Locks.Add((2, 3, 15, k.Lsd));
            if (k.Drive == "awd") { Locks.Add((0, 2, 60, 0.12)); Locks.Add((1, 3, 60, 0.12)); }
            const double v56 = 56 / 3.6;
            ZoneSpec Z(double depth, double at, double start) { double b = start * m * G; return new ZoneSpec { Depth = depth, Base = b, Rate = Math.Max(2e5, 2 * (0.5 * m * v56 * v56 - b * at) / (at * at)) }; }
            double overhang = k.Overhang ?? (k.Length - L) * 0.47, size = Math.Min(k.Length / 4.3, 1.2);
            Card = k; Mass = m; Wheelbase = L; ComHeight = up; Inertia = new V3(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, m * Math.Pow(0.335 * k.Width, 2)); Size = new V3(k.Width, k.Height, k.Length);
            Tire = new TireSpec { Radius = radius, Width = width, Grip = grip, SlipX = 0.1, SlipY = 0.135, Sense = 0.09, Side = k.GripSide, Load = m * G / 4, Stiffness = k.TyreStiffness, Pressure = 230, Mass = hub, Inertia = 0.75 * (hub * 0.5) * radius * radius };
            Torque = Curve(k); Peak = Torque.Max(p => p[1]); Idle = k.Electric ? 0 : k.Idle; Redline = k.Redline; Launch = k.Launch ?? (k.Turbo ? 2300 : k.Redline * 0.42); EngineInertia = k.Electric ? 0.06 : 0.11 + 0.0002 * Peak;
            Drag0 = k.Electric ? Peak * 0.12 : 8 + Peak * 0.03; Drag1 = k.Electric ? 0 : 0.0045 * (Peak / 200); Lag = k.Turbo ? 0.35 : 0; Scale = k.Scale;
            Ratios = k.Gears; Final = k.Final; Reverse = k.Reverse ?? k.Gears[0] * 0.95; Shift = k.Gears.Length == 1 ? 0 : k.Shift; Efficiency = k.Efficiency ?? (k.Drive == "awd" ? 0.9 : 0.93);
            Driven = new[] { split / 2, split / 2, (1 - split) / 2, (1 - split) / 2 }; HandBrake = Rear.Load * 1.25 * grip * radius;
            Lock = k.Lock * Math.PI / 180; SteerRate = k.SteerRate * Math.PI / 180; Assist = k.Assist; AeroDrag = k.Cd * (k.Area ?? 0.83 * k.Width * k.Height); LiftFront = k.LiftFront; LiftRear = k.LiftRear;
            Crush = new CrushSpec { Width = k.Width, Height = k.Height, Nose = -zf + overhang, Tail = k.Length - L - overhang + zr, Low = 0.5 - up, High = 0.82 - up, Lip = 0.26, CellUp = 0.18 + k.Height * 0.31 - up + 0.05, Front = Z(k.CrushFront * size, k.Crush56, 7), Rear = Z(0.75 * size, 0.65, 5), Side = new ZoneSpec { Depth = 0.24, Base = 9 * m * G, Rate = 1.1e6 } };
        }
    }
}
