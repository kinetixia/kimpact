// What a blow does to a person, how heavy each part of the body is, how far joints bend, and a
// person in a seat while the car stops around them. The curves come from crash research and give
// the risk for an average adult. They make a game believable. They are no tool for judging real accidents.
using System;
using System.Collections.Generic;

namespace Kimpact
{
    public struct Harm { public double Damage, Legs, Stunned, Death; public bool Down; }

    public static class Injury
    {
        static double Logistic(double a, double b, double x) => 1 / (1 + Math.Exp(a - b * x));
        static double From0(double a, double b, double x) => Math.Max(0, Logistic(a, b, x) - Logistic(a, b, 0));
        static double Normal(double z)
        {
            double t = 1 / (1 + 0.2316419 * Math.Abs(z)), tail = 0.3989423 * Math.Exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
            return z > 0 ? 1 - tail : tail;
        }
        // Serious injury (AIS 3+): HIC15 by the NCAP curve in 73 FR 40016, and peak chest acceleration in g.
        public static double Head(double hic) => hic <= 1 ? 0 : Normal((Math.Log(hic) - 7.45231) / 0.73998);
        public static double Chest(double g) => From0(3.1493, 0.063, g);
        // Death and severe injury (AIS 4+) of a pedestrian at an impact speed in km/h, fitted to Tefft 2011.
        public static double Pedestrian(double kmh) => From0(5.06, 0.0759, kmh) / (1 - Logistic(5.06, 0.0759, 0));
        public static double PedestrianSevere(double kmh) => From0(4.55, 0.0915, kmh) / (1 - Logistic(4.55, 0.0915, 0));
        // Half of adults die from about 15 m (17 m/s).
        public static double Fall(double speed) => From0(7.5, 0.444, speed);
        public static double Any(double a, double b) => 1 - (1 - a) * (1 - b);
        public static double Damage(double death, double serious) => Math.Min(100, death * 200 + serious * 25);
    }

    /// <summary>Degrees. Bend: a hinge from straight to fully bent, + is forward. Otherwise a cone around the tilt (forward, outward). Strong: what trained muscles hold, in Nm.</summary>
    public sealed class JointSpec { public double[] Bend, Tilt; public double Cone, Strong, Slack; }

    public static class Human
    {
        // Share of body weight, men, de Leva 1996.
        public const double Head = 0.0694, UpperTorso = 0.3229, LowerTorso = 0.1117, UpperArm = 0.0271, LowerArm = 0.0162, Hand = 0.0061, UpperLeg = 0.1416, LowerLeg = 0.0433, Foot = 0.0137;
        public static readonly Dictionary<string, JointSpec> Joints = new Dictionary<string, JointSpec>
        {
            ["Neck"] = new JointSpec { Tilt = new double[] { 0, 0 }, Cone = 50, Strong = 25, Slack = 1.5 }, ["Waist"] = new JointSpec { Tilt = new double[] { 12, 0 }, Cone = 32, Strong = 160, Slack = 8 },
            ["Shoulder"] = new JointSpec { Tilt = new double[] { 55, 40 }, Cone = 92, Strong = 60, Slack = 1.5 }, ["Elbow"] = new JointSpec { Bend = new double[] { 0, 145 }, Strong = 55, Slack = 0.8 },
            ["Hip"] = new JointSpec { Tilt = new double[] { 48, 8 }, Cone = 64, Strong = 180, Slack = 3 }, ["Knee"] = new JointSpec { Bend = new double[] { -140, 0 }, Strong = 170, Slack = 1.5 }
        };
        /// <summary>Muscle tone after a blow, 0 limp to 1 braced.</summary>
        public static double Tone(double since, double stunned) => since < 0.12 ? 0.05 : since < stunned ? 0.03 : Math.Min(0.35, 0.03 + (since - stunned) * 0.25);
        /// <summary>After a push that changed the speed by `push` m/s: 0 stands, -1 falls, more: that many steps to catch it.</summary>
        public static int Balance(double push, double height = 1.75, double weak = 0)
        {
            double tip = push / Math.Sqrt(M.G / (height * 0.55)), reach = 0.36 * height * (1 - 0.6 * M.Clamp(weak, 0, 1));
            return tip < 0.1 ? 0 : tip < reach * 1.6 ? (int)Math.Ceiling((tip - 0.1) / (reach * 0.55)) : -1;
        }
        public static Harm Landing(double speed)
        {
            double over = Math.Max(0, speed - 5), death = over > 0 ? Injury.Fall(speed) : 0, legs = M.Clamp(over / 7, 0, 1);
            return new Harm { Damage = Injury.Damage(death, legs * 0.8), Legs = legs, Stunned = legs * 2.5, Down = speed > 6.5, Death = death };
        }
        public static Harm Struck(double speed)
        {
            double kmh = speed * 3.6, death = Injury.Pedestrian(kmh), severe = Injury.PedestrianSevere(kmh);
            return new Harm { Damage = Injury.Damage(death, severe), Legs = M.Clamp((kmh - 12) / 40, 0, 1), Stunned = M.Clamp(severe * 6, 0, 6), Down = kmh > 7, Death = death };
        }
        public static Harm Seated(Occupant o)
        {
            double serious = Injury.Any(Injury.Head(o.Hic), Injury.Chest(o.ChestG)), death = Injury.Any(Injury.Head(o.Hic * 0.45), Math.Max(0, Injury.Chest(o.ChestG * 0.7) - 0.12));
            if (o.Ejected.HasValue) death = Injury.Any(death, 0.35);
            return new Harm { Damage = o.HeadG < 25 && o.ChestG < 22 ? 0 : Injury.Damage(death, serious), Stunned = Math.Min(6, o.Hic / 250), Death = death };
        }
    }

