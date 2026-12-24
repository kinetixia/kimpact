// Where the bones of a person are while they walk, run, lie on the ground and stand up again.
using System;

namespace Kimpact
{
    public struct Bone { public V3 P; public Quat Q; }

    public sealed class PersonPose
    {
        /// <summary>Name, parent and place (share of the height) of every bone in the model of `kimpact model person`.</summary>
        public static readonly (string name, int up, double x, double y)[] Bones =
        {
            ("LowerTorso", -1, 0, 0.545), ("UpperTorso", 0, 0, 0.61), ("Head", 1, 0, 0.86),
            ("LeftUpperArm", 1, -0.115, 0.81), ("LeftLowerArm", 3, -0.115, 0.63), ("LeftHand", 4, -0.115, 0.487), ("LeftUpperLeg", 0, -0.052, 0.52), ("LeftLowerLeg", 6, -0.052, 0.285), ("LeftFoot", 7, -0.052, 0.05),
            ("RightUpperArm", 1, 0.115, 0.81), ("RightLowerArm", 9, 0.115, 0.63), ("RightHand", 10, 0.115, 0.487), ("RightUpperLeg", 0, 0.052, 0.52), ("RightLowerLeg", 12, 0.052, 0.285), ("RightFoot", 13, 0.052, 0.05)
        };
        const int N = 15; readonly Bone[] now = new Bone[N], last = new Bone[N]; readonly Quat[] turns = new Quat[N]; double time = new Random().NextDouble() * 9; bool floor;
        static double Mix(double a, double b, double t) => a + (b - a) * t;
        static double Smooth(double a, double b, double x) { double t = M.Clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
        static Quat Rx(double a) => new Quat(Math.Sin(a / 2), 0, 0, Math.Cos(a / 2));
        static Quat Rz(double a) => new Quat(0, 0, Math.Sin(a / 2), Math.Cos(a / 2));
        static double Part(double x) => x - Math.Floor(x);

        /// <summary>Bones in the world, once a frame.</summary>
        public Bone[] Update(Person p, double dt)
        {
            time += dt; double h = p.Height;
            if (p.Limbs != null)
            {
                Loose(p, h); Array.Copy(now, last, N); floor = true;
                return now;
            }
            V3 v = p.Gait.Velocity, l = p.Gait.Lean, at = p.Walker.P - new V3(0, h / 2); double c = Math.Cos(p.Angle), s = Math.Sin(p.Angle);
            V3 hips = Stride(Math.Sqrt(v.X * v.X + v.Z * v.Z), p.Phase, l.X * s + l.Z * c, -(l.X * c - l.Z * s), p.Legs, h);
            Quat q0 = Quat.Heading(p.Angle);
            for (int i = 0; i < N; i++)
            {
                var (_, up, x, y) = Bones[i];
                now[i] = up < 0 ? new Bone { P = at + q0 * hips, Q = q0 * turns[i] } : new Bone { P = now[up].P + now[up].Q * new V3((x - Bones[up].x) * h, (y - Bones[up].y) * h), Q = now[up].Q * turns[i] };
            }
            if (p.Rising > 0 && floor) { double t = 1 - Math.Pow(p.Rising / 1.4, 1.6); for (int i = 0; i < N; i++) now[i] = new Bone { P = last[i].P + (now[i].P - last[i].P) * t, Q = Slerp(last[i].Q, now[i].Q, t) }; }
            else floor = false;
            return now;
        }
        static Quat Slerp(Quat a, Quat b, double t)
        {
            double s = a.X * b.X + a.Y * b.Y + a.Z * b.Z + a.W * b.W < 0 ? -1 : 1, x = Mix(a.X, b.X * s, t), y = Mix(a.Y, b.Y * s, t), z = Mix(a.Z, b.Z * s, t), w = Mix(a.W, b.W * s, t), l = Math.Sqrt(x * x + y * y + z * z + w * w);
            return l > 0 ? new Quat(x / l, y / l, z / l, w / l) : a;
        }
        void Loose(Person p, double h)
        {
            for (int i = 0; i < N; i++)
            {
                var (name, up, x, y) = Bones[i]; Limb limb = Array.Find(p.Limbs, l => l.Name == name);
                if (limb != null) { Quat q = limb.Body.Q; now[i] = new Bone { P = limb.Body.P + q * (new V3(x * h, y * h) - limb.Rest), Q = q }; }
                else now[i] = new Bone { P = now[up].P + now[up].Q * new V3((x - Bones[up].x) * h, (y - Bones[up].y) * h), Q = name.EndsWith("Foot") ? now[up].Q * Rx(-0.45) : now[up].Q };
            }
        }
        /// <summary>A planted foot moves back exactly as fast as the person moves forward, so it does not slide.</summary>
        V3 Stride(double speed, double phase, double leanX, double leanZ, double limp, double h)
        {
            double go = Smooth(0.05, 0.5, speed), run = Smooth(2, 3.2, speed), thigh = 0.235 * h, shin = 0.235 * h, step = Math.Max(0.5, (0.72 * Math.Sqrt(Math.Max(speed, 0.2) / 1.35) + 0.35 * run) * h), duty = Mix(0.62, 0.36, run), f = Part(phase / step);
            double ride = 0.0025 * h + go * (0.014 * h + 0.03 * h * run), bob = go * Mix(0.013, -0.028, run) * h * Math.Cos(4 * Math.PI * (f - duty / 2)), sway = go * 0.016 * h * (1 - run) * Math.Sin(2 * Math.PI * (f - 0.06)), twist = go * Mix(0.09, 0.16, run) * Math.Cos(2 * Math.PI * f), bend = M.Clamp(leanX, -0.3, 0.3);
            V3 hips = new V3(sway, 0.545 * h - ride + bob * 0.8);
            turns[0] = Quat.Heading(-twist * 0.6) * Rx(bend * 0.45 - 0.03 * go - 0.06 * run);
            turns[1] = Quat.Heading(twist * 1.5) * (Rx(bend * 0.6 - 0.02 * go - 0.09 * run + 0.008 * Math.Sin(time * 1.5)) * Rz(M.Clamp(leanZ, -0.3, 0.3)));
            turns[2] = Quat.Heading(-twist * 0.8) * Rx(-bend * 0.6 + 0.05 * go + 0.13 * run);
            for (int side = 0; side < 2; side++)
            {
                int k = side * 2 - 1, b = 3 + side * 6; double t = Part(f + side * 0.5), far = duty * step / 2, hurt = k > 0 ? 1 - 0.5 * limp : 1, z, y = 0, tip;
                if (t < duty) { double q = t / duty; z = Mix(-far, far, q); tip = go * (0.32 * (1 - Smooth(0, 0.18, q)) * (1 - run) - Mix(0.55, 0.85, run) * Smooth(0.62, 1, q)); }
                else { double q = (t - duty) / (1 - duty), e = q * q * (3 - 2 * q); z = Mix(far, -far, e); y = (Math.Sin(Math.PI * q) * Mix(0.055, 0.2, run) * h + 0.1 * h * run * Math.Sin(Math.PI * Math.Min(1, q * 1.4))) * go * hurt; tip = go * Mix(-Mix(0.55, 0.85, run) * (1 - q), 0.3 * q, q); }
                z *= go * hurt;
                // The heel lifts the ankle when the foot rolls over the toes.
                V3 to = new V3(0, 0.05 * h + y + (tip < 0 ? Math.Sin(-tip) * 0.1 * h : 0) - (hips.Y - 0.025 * h), z + (tip < 0 ? -Math.Sin(-tip) * 0.03 * h : 0)); double l = Math.Min(to.Length, (thigh + shin) * 0.9985);
                double a = Math.Atan2(-to.Z, -to.Y), inner = Math.Acos(M.Clamp((thigh * thigh + l * l - shin * shin) / (2 * thigh * l), -1, 1)), knee = Math.PI - Math.Acos(M.Clamp((thigh * thigh + shin * shin - l * l) / (2 * thigh * shin), -1, 1)), swing = -Math.Cos(2 * Math.PI * (t - 0.02));
                turns[b] = Rz(k * (0.075 + 0.05 * run)) * Rx(go * swing * Mix(0.36, 0.75, run) - 0.1 * run + 0.015 * Math.Sin(time * 1.5 + k)); turns[b + 1] = Rx(Mix(0.17, Mix(0.3, 1.5, run), go) + go * 0.16 * swing); turns[b + 2] = Rx(0.08);
                // The pelvis tilts, the legs must not.
                turns[b + 3] = turns[0].Inverse * (Rz(-Math.Asin(M.Clamp(sway / (0.52 * h), -0.2, 0.2)) + k * 0.02 * (1 - go)) * Rx(a + inner)); turns[b + 4] = Rx(-knee); turns[b + 5] = Rx(tip - (a + inner - knee));
            }
            return hips;
        }
    }
}
