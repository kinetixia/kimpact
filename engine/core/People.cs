// People who walk, stagger, swim, fall and get hurt.
using System;
using System.Collections.Generic;

namespace Kimpact
{
    /// <summary>Rest: where the limb is on a person who stands straight, from the feet.</summary>
    public sealed class Limb : Solid { public string Name; public V3 Rest; public Person Person; }
    public sealed class Person
    {
        public double Height, Mass, Health = 100, Legs, Angle, Phase, Wet; public object View;
        /// <summary>Where the person wants to go, in m/s. Walking is about 1.4, running 5.</summary>
        public V3 Want;
        /// <summary>The loose body, or null while the person is on their feet. The first one is the hip.</summary>
        public Limb[] Limbs; public IBody Walker; public bool Standing { get; internal set; }
        internal readonly Gait Gait = new Gait(); internal double Falling, Stagger, Rising, Since, Stunned, Still; internal JointState[] Joints;
        /// <summary>The middle of the body, on their feet or on the ground.</summary>
        public V3 Middle => Limbs != null ? Limbs[0].Body.P : Walker.P;
        public V3 Speed => Limbs != null ? Limbs[0].Body.V : Gait.Velocity;
    }
    internal struct JointState { public IBody A, C; public JointSpec K; public double Out; }

    public sealed partial class World
    {
        /// <summary>position: the feet. angle: around y in radians, 0 looks along -z.</summary>
        public Person AddPerson(V3 position, double angle = 0, double height = 1.76, double mass = 75)
        {
            var p = new Person { Angle = angle, Height = height, Mass = mass };
            Walk(p, position); People.Add(p);
            return p;
        }
        void Walk(Person p, V3 feet) => p.Walker = Engine.Create(new BodySpec { Name = "Person", Mass = p.Mass, Friction = 0, P = feet + new V3(0, p.Height / 2), NoTurn = true, NoSleep = true, Tag = p, Parts = { new Part { Form = Form.Capsule, Size = new V3(0.48, p.Height, 0.48), Group = Group.Walker } } });
        public void Remove(Person p)
        {
            if (!People.Remove(p)) return;
            if (p.Limbs != null) foreach (var l in p.Limbs) l.Body.Remove(); else p.Walker.Remove();
        }
        /// <summary>harm: as Matter.Blow, Human.Struck or Human.Landing return it.</summary>
        public void Injure(Person p, Harm harm)
        {
            if (harm.Down && p.Limbs == null) Fall(p, null, Math.Max(0.6, harm.Stunned));
            if (harm.Damage < 0.5) return;
            p.Health = Math.Max(0, p.Health - harm.Damage); p.Legs = Math.Max(p.Legs, harm.Legs);
            PersonHurt?.Invoke(p, harm);
        }
        void Live(Person p, double dt)
        {
            if (p.Rising > 0) p.Rising = Math.Max(0, p.Rising - dt);
            if (p.Limbs != null) { Lie(p, dt); return; }
            V3 at = p.Walker.P, v = p.Walker.V; var foot = Engine.Cast(at, new V3(0, -1), p.Height / 2 + 0.12, p.Walker, Group.World | Group.Cell | Group.Light);
            // A car about to hit: become a body now, so that the blow meets limbs and not a post.
            foreach (var car in Cars)
            {
                var b = FrameOf(car.Body); var k = car.Spec.Crush; V3 l = b.In(at - b.P), c = b.In(b.V - v), lv = new V3(c.X, 0, c.Z), ahead = new V3(l.X - lv.X * dt * 2, l.Y, l.Z - lv.Z * dt * 2);
                bool Inside(V3 q) => Math.Abs(q.X) < k.Width / 2 + 0.24 && q.Z > -k.Nose - 0.24 && q.Z < k.Tail + 0.24 && Math.Abs(q.Y) < 1.8;
                if (!Inside(ahead) && !Inside(l)) continue;
                double speed = lv.Length;
                if (speed < 1.4)
                {
                    // Slow cars just push people aside.
                    V3 side = Math.Abs(l.X) > k.Width / 2 - 0.1 ? b.X * Math.Sign(l.X) : b.Z * Math.Sign(l.Z);
                    if (Inside(l)) p.Walker.V = side * (speed + 0.6) + new V3(0, v.Y);
                    continue;
                }
                var harm = Human.Struck(speed);
                Fall(p, v, harm.Stunned); harm.Down = false; Injure(p, harm);
                return;
            }
            V3 flat = new V3(v.X, 0, v.Z); var pool = WaterAt(at, p.Height / 2); double deep = pool != null ? M.Clamp((pool.Max.Y - at.Y + p.Height / 2) / p.Height, 0, 1) : 0;
            p.Wet = deep;
            if (deep > 0.45) p.Falling = Math.Min(p.Falling, 4);
            if (deep > 0.78)
            {
                // Swimming: the head stays up, slow strokes.
                p.Standing = false;
                V3 want = p.Want * (0.6 / Math.Max(1, p.Want.Length)) + pool.Flow; double up = M.Clamp((pool.Max.Y - p.Height * 0.36 - at.Y) * 2.5, -1.2, 1.2), k = 1 - Math.Exp(-dt * 2.5);
                p.Walker.V = new V3(v.X + (want.X - v.X) * k, v.Y + (up - v.Y) * (1 - Math.Exp(-dt * 6)) + M.G * dt, v.Z + (want.Z - v.Z) * k);
                p.Gait.Velocity = flat; p.Phase += dt * 0.7;
                return;
            }
            if (!foot.Hit) { p.Standing = false; p.Falling = Math.Max(p.Falling, -v.Y); p.Gait.Velocity = flat; return; }
            if (!p.Standing && p.Falling > 4)
            {
                var harm = Human.Landing(p.Falling); p.Falling = 0; p.Standing = true;
                if (harm.Down) Fall(p, flat, harm.Stunned);
                harm.Down = false; Injure(p, harm);
                if (p.Limbs != null) return;
            }
            p.Standing = true; p.Falling = 0;
            // A push that the legs did not ask for.
            double push = (flat - p.Gait.Velocity).Length;
            if (push > 1.5)
            {
                int steps = Human.Balance(push, p.Height, p.Legs);
                if (steps < 0) { Fall(p, v); return; }
                if (steps > 0) p.Stagger = steps * 0.32;
                p.Gait.Velocity = flat;
            }
            p.Stagger = Math.Max(0, p.Stagger - dt);
            V3 now = p.Gait.Step(p.Health <= 0 || p.Rising > 0 ? default : p.Stagger > 0 ? p.Gait.Velocity * 0.6 : deep > 0.1 ? p.Want * (1 - 0.75 * deep) : p.Want, dt, Math.Min(1, SurfaceOf(foot).Grip), p.Legs);
            p.Walker.V = new V3(now.X, M.Clamp((p.Height / 2 - foot.T) * 12, -3, 3), now.Z);
            if (now.Length > 0.2) { double d = Math.Atan2(-now.X, -now.Z) - p.Angle; d = Math.Atan2(Math.Sin(d), Math.Cos(d)); p.Angle += M.Clamp(d, -7 * dt, 7 * dt); }
            p.Phase += now.Length * dt;
        }

