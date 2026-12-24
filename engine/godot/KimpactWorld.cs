// kimpact in Godot 4 (.NET). Put this node into your scene, once. Cars, people and things come from
// its methods. It uses the physics layers 1 to 6: leave the map on layer 1.
using System;
using System.Collections.Generic;
using Godot;
using Kimpact;

[GlobalClass]
public partial class KimpactWorld : Node3D, IEngine
{
    /// <summary>Millimetres of water on the roads: 0 dry, 0.5 wet, 5 a flood.</summary>
    [Export] public float RoadWater { get => (float)World.RoadWater; set => World.RoadWater = value; }
    [Export] public Vector3 Wind { get => G(World.Wind); set => World.Wind = K(value); }
    /// <summary>Draws things and dents by itself. Turn off to draw them your own way.</summary>
    [Export] public bool Draw = true;
    /// <summary>Everything happens in here: events, lists and settings.</summary>
    public World World { get; }

    readonly Dictionary<ulong, GodotBody> bodies = new Dictionary<ulong, GodotBody>();
    readonly Dictionary<Car, KimpactCarView> cars = new Dictionary<Car, KimpactCarView>(); readonly Dictionary<Person, KimpactPersonView> people = new Dictionary<Person, KimpactPersonView>();
    readonly KimpactPaint paint = new KimpactPaint();
    readonly PhysicsRayQueryParameters3D ray = new PhysicsRayQueryParameters3D { HitFromInside = false };
    PhysicsDirectSpaceState3D space;

    public KimpactWorld()
    {
        World = new World(this); ProcessPhysicsPriority = 1000;
        World.ThingAdded += t => { if (Draw && ((GodotBody)t.Body).Node is Node3D n) n.AddChild(paint.Mesh(t)); };
        World.Crashed += (c, at) => EmitSignal(SignalName.CarCrashed, NodeOf(c), G(at), c.State.Crush.Worst);
        World.Broke += (t, made, at) => EmitSignal(SignalName.ThingBroke, t.Material.Name, G(at), t.Mass);
        World.PersonHurt += (p, harm) => EmitSignal(SignalName.SomebodyHurt, G(p.Middle), harm.Damage);
    }

    public static V3 K(Vector3 v) => new V3(v.X, v.Y, v.Z);
    public static Vector3 G(V3 v) => new Vector3((float)v.X, (float)v.Y, (float)v.Z);
    public static Quat K(Quaternion q) => new Quat(q.X, q.Y, q.Z, q.W);
    public static Quaternion G(Quat q) => new Quaternion((float)q.X, (float)q.Y, (float)q.Z, (float)q.W);

    /// <summary>position: on the ground. angle: around y in radians, 0 looks along -z. model: the .glb of `kimpact model`, or your own with nodes named Wheel1 to Wheel4 (front left, front right, rear left, rear right).</summary>
    public Car AddCar(CarCard card, Vector3 position, float angle = 0, PackedScene model = null, float speed = 0, bool driver = true, bool belted = true)
    {
        var car = World.AddCar(card, K(position), angle, speed, driver, belted);
        if (model != null) cars[car] = new KimpactCarView(car, NodeOf(car), model.Instantiate<Node3D>());
        return car;
    }
    /// <summary>The solid body of a car, for cameras and sounds. Do not move it.</summary>
    public RigidBody3D NodeOf(Car car) => (RigidBody3D)((GodotBody)car.Body).Node;
    public Person AddPerson(Vector3 feet, float angle = 0, PackedScene model = null, float height = 1.76f, float mass = 75)
    {
        var p = World.AddPerson(K(feet), angle, height, mass);
        if (model != null) { var root = model.Instantiate<Node3D>(); AddChild(root); people[p] = new KimpactPersonView(p, root); }
        return p;
    }
    /// <summary>shape: Box, Ball or Cylinder (standing). size: outer size in metres. fill: how much of it is solid, 0.12 for a crate.</summary>
    public Thing AddThing(Shape shape, Vector3 size, string material, Vector3 position, float fill = 1, bool isFixed = false, Quaternion? rotation = null, Vector3 velocity = default, Color? color = null)
        => World.AddThing(new ThingSpec { Shape = shape, Size = K(size), Material = material, Position = K(position), Fill = fill, Fixed = isFixed, Rotation = K(rotation ?? Quaternion.Identity), Velocity = K(velocity), Look = color });
    /// <summary>max.Y is the surface.</summary>
    public Water AddWater(Vector3 min, Vector3 max) { var w = new Water { Min = K(min), Max = K(max) }; World.Waters.Add(w); return w; }
    /// <summary>kg: kilograms of TNT. A hand grenade is about 0.2, a gas bottle 5.</summary>
    public void Blast(Vector3 at, float kg) { Refresh(); World.Blast(K(at), kg); }
    public void Remove(Car c) { cars.Remove(c); World.Remove(c); }
    public void Remove(Person p) { if (people.Remove(p, out var v)) v.Root.QueueFree(); World.Remove(p); }

