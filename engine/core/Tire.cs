// Tyre forces: Pacejka's magic formula with combined slip, load sensitivity and a relaxation
// length. The slip is a state in metres, so a parked car holds on a slope instead of creeping.
using System;
using System.Collections.Generic;

namespace Kimpact
{
    /// <summary>Grip as a share of dry asphalt. Rough is the height of the bumps in metres.</summary>
    public sealed class Surface
    {
        public double Grip, Slide, Rolling, Soft, Rough, Wet;
        static Surface S(double grip, double slide, double rolling, double soft, double rough, double wet) => new Surface { Grip = grip, Slide = slide, Rolling = rolling, Soft = soft, Rough = rough, Wet = wet };
        static readonly Surface asphalt = S(1, 0.82, 0.013, 1, 0, 0.72), slab = S(0.97, 0.82, 0.013, 1, 0.001, 0.75), cobble = S(0.8, 0.85, 0.017, 1.1, 0.008, 0.6);
        static readonly Surface gravel = S(0.7, 0.92, 0.03, 2, 0.01, 0.9), earth = S(0.75, 0.93, 0.05, 1.8, 0.012, 0.65), grass = S(0.55, 0.9, 0.07, 2, 0.012, 0.55);
        static readonly Surface sand = S(0.5, 0.97, 0.2, 3, 0.012, 1.1), snow = S(0.24, 0.8, 0.025, 1.8, 0.004, 0.8), ice = S(0.12, 0.7, 0.014, 1, 0, 0.6), smooth = S(0.75, 0.8, 0.013, 1, 0, 0.5);
        static readonly Dictionary<string, Surface> all = new Dictionary<string, Surface>
        {
            ["Asphalt"] = asphalt, ["Concrete"] = slab, ["Pavement"] = slab, ["Limestone"] = slab, ["Slate"] = slab, ["Granite"] = slab, ["Sandstone"] = slab, ["Basalt"] = slab, ["Rock"] = cobble, ["Cobblestone"] = cobble, ["Brick"] = cobble,
            ["Pebble"] = gravel, ["Ground"] = earth, ["Mud"] = S(0.4, 0.95, 0.15, 2.5, 0.015, 0.8), ["Grass"] = grass, ["LeafyGrass"] = grass, ["Sand"] = sand, ["Salt"] = sand, ["Snow"] = snow, ["Ice"] = ice, ["Glacier"] = ice,
            ["Metal"] = smooth, ["DiamondPlate"] = smooth, ["CorrodedMetal"] = smooth, ["Wood"] = smooth, ["WoodPlanks"] = smooth, ["Glass"] = S(0.6, 0.8, 0.013, 1, 0, 0.3)
        };
        /// <summary>By material name. Unknown names behave like dry asphalt.</summary>
        public static Surface Of(string name) => name != null && all.TryGetValue(name, out var s) ? s : asphalt;

        public double Wetness(double water, double speed, double pressure)
        {
            if (water <= 0) return 1;
            double wet = 1 + (Wet - 1) * Math.Min(water / 0.5, 1), floating = 6.36 * Math.Sqrt(pressure) / 3.6, depth = M.Clamp((water - 2) / 3, 0, 1);
            return wet * (1 - depth * 0.85 * M.Clamp((speed - floating * 0.75) / (floating * 0.4), 0, 1));
        }
    }

    public sealed class TireSpec { public double Radius, Width, Grip, SlipX, SlipY, Sense, Side, Load, Stiffness, Pressure, Mass, Inertia; }

    public sealed class Tire
    {
        public double Ux, Uy, Slip, Fx, Fy, PeakX;
        const double RelaxX = 0.15, RelaxY = 0.35;
        public static double Shape(double slide, double s)
        {
            double c = 2 - 2 / Math.PI * Math.Asin(M.Clamp(slide, 0.05, 0.999)), b = 2.3 / c, y = Math.Tan(Math.PI / (2 * c)), e = (b - y) / (b - Math.Atan(b)), x = b * s;
            return Math.Sin(c * Math.Atan(x - e * (x - Math.Atan(x))));
        }
        public void Step(TireSpec k, Surface s, double mu, double vx, double vy, double tread, double fz, double camber, double dt)
        {
            if (fz <= 0) { Ux = Uy = Slip = Fx = Fy = 0; return; }
            double roll = Math.Abs(vx), load = fz / k.Load, px = k.SlipX * s.Soft, py = k.SlipY * s.Soft * (0.8 + 0.2 * Math.Min(load, 2.5)), vsx = vx - tread;
            Ux = (Ux - vsx * dt) / (1 + roll * dt / RelaxX);
            Uy = (Uy - vy * dt) / (1 + roll * dt / RelaxY);
            double x = Ux / RelaxX / px, y = Uy / RelaxY / py, slip = Math.Sqrt(x * x + y * y);
            if (slip > 5) { double q = 5 / slip; Ux *= q; Uy *= q; x *= q; y *= q; slip = 5; }
            double slow = Math.Max(0, 1 - roll / 3);
            if (slow > 0) { x -= 0.012 * slow * vsx / px; y -= 0.012 * slow * vy / py; slip = Math.Sqrt(x * x + y * y); }
            double most = mu * M.Clamp(1 - k.Sense * (load - 1), 0.55, 1.12) * fz;
            Slip = slip; PeakX = px;
            if (slip < 1e-6) Fx = Fy = 0;
            else { double f = most * Shape(s.Slide, slip) / slip; Fx = f * x; Fy = f * y * k.Side; }
            Fy += camber * fz * Math.Min(mu, 1);
        }
    }
}