    /// <summary>Walking with weight: the speed that the legs can deliver.</summary>
    public sealed class Gait
    {
        public V3 Velocity, Lean;
        public V3 Step(V3 want, double dt, double grip = 1, double hurt = 0)
        {
            double limp = 1 - 0.65 * M.Clamp(hurt, 0, 1);
            want *= limp;
            V3 gap = want - Velocity; double need = gap.Length; bool slowing = V3.Dot(want, Velocity) < V3.Dot(Velocity, Velocity) * 0.98;
            double most = Math.Min(slowing ? 8 : 6, 0.85 * M.G * grip) * limp;
            V3 change = need > 1e-4 ? gap * (Math.Min(need, most * dt) / need) : default;
            Velocity += change;
            V3 lean = change * (0.55 / Math.Max(dt, 1e-4) / M.G);
            if (lean.Length > 0.35) lean *= 0.35 / lean.Length;
            Lean += (lean - Lean) * Math.Min(1, dt * 9);
            return Velocity;
        }
    }

    public sealed class Occupant
    {
        const double ChestKg = 38, HeadKg = 4.6, G = M.G, Sub = 1.0 / 1920; const int Window = 28;
        public bool Belted = true, Airbag = true, Glass; public double Door = -1;
        public V3 Chest, ChestSpeed, Head, HeadSpeed; public double Awake, Fired = -1, Hic, ChestG, HeadG; public V3? Ejected;
        readonly List<double> trace = new List<double>();

        static double Pad(double way, double speed, double stiff, double limit) { if (way <= 0) return 0; double f = Math.Min(stiff * way, limit); return speed > 0 ? f : f * 0.15; }
        void Track(double g)
        {
            trace.Add(g);
            if (trace.Count > Window + 1) trace.RemoveAt(0);
            if (g < 20 && HeadG < 20) return;
            double sum = 0;
            for (int i = trace.Count - 2; i >= 0; i--) { sum += (trace[i] + trace[i + 1]) / 2 * Sub; double t = (trace.Count - 1 - i) * Sub; Hic = Math.Max(Hic, t * Math.Pow(sum / t, 2.5)); }
        }
        /// <summary>a: what an accelerometer in the car reads, in the axes of the car, without gravity.</summary>
        public void Step(V3 a, double dt, double dent = 0)
        {
            if (a.Length > 3 * G) Awake = 0.25;
            if (Awake <= 0 || Ejected.HasValue) return;
            Awake -= dt;
            if (Airbag && Fired < 0 && a.Z > 12 * G) Fired = 0;
            int steps = Math.Max(1, (int)Math.Floor(dt / Sub + 0.5)); double h = dt / steps;
            for (int n = 0; n < steps; n++)
            {
                if (Fired >= 0) Fired += h;
                bool bag = Fired > 0.02; double way = -Chest.Z, speed = -ChestSpeed.Z, side = Chest.X * Door, sideSpeed = ChestSpeed.X * Door, fz = 0, fx = 0;
                if (Belted)
                {
                    fz += Pad(way - 0.01, speed, 110e3, 10.5e3);
                    fx -= Door * (Pad(side - 0.03, sideSpeed, 25e3, 3e3) - Pad(-side - 0.03, -sideSpeed, 25e3, 3e3));
                    if (bag) fz += Pad(way - 0.12, speed, 60e3, 6e3);
                }
                else fz += Pad(way, speed, 5e3, 1e3) + Pad(way - 0.3, speed, bag ? 95e3 : 160e3, bag ? 19e3 : 17e3);
                fz -= Pad(-way, -speed, 80e3, 25e3);
                double gap = Math.Max(0.02, 0.13 - dent);
                fx -= Door * Pad(side - gap, sideSpeed, 150e3, 20e3);
                fx += Door * Pad(-side - 0.6, -sideSpeed, 100e3, 15e3);
                double fy = -Chest.Y * 40e3 - ChestSpeed.Y * 900;
                V3 rel = Head - Chest, neck = rel * -(900 + Math.Max(0, rel.Length - 0.12) * 14e3) - (HeadSpeed - ChestSpeed) * 28;
                double hz = 0, hx = 0, headWay = -Head.Z, headSpeed = -HeadSpeed.Z;
                if (bag) hz += Pad(headWay - 0.12, headSpeed, 12e3, Belted ? 2.3e3 : 1.6e3);
                if (headWay > 0.52)
                {
                    if (!Belted && headSpeed > 11 && !Glass) Glass = true;
                    hz += Pad(headWay - 0.52, headSpeed, 260e3, 9e3);
                    if (Glass && headWay > 0.6 && speed > 5) Ejected = ChestSpeed;
                }
                hz -= Pad(-headWay - 0.05, -headSpeed, 40e3, 12e3);
                hx -= Door * Pad(Head.X * Door - (gap + 0.06), HeadSpeed.X * Door, 220e3, 14e3);
                V3 push = new V3(fx, fy, fz) - neck, pull = new V3(hx, 0, hz) + neck;
                ChestSpeed += (push / ChestKg - a) * h; HeadSpeed += (pull / HeadKg - a) * h;
                Chest += ChestSpeed * h; Head += HeadSpeed * h;
                ChestG = Math.Max(ChestG, push.Length / ChestKg / G);
                double g = pull.Length / HeadKg / G;
                HeadG = Math.Max(HeadG, g);
                Track(g);
            }
            if (Awake <= 0) { Chest = ChestSpeed = Head = HeadSpeed = default; trace.Clear(); Fired = -1; Airbag = false; }
        }
    }
}