    // The same for GDScript, which cannot see the classes of kimpact: it gets nodes and plain values.
    [Signal] public delegate void CarCrashedEventHandler(RigidBody3D car, Vector3 at, float crushed);
    [Signal] public delegate void ThingBrokeEventHandler(string material, Vector3 at, float kilograms);
    [Signal] public delegate void SomebodyHurtEventHandler(Vector3 at, float damage);
    public RigidBody3D SpawnCar(string name, Vector3 position, float angle, PackedScene model) { var card = CarCards.Of(name); if (card == null) { GD.PushError($"kimpact: there is no car named {name}."); return null; } return NodeOf(AddCar(card, position, angle, model)); }
    /// <summary>Pedals 0..1, steer -1..1 where right is +.</summary>
    public void DriveCar(RigidBody3D car, float throttle, float brake, float steer, float handbrake) { if (car != null && BodyOf(car)?.Tag is Car c) c.Input = new CarInput { Throttle = throttle, Brake = brake, Steer = steer, Handbrake = handbrake }; }
    /// <summary>shape: Box, Ball or Cylinder.</summary>
    public Node3D SpawnThing(string shape, Vector3 size, string material, Vector3 position, float fill, bool isFixed) => ((GodotBody)AddThing(Enum.TryParse(shape, true, out Shape s) ? s : Shape.Box, size, material, position, fill, isFixed).Body).Node;

    void Refresh() => space = GetWorld3D().DirectSpaceState;
    public override void _PhysicsProcess(double delta) { Refresh(); World.Step(delta); }
    public override void _Process(double delta)
    {
        foreach (var c in cars.Values) c.Update();
        foreach (var p in people.Values) p.Update(delta);
    }

