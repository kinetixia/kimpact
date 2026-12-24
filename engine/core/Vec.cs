// kimpact: vectors in double precision, so that the numbers are the same in every engine.
using System;

namespace Kimpact
{
    /// <summary>Metres, y up. x right, z back: a car or a person looks along -z.</summary>
    public struct V3
    {
        public double X, Y, Z;
        public V3(double x, double y = 0, double z = 0) { X = x; Y = y; Z = z; }
        public static V3 operator +(V3 a, V3 b) => new V3(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
        public static V3 operator -(V3 a, V3 b) => new V3(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
        public static V3 operator -(V3 a) => new V3(-a.X, -a.Y, -a.Z);
        public static V3 operator *(V3 a, double k) => new V3(a.X * k, a.Y * k, a.Z * k);
        public static V3 operator /(V3 a, double k) => new V3(a.X / k, a.Y / k, a.Z / k);
        public double Length => Math.Sqrt(X * X + Y * Y + Z * Z);
        public V3 Unit { get { double l = Length; return l > 0 ? this / l : this; } }
        public static double Dot(V3 a, V3 b) => a.X * b.X + a.Y * b.Y + a.Z * b.Z;
        public static V3 Cross(V3 a, V3 b) => new V3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X);
        public V3 Times(V3 o) => new V3(X * o.X, Y * o.Y, Z * o.Z);
        public double this[int i] => i == 0 ? X : i == 1 ? Y : Z;
        public override string ToString() => $"({X:0.###}, {Y:0.###}, {Z:0.###})";
    }

    public struct Quat
    {
        public double X, Y, Z, W;
        public Quat(double x, double y, double z, double w) { X = x; Y = y; Z = z; W = w; }
        public static readonly Quat Identity = new Quat(0, 0, 0, 1);
        public static Quat Heading(double a) => new Quat(0, Math.Sin(a / 2), 0, Math.Cos(a / 2));
        public Quat Inverse => new Quat(-X, -Y, -Z, W);
        public static Quat operator *(Quat a, Quat b) => new Quat(a.W * b.X + a.X * b.W + a.Y * b.Z - a.Z * b.Y, a.W * b.Y - a.X * b.Z + a.Y * b.W + a.Z * b.X, a.W * b.Z + a.X * b.Y - a.Y * b.X + a.Z * b.W, a.W * b.W - a.X * b.X - a.Y * b.Y - a.Z * b.Z);
        public static V3 operator *(Quat q, V3 v) { var u = new V3(q.X, q.Y, q.Z); var t = V3.Cross(u, v) * 2; return v + t * q.W + V3.Cross(u, t); }
        /// <summary>The rotation as an axis times an angle.</summary>
        public V3 Log { get { double s = Math.Sqrt(X * X + Y * Y + Z * Z), k = W < 0 ? -1 : 1, a = 2 * Math.Atan2(s, Math.Abs(W)); return s < 1e-6 ? new V3() : new V3(X, Y, Z) * (k * a / s); } }
    }

    /// <summary>Where a solid thing is: centre of mass, speeds, and its own axes in the world.</summary>
    public struct Frame
    {
        public V3 P, V, W, X, Y, Z;
        public static Frame Of(V3 p, Quat q, V3 v = default, V3 w = default) => new Frame { P = p, V = v, W = w, X = q * new V3(1), Y = q * new V3(0, 1), Z = q * new V3(0, 0, 1) };
        public V3 Out(V3 l) => new V3(X.X * l.X + Y.X * l.Y + Z.X * l.Z, X.Y * l.X + Y.Y * l.Y + Z.Y * l.Z, X.Z * l.X + Y.Z * l.Y + Z.Z * l.Z);
        public V3 In(V3 v) => new V3(V3.Dot(X, v), V3.Dot(Y, v), V3.Dot(Z, v));
    }

    internal static class M
    {
        public const double G = 9.81;
        public static double Clamp(double v, double lo, double hi) => Math.Min(Math.Max(v, lo), hi);
    }
}
