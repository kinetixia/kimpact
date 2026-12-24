// What kimpact needs from a game engine. One small adapter per engine provides it.
using System.Collections.Generic;

namespace Kimpact
{
    /// <summary>Who meets whom. The numbers are bits.</summary>
    public static class Group
    {
        /// <summary>World: the map and heavy things. Cell: the solid middle of a car. Shell: its outside, for people and light things. Person: limbs of somebody who fell. Walker: somebody on their feet. Light: things under 60 kg.</summary>
        public const int World = 1, Cell = 2, Shell = 4, Person = 8, Walker = 16, Light = 32;
        public static int Meets(int group)
        {
            switch (group)
            {
                case World: return World | Cell | Person | Walker | Light;
                case Cell: return World | Cell | Light;
                case Shell: return Person | Light;
                case Person: return World | Shell | Person | Light;
                case Walker: return World | Walker | Cell | Light;
                default: return World | Cell | Shell | Person | Walker | Light;
            }
        }
    }
    public enum Form { Box, Ball, Cylinder, Capsule, Hull }
    /// <summary>One solid shape of a body. Size: outer size in metres; a capsule and a cylinder stand upright, X is the diameter and Y the whole height.</summary>
    public sealed class Part { public Form Form; public V3 Size, At; public V3[] Hull; public int Group; }
    public sealed class BodySpec
    {
        public List<Part> Parts = new List<Part>(); public double Mass = 1, Friction = 0.6, Bounce, AngularDamp; public V3? Inertia;
        public V3 P, V, W; public Quat Q = Quat.Identity; public bool Fixed, Fast, NoTurn, NoSleep, Contacts; public object Tag; public string Name = "Kimpact";
    }
    public struct Contact { public IBody Body; public object Key; public V3 At; }
    /// <summary>A solid thing in the engine. P is the centre of mass.</summary>
    public interface IBody
    {
        V3 P { get; } Quat Q { get; } V3 V { get; set; } V3 W { get; }
        double Mass { get; } bool Dynamic { get; } bool Asleep { get; }
        /// <summary>The car, person or thing that this body belongs to, if kimpact made it.</summary>
        object Tag { get; }
        void Sleep(); void Wake(); void Remove();
        /// <summary>Newtons for the next step. `at` is a point in the world.</summary>
        void Force(V3 f); void ForceAt(V3 f, V3 at); void Torque(V3 t); void Impulse(V3 j); void ImpulseAt(V3 j, V3 at); void Spin(V3 j);
        void Damp(double linear, double angular);
        /// <summary>What it touched in the last step.</summary>
        void Touches(List<Contact> into);
    }
    /// <summary>What a collider of the map is made of. Strength: newtons until a post gives way and becomes loose with Mass kilograms.</summary>
    public sealed class Info { public string Surface; public double Strength, Mass = 90; public bool Down; }
    public struct RayHit { public bool Hit; public double T; public V3 Normal; public object Key; public IBody Body; }
    public interface IEngine
    {
        /// <summary>dir is a unit vector, mask is made of Group bits. Body is null for the fixed map.</summary>
        RayHit Cast(V3 from, V3 dir, double far, IBody own, int mask);
        IBody Create(BodySpec spec);
        /// <summary>Whether the hinges of the engine stop at their limits. If not, kimpact holds them.</summary>
        bool Limits { get; }
        /// <summary>Joins two bodies at a point. A hinge turns around `axis`, in degrees from lo to hi. The two do not collide with each other.</summary>
        void Join(IBody a, IBody c, V3 at, V3 axis, bool hinge, double lo, double hi);
        /// <summary>Asked once for every collider of the map that kimpact meets.</summary>
        Info Look(object key);
        /// <summary>Turns a fixed collider of the map into a loose body. Null when it can't.</summary>
        IBody Loosen(object key, double mass);
    }
}