    // What kimpact asks of the engine.
    public bool Limits => true;
    public RayHit Cast(V3 from, V3 dir, double far, IBody own, int mask)
    {
        space ??= GetWorld3D().DirectSpaceState;
        ray.From = G(from); ray.To = G(from + dir * far); ray.CollisionMask = (uint)mask; ray.Exclude = own is GodotBody g ? g.Self : none;
        var h = space.IntersectRay(ray);
        if (h.Count == 0) return default;
        var other = h["collider"].AsGodotObject() as CollisionObject3D;
        return new RayHit { Hit = true, T = (K(h["position"].AsVector3()) - from).Length, Normal = K(h["normal"].AsVector3()), Body = BodyOf(other), Key = KeyOf(other, h["shape"].AsInt32()) };
    }
    static readonly Godot.Collections.Array<Rid> none = new Godot.Collections.Array<Rid>();
    readonly Dictionary<(ulong, int), object> keys = new Dictionary<(ulong, int), object>();
    /// <summary>The shape that was met: one body of the map can be a road here and grass there.</summary>
    internal object KeyOf(CollisionObject3D o, int shape)
    {
        if (o == null) return this;
        ulong id = o.GetInstanceId();
        if (bodies.TryGetValue(id, out var b) && b.Tag != null) return b;
        if (!keys.TryGetValue((id, shape), out var key) || key is Node n && !IsInstanceValid(n)) keys[(id, shape)] = key = shape >= 0 && shape < o.ShapeOwnerGetShapeCountAll() ? o.ShapeOwnerGetOwner(o.ShapeFindOwner(shape)) as Node ?? o : o;
        return key;
    }
    internal GodotBody BodyOf(CollisionObject3D o)
    {
        if (o == null) return null;
        ulong id = o.GetInstanceId();
        if (bodies.TryGetValue(id, out var b)) { if (IsInstanceValid(b.Node)) return b; bodies.Remove(id); }
        if (!(o is RigidBody3D body)) return null;
        // Somebody else's body, such as a door or a rolling bin.
        return bodies[id] = new GodotBody(this, body, null);
    }
    public Info Look(object key)
    {
        var info = new Info();
        for (Node n = key as Node, start = n; n != null && (n == start || n is CollisionObject3D || n is MeshInstance3D || n == start.GetParent()); n = n.GetParent())
        {
            var extra = n.HasMeta("extras") && n.GetMeta("extras").VariantType == Variant.Type.Dictionary ? n.GetMeta("extras").AsGodotDictionary() : null;
            Variant? Find(string name) => n.HasMeta(name) ? n.GetMeta(name) : extra != null && extra.ContainsKey(name) ? extra[name] : (Variant?)null;
            info.Surface ??= Find("surface")?.AsString();
            if (info.Strength == 0 && Find("strength") is Variant s) { info.Strength = s.AsDouble(); if (Find("mass") is Variant m) info.Mass = m.AsDouble(); }
        }
        return info;
    }
    public IBody Create(BodySpec k)
    {
        var physics = new PhysicsMaterial { Friction = (float)k.Friction, Bounce = (float)k.Bounce }; PhysicsBody3D node;
        if (k.Fixed) node = new StaticBody3D { PhysicsMaterialOverride = physics };
        else
        {
            var r = new RigidBody3D { PhysicsMaterialOverride = physics, Mass = (float)k.Mass, ContinuousCd = k.Fast, LockRotation = k.NoTurn, CanSleep = !k.NoSleep, LinearDampMode = RigidBody3D.DampMode.Replace, AngularDampMode = RigidBody3D.DampMode.Replace, LinearDamp = 0, AngularDamp = (float)k.AngularDamp, CenterOfMassMode = RigidBody3D.CenterOfMassModeEnum.Custom, LinearVelocity = G(k.V), AngularVelocity = G(k.W), MaxContactsReported = k.Contacts ? 6 : 0 };
            if (k.Inertia is V3 i) r.Inertia = G(i);
            node = r;
        }
        node.Name = k.Name; node.Transform = new Transform3D(new Basis(G(k.Q)), G(k.P));
        // Godot has layers per body, so the outside of a car becomes a body of its own that rides along.
        AnimatableBody3D shell = null;
        foreach (var p in k.Parts)
        {
            var on = node;
            if (p.Group == Group.Shell) on = shell ??= new AnimatableBody3D { Name = "Shell", SyncToPhysics = false, PhysicsMaterialOverride = physics, CollisionLayer = Group.Shell, CollisionMask = (uint)Group.Meets(Group.Shell) };
            else { node.CollisionLayer = (uint)p.Group; node.CollisionMask = (uint)Group.Meets(p.Group); }
            on.AddChild(new CollisionShape3D { Shape = ShapeOf(p), Position = G(p.At) });
        }
        var body = new GodotBody(this, node, k.Tag);
        if (shell != null) { node.AddChild(shell); body.Shell = shell; bodies[shell.GetInstanceId()] = body; shell.AddCollisionExceptionWith(node); }
        bodies[node.GetInstanceId()] = body;
        AddChild(node);
        body.Ready();
        return body;
    }
    static Shape3D ShapeOf(Part p)
    {
        switch (p.Form)
        {
            case Form.Ball: return new SphereShape3D { Radius = (float)p.Size.X / 2 };
            case Form.Cylinder: return new CylinderShape3D { Radius = (float)p.Size.X / 2, Height = (float)p.Size.Y };
            case Form.Capsule: return new CapsuleShape3D { Radius = (float)p.Size.X / 2, Height = (float)Math.Max(p.Size.Y, p.Size.X) };
            case Form.Hull: return new ConvexPolygonShape3D { Points = Array.ConvertAll(p.Hull, G) };
            default: return new BoxShape3D { Size = G(p.Size) };
        }
    }
    internal void Forget(GodotBody b)
    {
        bodies.Remove(b.Node.GetInstanceId());
        if (b.Shell != null) bodies.Remove(b.Shell.GetInstanceId());
        // Out of the world at once, not at the end of the frame.
        b.Node.GetParent()?.RemoveChild(b.Node); b.Node.QueueFree();
    }
    public void Join(IBody a, IBody c, V3 at, V3 axis, bool hinge, double lo, double hi)
    {
        Node3D A = ((GodotBody)a).Node, C = ((GodotBody)c).Node; Joint3D joint;
        if (hinge)
        {
            // A hinge of Godot turns around its own z.
            Vector3 z = G(axis).Normalized(), x = Math.Abs(z.Y) < 0.9f ? Vector3.Up.Cross(z).Normalized() : Vector3.Right.Cross(z).Normalized(); var h = new HingeJoint3D();
            h.SetFlag(HingeJoint3D.Flag.UseLimit, true); h.SetParam(HingeJoint3D.Param.LimitLower, Mathf.DegToRad((float)lo)); h.SetParam(HingeJoint3D.Param.LimitUpper, Mathf.DegToRad((float)hi));
            joint = h; joint.Transform = new Transform3D(new Basis(x, z.Cross(x), z), G(at));
        }
        else joint = new PinJoint3D { Position = G(at) };
        joint.ExcludeNodesFromCollision = true; joint.TopLevel = true;
        joint.NodeA = "../.."; C.AddChild(joint); joint.NodeA = joint.GetPathTo(A); joint.NodeB = joint.GetPathTo(C);
    }
    public IBody Loosen(object key, double mass)
    {
        if (!(key is CollisionShape3D shape) || !(shape.GetParent() is PhysicsBody3D old)) return null;
        var form = shape.Shape is ConcavePolygonShape3D c ? new ConvexPolygonShape3D { Points = c.GetFaces() } : shape.Shape;
        var body = new RigidBody3D { Mass = (float)mass, ContinuousCd = true, CollisionLayer = Group.World, CollisionMask = (uint)Group.Meets(Group.World), Transform = shape.GlobalTransform.Orthonormalized() };
        AddChild(body);
        body.AddChild(new CollisionShape3D { Shape = form, Scale = shape.GlobalTransform.Basis.Scale });
        // What was drawn moves along: meshes beside the shape, or the mesh that carried the body.
        if (old.GetParent() is MeshInstance3D carrier) carrier.Reparent(body); else foreach (var n in old.GetChildren()) if (n is MeshInstance3D || old.GetShapeOwners().Length == 1 && n is Node3D && !(n is CollisionShape3D)) n.Reparent(body);
        shape.Disabled = true;
        return BodyOf(body);
    }
}

static class KimpactShapes
{
    public static int ShapeOwnerGetShapeCountAll(this CollisionObject3D o) { int n = 0; foreach (int id in o.GetShapeOwners()) n += o.ShapeOwnerGetShapeCount((uint)id); return n; }
}