        /// <summary>From standing to a loose body.</summary>
        public void Fall(Person p, V3? velocity = null, double stunned = 0.6)
        {
            if (p.Limbs != null) return;
            double h = p.Height; V3 feet = p.Walker.P - new V3(0, h / 2), v = velocity ?? p.Walker.V; var q = Quat.Heading(p.Angle); var limbs = new Dictionary<string, Limb>(); var joints = new List<JointState>();
            p.Walker.Remove(); p.Walker = null;
            void Bone(string name, double y, double x, double half, double r, double share)
            {
                var l = new Limb { Name = name, Rest = new V3(x * h, y * h), Person = p, Was = v };
                l.Body = Engine.Create(new BodySpec { Name = name, Mass = share * p.Mass, Friction = 0.62, AngularDamp = 0.6, P = feet + q * l.Rest, Q = q, V = v, Fast = true, Contacts = true, Tag = l, Parts = { new Part { Form = Form.Capsule, Size = new V3(2 * r * h, 2 * (half + r) * h, 2 * r * h), Group = Group.Person } } });
                limbs[name] = l;
            }
            void Joint(string name, string a, string c, double x, double y)
            {
                var k = Human.Joints[name.Replace("Left", "").Replace("Right", "")]; IBody A = limbs[a].Body, C = limbs[c].Body;
                Engine.Join(A, C, feet + q * new V3(x * h, y * h), q * new V3(1), k.Bend != null, k.Bend?[0] ?? 0, k.Bend?[1] ?? 0);
                joints.Add(new JointState { A = A, C = C, K = k, Out = name.StartsWith("Left") ? -1 : 1 });
            }
            Bone("LowerTorso", 0.545, 0, 0.02, 0.075, Human.LowerTorso); Bone("UpperTorso", 0.72, 0, 0.055, 0.085, Human.UpperTorso); Bone("Head", 0.935, 0, 0.015, 0.05, Human.Head);
            Joint("Waist", "LowerTorso", "UpperTorso", 0, 0.61); Joint("Neck", "UpperTorso", "Head", 0, 0.86);
            foreach (var (side, k) in new[] { ("Left", -1), ("Right", 1) })
            {
                Bone(side + "UpperArm", 0.735, k * 0.115, 0.065, 0.026, Human.UpperArm); Bone(side + "LowerArm", 0.55, k * 0.115, 0.075, 0.02, Human.LowerArm + Human.Hand);
                Bone(side + "UpperLeg", 0.4, k * 0.052, 0.085, 0.042, Human.UpperLeg); Bone(side + "LowerLeg", 0.165, k * 0.052, 0.1, 0.03, Human.LowerLeg + Human.Foot);
                Joint(side + "Shoulder", "UpperTorso", side + "UpperArm", k * 0.115, 0.81); Joint(side + "Elbow", side + "UpperArm", side + "LowerArm", k * 0.115, 0.63);
                Joint(side + "Hip", "LowerTorso", side + "UpperLeg", k * 0.052, 0.52); Joint(side + "Knee", side + "UpperLeg", side + "LowerLeg", k * 0.052, 0.285);
            }
            p.Limbs = new Limb[limbs.Count]; limbs.Values.CopyTo(p.Limbs, 0); p.Joints = joints.ToArray(); p.Since = 0; p.Stunned = stunned; p.Still = 0; p.Standing = false;
        }
        void Lie(Person p, double dt)
        {
            p.Since += dt;
            bool alive = p.Health > 0; double power = alive ? Human.Tone(p.Since, p.Stunned) : 0.02, h = p.Height; const double rad = Math.PI / 180;
            foreach (var j in p.Joints)
            {
                Quat qa = j.A.Q, rel = qa.Inverse * j.C.Q; V3 turn = rel.Log, spin = j.C.W - j.A.W; var k = j.K;
                // Soft tissue brakes every movement, muscles pull back to the middle. Solved implicitly, and
                // apart for bending and twisting: a forearm weighs next to nothing around its own axis.
                double Soft(double stiff, double damp, double heavy) => 1 / (1 + (damp * dt + stiff * dt * dt) / heavy);
                double m = j.C.Mass, pull = k.Strong * power * 1.2, slack = k.Slack * (1 + power * 3), heavy1 = 0.4 * m * Math.Pow(0.09 * h, 2), thin = 0.4 * m * Math.Pow(0.022 * h, 2);
                V3 along = rel * new V3(0, -1), local = qa.Inverse * spin, want = turn * -pull - local * slack, twist = along * V3.Dot(want, along);
                V3 t = (want - twist) * Soft(pull, slack, heavy1) + twist * Soft(pull, slack, thin);
                if (k.Bend == null)
                {
                    V3 mid = new V3(j.Out * Math.Sin(k.Tilt[1] * rad), -1, -Math.Sin(k.Tilt[0] * rad)).Unit, axis = V3.Cross(along, mid); double off = Math.Acos(M.Clamp(V3.Dot(along, mid), -1, 1)) - k.Cone * rad, l = axis.Length;
                    if (off > 0 && l > 1e-4) { V3 n = axis / l; double stiff = k.Strong * 6, d = k.Strong * 0.12; t += n * ((stiff * Math.Min(off, 0.4) - d * Math.Min(0, V3.Dot(local, n))) * Soft(stiff, d, heavy1)); }
                }
                else if (!Engine.Limits)
                {
                    double over = turn.X > k.Bend[1] * rad ? turn.X - k.Bend[1] * rad : turn.X < k.Bend[0] * rad ? turn.X - k.Bend[0] * rad : 0, stiff = k.Strong * 6, d = k.Strong * 0.12;
                    if (over != 0) t += new V3((-stiff * Math.Max(-0.4, Math.Min(0.4, over)) - d * (local.X * over > 0 ? local.X : 0)) * Soft(stiff, d, heavy1));
                }
                V3 world = qa * t * dt;
                j.C.Spin(world); j.A.Spin(-world);
            }
            p.Still = p.Limbs[0].Body.V.Length < 0.25 ? p.Still + dt : 0;
            if (alive && p.Still > 0.6 && p.Since > p.Stunned + 1.2) Rise(p);
        }
        /// <summary>Back on their feet, where the hip lies.</summary>
        public void Rise(Person p)
        {
            if (p.Limbs == null) return;
            V3 hip = p.Limbs[0].Body.P, chest = p.Limbs[1].Body.P; var g = Engine.Cast(hip + new V3(0, 0.4), new V3(0, -1), 3, null, Group.World); double y = g.Hit ? hip.Y + 0.4 - g.T : hip.Y;
            p.Angle = Math.Atan2(-(chest.X - hip.X), -(chest.Z - hip.Z));
            foreach (var l in p.Limbs) l.Body.Remove();
            p.Limbs = null; p.Joints = null; p.Gait.Velocity = p.Gait.Lean = default; p.Rising = 1.4; p.Falling = 0; p.Standing = true;
            Walk(p, new V3(hip.X, y + 0.02, hip.Z));
        }
    }
}
