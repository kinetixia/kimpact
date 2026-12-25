// Plays scenes in the real Godot, without a window, and prints what happened as JSON.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Godot;
using Kimpact;

public partial class Main : Node3D
{
    sealed class Scene { public string Name; public double Until; public Action<KimpactWorld> Start; public Action<KimpactWorld, double> Each; }
    readonly Dictionary<string, double> seen = new Dictionary<string, double>(); readonly Queue<Scene> scenes = new Queue<Scene>(); KimpactWorld k; Scene now; double time; StaticBody3D floor;
    void Say(string name, double v) { if (!seen.ContainsKey(name)) seen[name] = v; }
    static StaticBody3D Block(Vector3 size, Vector3 at, string surface = null)
    {
        var b = new StaticBody3D { Position = at }; b.AddChild(new CollisionShape3D { Shape = new BoxShape3D { Size = size } });
        if (surface != null) b.SetMeta("surface", surface);
        return b;
    }
    void Add(string name, double until, Action<KimpactWorld> start, Action<KimpactWorld, double> each = null) => scenes.Enqueue(new Scene { Name = name, Until = until, Start = start, Each = each });

    public override void _Ready()
    {
        Car a = null, b = null; Person p = null; Thing t = null, u = null; PackedScene Model(string f) { var d = new GltfDocument(); var s = new GltfState(); return FileAccess.FileExists(f) && d.AppendFromFile(f, s) == Error.Ok ? Pack(d.GenerateScene(s)) : null; }
        PackedScene car = Model("res://car.glb"), man = Model("res://person.glb"); Say("models", (car != null ? 1 : 0) + (man != null ? 1 : 0));
        Add("drive", 24, w => a = w.AddCar(CarCards.Hatchback, Vector3.Zero, 0, car), (w, s) =>
        {
            if (s > 1 && a.Input.Throttle == 0 && a.Input.Brake == 0) { Say("rest height", a.Body.P.Y - a.Spec.ComHeight); Say("rest drift", a.Body.V.Length); a.Input.Throttle = 1; Say("start", s); }
            if (a.Kmh >= 100 && a.Input.Throttle == 1) { Say("to100", s - seen["start"]); a.Input.Throttle = 0; a.Input.Brake = 1; Say("brake z", a.Body.P.Z); }
            if (a.Input.Brake == 1 && a.Kmh < 1) Say("stop100", seen["brake z"] - a.Body.P.Z);
        });
        Add("wall", 3, w => { w.AddChild(Block(new Vector3(12, 4, 2), new Vector3(0, 2, -6))); a = w.AddCar(CarCards.Hatchback, Vector3.Zero, 0, car, 56 / 3.6f); }, (w, s) => { if (s > 2.5) { Say("wall crush", a.State.Crush.Depth(0).mean); Say("wall hic", a.Driver.Hic); Say("wall bounce", a.Body.V.Length); Say("wall upright", a.Body.Q.Inverse.W); } });
        Add("two cars", 3, w => { a = w.AddCar(CarCards.Hatchback, new Vector3(0, 0, 8), 0, null, 14); b = w.AddCar(CarCards.Sedan, new Vector3(0.3f, 0, -8), Mathf.Pi, null, 14); }, (w, s) => { if (s > 2.5) { Say("head-on a", a.State.Crush.Depth(0).mean); Say("head-on b", b.State.Crush.Depth(0).mean); } });
        Add("post", 3, w => { var post = Block(new Vector3(0.15f, 5, 0.15f), new Vector3(0, 2.5f, -8)); post.SetMeta("strength", 60000); post.SetMeta("mass", 80); w.AddChild(post); w.World.Toppled += (x, i) => Say("post fell", 1); a = w.AddCar(CarCards.Hatchback, Vector3.Zero, 0, null, 14); }, (w, s) => { if (s > 2.5) Say("post speed after", a.Body.V.Length); });
        Add("low wall", 4, w => { w.AddChild(Block(new Vector3(1.2f, 0.45f, 1.2f), new Vector3(0.75f, 0.225f, -6))); a = w.AddCar(CarCards.Hatchback, Vector3.Zero, 0, null, 3.5f); a.Input.Throttle = 0.4; }, (w, s) => { if (s > 3.5) { Say("low wall z", a.Body.P.Z); Say("low wall height", a.Body.P.Y - a.Spec.ComHeight); } });
        Car[] racers = null; double back = 0;
        Add("fast walls", 2, w => { w.AddChild(Block(new Vector3(200, 4, 2), new Vector3(0, 2, -12))); racers = new[] { 25f, 28f, 30f, 32f, 35f, 40f }.Select((v, i) => w.AddCar(i % 2 == 0 ? CarCards.Hatchback : CarCards.Sedan, new Vector3(i * 8 - 20, 0, 0), 0, null, v)).ToArray(); }, (w, s) => { back = Math.Max(back, racers.Max(c => c.Body.V.Z)); if (s > 1.8) Say("fast wall rebound", back); });
        Add("walk", 9, w => { w.AddChild(Block(new Vector3(4, 6, 4), new Vector3(12, 3, 0))); p = w.AddPerson(Vector3.Zero, 0, man); p.Want = new V3(0, 0, -1.4); var q = w.AddPerson(new Vector3(10.5f, 6, 0), 0, man); q.Want = new V3(-1.4); w.World.PersonHurt += (x, h) => { if (x == q) { Say("fall damage", h.Damage); Say("fall time", time); } }; b = null; person2 = q; }, (w, s) => { if (s > 5) Say("walked", -p.Middle.Z / 5); if (person2.Limbs != null) { Say("lies", 1); far = Math.Max(far, person2.Limbs.Max(l => (l.Body.P - person2.Middle).Length)); fast = s > 4 ? Math.Max(fast, person2.Limbs.Max(l => l.Body.V.Length)) : fast; } if (s > 8.8) { Say("limb far", far); Say("limb fast", fast); Say("lies y", person2.Middle.Y); } });
        Add("hit", 9, w => { p = w.AddPerson(new Vector3(0.2f, 0, -9), 1, man); a = w.AddCar(CarCards.Hatchback, Vector3.Zero, 0, car, 40 / 3.6f); w.World.PersonHurt += (x, h) => Say("hit damage", h.Damage); }, (w, s) => { a.Input.Brake = s > 1 ? 1 : 0; if (p.Limbs != null && s > 0.6) high = Math.Max(high, p.Limbs.Max(l => l.Body.P.Y)); if (s > 5) { Say("thrown", -9 - p.Middle.Z); Say("thrown high", high); } if (s > 8.8) Say("car after hit", a.Body.V.Length); });
        Add("shove", 9, w => { p = w.AddPerson(Vector3.Zero, 0, man); w.World.Fall(p, new V3(2.5)); }, (w, s) => { if (p.Limbs == null && s > 1) { Say("stood up", s); Say("stood height", p.Middle.Y); } });
        Add("things", 5, w =>
        {
            w.World.Broke += (x, made, at) => { Say("broke " + x.Look, made.Count); Say("mass " + x.Look, made.Sum(m => m.Mass) / x.Mass); };
            Thing Put(string name, Vector3 size, string m, Vector3 at, float fill = 1, bool still = false, Vector3 v = default) { var x = w.World.AddThing(new ThingSpec { Size = KimpactWorld.K(size), Material = m, Position = KimpactWorld.K(at), Fill = fill, Fixed = still, Velocity = KimpactWorld.K(v), Look = name }); return x; }
            Put("crate high", new Vector3(0.5f, 0.5f, 0.5f), "Wood", new Vector3(0, 5, 0), 0.12f); t = Put("crate low", new Vector3(0.5f, 0.5f, 0.5f), "Wood", new Vector3(3, 1.2f, 0), 0.12f);
            Put("pane", new Vector3(1, 1, 0.004f), "Glass", new Vector3(6, 0.8f, 0), 1, true); u = Put("brick", new Vector3(0.25f, 0.065f, 0.12f), "Brick", new Vector3(6, 0.9f, 3), 1, false, new Vector3(0, 1.5f, -9));
        }, (w, s) => { if (s > 4.5) { Say("crate low lies", t.Gone ? 0 : t.Body.P.Y); Say("brick through", u.Gone ? 99 : u.Body.P.Z); Say("asleep", w.World.Things.Count(x => !x.Fixed && x.Body.Asleep) / (double)w.World.Things.Count(x => !x.Fixed)); } });
        Add("car through crates", 4, w => { a = w.AddCar(CarCards.Hatchback, Vector3.Zero, 0, null, 14); for (int i = 0; i < 6; i++) w.AddThing(Shape.Box, new Vector3(0.5f, 0.5f, 0.5f), "Wood", new Vector3(-0.6f + i % 3 * 0.6f, 0.26f + i / 3 * 0.52f, -8), 0.12f); w.World.Broke += (x, m, at) => broken++; }, (w, s) => { if (s > 1) { Say("crates broken", broken); Say("speed after crates", a.Body.V.Length); Say("crush by crates", a.State.Crush.Worst); } });
        Add("water", 12, w => { w.AddWater(new Vector3(-20, -8, -20), new Vector3(20, 0, 20)); floor.Position = new Vector3(0, -8.5f, 0); t = w.AddThing(Shape.Box, new Vector3(0.5f, 0.5f, 0.5f), "Wood", new Vector3(0, 1, 0)); u = w.AddThing(Shape.Box, new Vector3(0.3f, 0.3f, 0.3f), "Concrete", new Vector3(3, 1, 0)); a = w.AddCar(CarCards.Hatchback, new Vector3(-6, 0.5f, 0)); p = w.AddPerson(new Vector3(8, 0.5f, 0), 0, man); }, (w, s) => { if (s > 11.5) { Say("wood floats", t.Body.P.Y); Say("concrete", u.Body.P.Y); Say("car floats", a.Body.P.Y); Say("swims", p.Middle.Y); } });
        Add("blast", 6, w => { floor.Position = new Vector3(0, -0.5f, 0); p = w.AddPerson(new Vector3(5, 0, 0), 0, man); t = w.AddThing(Shape.Box, new Vector3(0.5f, 0.5f, 0.5f), "Plastic", new Vector3(-6, 0.25f, 0), 0.05f); a = w.AddCar(CarCards.Hatchback, new Vector3(0, 0, -7), 0, null, 0, false); w.World.PersonHurt += (x, h) => Say("blast damage", h.Damage); }, (w, s) => { if (s > 0.5 && !seen.ContainsKey("boom")) { Say("boom", 1); w.Blast(new Vector3(0, 0.5f, 0), 5); } if (s > 5.5) { Say("box blown", -t.Body.P.X); Say("person blown", p.Middle.X); Say("car blown", -a.Body.P.Z); } });
        AddChild(floor = Block(new Vector3(4000, 1, 4000), new Vector3(0, -0.5f, 0), "Asphalt"));
    }
    Person person2; double far, fast, high; int broken;
    static PackedScene Pack(Node n) { var s = new PackedScene(); s.Pack(n); return s; }
    public override void _PhysicsProcess(double dt)
    {
        try
        {
            if (now == null || time >= now.Until)
            {
                if (k != null) { RemoveChild(k); k.QueueFree(); k = null; }
                if (scenes.Count == 0) { GD.Print("RESULT {" + string.Join(", ", seen.Select(e => $"\"{e.Key}\": {e.Value.ToString("0.#####", CultureInfo.InvariantCulture)}")) + "}"); GetTree().Quit(); return; }
                now = scenes.Dequeue(); time = 0; AddChild(k = new KimpactWorld()); now.Start(k);
            }
            time += dt; now.Each?.Invoke(k, time);
        }
        catch (Exception e) { GD.Print("FAILED " + now?.Name + " " + e); GetTree().Quit(1); }
    }
}
