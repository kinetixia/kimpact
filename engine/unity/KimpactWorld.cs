// kimpact in Unity. Put this on one empty object in your scene. Cars, people and things come from
// its methods. It takes five layers for itself, from firstLayer on. All others count as the map.
using System;
using System.Collections.Generic;
using UnityEngine;
using Kimpact;
using Form = Kimpact.Form;
#if UNITY_6000_0_OR_NEWER
using Slippery = UnityEngine.PhysicsMaterial;
using Mix = UnityEngine.PhysicsMaterialCombine;
#else
using Slippery = UnityEngine.PhysicMaterial;
using Mix = UnityEngine.PhysicMaterialCombine;
#endif

[DefaultExecutionOrder(1000)]
public sealed class KimpactWorld : MonoBehaviour, IEngine
{
    [Tooltip("Five layers from here on belong to kimpact.")] [Range(8, 27)] public int firstLayer = 24;
    [Tooltip("Millimetres of water on the roads: 0 dry, 0.5 wet, 5 a flood.")] public float roadWater;
    public Vector3 wind;
    [Tooltip("Draws things and dents by itself. Turn off to draw them your own way.")] public bool draw = true;
    World world;
    /// <summary>Everything happens in here: events, lists and settings.</summary>
    public World World => world ?? Make();

    readonly Dictionary<Collider, UnityBody> bodies = new Dictionary<Collider, UnityBody>(); readonly Dictionary<Rigidbody, UnityBody> strangers = new Dictionary<Rigidbody, UnityBody>();
    readonly Dictionary<Car, KimpactCarView> cars = new Dictionary<Car, KimpactCarView>(); readonly Dictionary<Person, KimpactPersonView> people = new Dictionary<Person, KimpactPersonView>();
    readonly KimpactPaint paint = new KimpactPaint(); readonly RaycastHit[] found = new RaycastHit[16]; int mapMask;

    // kimpact looks along -z with x to the right, Unity along +z: everything is mirrored on the way.
    public static V3 K(Vector3 v) => new V3(v.x, v.y, -v.z);
    public static Vector3 U(V3 v) => new Vector3((float)v.X, (float)v.Y, -(float)v.Z);
    public static Quat K(Quaternion q) => new Quat(-q.x, -q.y, q.z, q.w);
    public static Quaternion U(Quat q) => new Quaternion(-(float)q.X, -(float)q.Y, (float)q.Z, (float)q.W);
    /// <summary>Turning speeds and torques.</summary>
    public static V3 KTurn(Vector3 v) => new V3(-v.x, -v.y, v.z);
    public static Vector3 UTurn(V3 v) => new Vector3(-(float)v.X, -(float)v.Y, (float)v.Z);

    World Make()
    {
        world = new World(this);
        world.ThingAdded += t => { if (draw) paint.Draw(t, ((UnityBody)t.Body).Object); };
        var groups = new[] { Group.Cell, Group.Shell, Group.Person, Group.Walker, Group.Light }; mapMask = ~(1 << 2);
        for (int i = 0; i < 5; i++) mapMask &= ~(1 << (firstLayer + i));
        for (int i = 0; i < 5; i++)
        {
            for (int layer = 0; layer < 32; layer++) if ((mapMask >> layer & 1) == 1 || layer == 2) Physics.IgnoreLayerCollision(firstLayer + i, layer, (Group.Meets(groups[i]) & Group.World) == 0);
            for (int j = 0; j < 5; j++) Physics.IgnoreLayerCollision(firstLayer + i, firstLayer + j, (Group.Meets(groups[i]) & groups[j]) == 0);
        }
        return world;
    }
    void Awake() { if (world == null) Make(); }
    int LayerOf(int group) { switch (group) { case Group.Cell: return firstLayer; case Group.Shell: return firstLayer + 1; case Group.Person: return firstLayer + 2; case Group.Walker: return firstLayer + 3; case Group.Light: return firstLayer + 4; default: return 0; } }

    /// <summary>position: on the ground. heading: degrees, 0 looks along +z. model: the .glb of `kimpact model` (import it with glTFast), or your own with children named Wheel1 to Wheel4 (front left, front right, rear left, rear right).</summary>
    public Car AddCar(CarCard card, Vector3 position, float heading = 0, GameObject model = null, float speed = 0, bool driver = true, bool belted = true)
    {
        var car = World.AddCar(card, K(position), -heading * Mathf.Deg2Rad, speed, driver, belted);
        if (model != null) cars[car] = new KimpactCarView(car, ObjectOf(car).transform, Instantiate(model));
        return car;
    }
    /// <summary>The solid body of a car, for cameras and sounds. Do not move it.</summary>
    public GameObject ObjectOf(Car car) => ((UnityBody)car.Body).Object;
    public Person AddPerson(Vector3 feet, float heading = 0, GameObject model = null, float height = 1.76f, float mass = 75)
    {
        var p = World.AddPerson(K(feet), -heading * Mathf.Deg2Rad, height, mass);
        if (model != null) people[p] = new KimpactPersonView(p, Instantiate(model));
        return p;
    }
    /// <summary>shape: Box, Ball or Cylinder (standing). size: outer size in metres. fill: how much of it is solid, 0.12 for a crate.</summary>
    public Thing AddThing(Shape shape, Vector3 size, string material, Vector3 position, float fill = 1, bool isFixed = false, Quaternion? rotation = null, Vector3 velocity = default, Color? color = null)
        => World.AddThing(new ThingSpec { Shape = shape, Size = new V3(size.x, size.y, size.z), Material = material, Position = K(position), Fill = fill, Fixed = isFixed, Rotation = K(rotation ?? Quaternion.identity), Velocity = K(velocity), Look = color });
    /// <summary>max.y is the surface.</summary>
    public Water AddWater(Vector3 min, Vector3 max) { var w = new Water { Min = new V3(min.x, min.y, -max.z), Max = new V3(max.x, max.y, -min.z) }; World.Waters.Add(w); return w; }
    /// <summary>kg: kilograms of TNT. A hand grenade is about 0.2, a gas bottle 5.</summary>
    public void Blast(Vector3 at, float kg) => World.Blast(K(at), kg);
    public void Remove(Car c) { cars.Remove(c); World.Remove(c); }
    public void Remove(Person p) { if (people.TryGetValue(p, out var v)) { Destroy(v.Root); people.Remove(p); } World.Remove(p); }

    void FixedUpdate()
    {
        World.RoadWater = roadWater; World.Wind = K(wind); World.Step(Time.fixedDeltaTime);
        KimpactTouch.Clear();
    }
    void LateUpdate()
    {
        foreach (var c in cars.Values) c.Update();
        foreach (var p in people.Values) p.Update(Time.deltaTime);
    }

    // What kimpact asks of the engine. The limits of a hinge are held by kimpact itself.
    public bool Limits => false;
    public RayHit Cast(V3 from, V3 dir, double far, IBody own, int mask)
    {
        int layers = (mask & Group.World) != 0 ? mapMask : 0; foreach (int g in new[] { Group.Cell, Group.Shell, Group.Person, Group.Walker, Group.Light }) if ((mask & g) != 0) layers |= 1 << LayerOf(g);
        int n = Physics.RaycastNonAlloc(U(from), U(dir), found, (float)far, layers, QueryTriggerInteraction.Ignore), best = -1;
        for (int i = 0; i < n; i++) if ((best < 0 || found[i].distance < found[best].distance) && (own == null || BodyOf(found[i].collider) != own)) best = i;
        if (best < 0) return default;
        var h = found[best]; var body = BodyOf(h.collider);
        return new RayHit { Hit = true, T = h.distance, Normal = K(h.normal), Body = body, Key = body?.Tag != null ? (object)body : h.collider };
    }
    internal UnityBody BodyOf(Collider c)
    {
        if (bodies.TryGetValue(c, out var b)) return b;
        var r = c.attachedRigidbody;
        if (r == null) return null;
        // Somebody else's body, such as a door or a rolling bin.
        if (!strangers.TryGetValue(r, out b)) strangers[r] = b = new UnityBody(this, r.gameObject, r, null);
        return b;
    }
    public Info Look(object key)
    {
        var c = (Collider)key; var s = c.GetComponentInParent<KimpactSurface>();
        if (s != null) return new Info { Surface = s.surface, Strength = s.strength, Mass = s.mass };
        return new Info { Surface = c.sharedMaterial != null ? c.sharedMaterial.name : null };
    }
    public IBody Create(BodySpec k)
    {
        var o = new GameObject(k.Name); o.SetActive(false); o.transform.SetParent(transform, false); o.transform.SetPositionAndRotation(U(k.P), U(k.Q));
        var slip = new Slippery { dynamicFriction = (float)k.Friction, staticFriction = (float)k.Friction, bounciness = (float)k.Bounce, bounceCombine = Mix.Maximum, frictionCombine = k.Friction == 0 ? Mix.Minimum : Mix.Average };
        var body = new UnityBody(this, o, null, k.Tag); int number = 0;
        foreach (var p in k.Parts)
        {
            var part = o;
            if (k.Parts.Count > 1) { part = new GameObject("Part" + ++number); part.transform.SetParent(o.transform, false); part.transform.localPosition = U(p.At); }
            part.layer = LayerOf(p.Group);
            var c = ColliderOf(part, p); c.sharedMaterial = slip; bodies[c] = body; body.Colliders.Add(c);
        }
        if (!k.Fixed)
        {
            var r = o.AddComponent<Rigidbody>(); r.mass = (float)k.Mass; r.useGravity = true; r.interpolation = RigidbodyInterpolation.Interpolate; r.collisionDetectionMode = k.Fast ? CollisionDetectionMode.ContinuousDynamic : CollisionDetectionMode.Discrete;
            r.maxAngularVelocity = 60; r.centerOfMass = Vector3.zero; if (k.Inertia is V3 i) { r.inertiaTensor = new Vector3((float)i.X, (float)i.Y, (float)i.Z); r.inertiaTensorRotation = Quaternion.identity; }
            if (k.NoTurn) r.constraints = RigidbodyConstraints.FreezeRotation; if (k.NoSleep) r.sleepThreshold = 0;
            if (k.Contacts) body.Watch = o.AddComponent<KimpactTouch>();
            body.Body = r; body.Damp(0, k.AngularDamp);
        }
        o.SetActive(true);
        if (body.Body != null) { body.V = k.V; body.Body.angularVelocity = UTurn(k.W); }
        return body;
    }
    static Collider ColliderOf(GameObject o, Part p)
    {
        switch (p.Form)
        {
            case Form.Box: { var c = o.AddComponent<BoxCollider>(); c.size = new Vector3((float)p.Size.X, (float)p.Size.Y, (float)p.Size.Z); return c; }
            case Form.Ball: { var c = o.AddComponent<SphereCollider>(); c.radius = (float)p.Size.X / 2; return c; }
            case Form.Capsule: { var c = o.AddComponent<CapsuleCollider>(); c.radius = (float)p.Size.X / 2; c.height = (float)p.Size.Y; return c; }
        }
        var points = new List<Vector3>();
        if (p.Form == Form.Hull) foreach (var q in p.Hull) points.Add(U(q));
        else for (int i = 0; i < 24; i++) foreach (int y in new[] { -1, 1 }) points.Add(new Vector3(Mathf.Cos(i * Mathf.PI / 12) * (float)p.Size.X / 2, y * (float)p.Size.Y / 2, Mathf.Sin(i * Mathf.PI / 12) * (float)p.Size.Z / 2));
        // A convex collider only looks at the corners. The triangles are there because a mesh needs some.
        var corners = new List<int>(); for (int i = 0; i + 2 < points.Count; i++) { corners.Add(i); corners.Add(i + 1); corners.Add(i + 2); }
        var mesh = new Mesh { name = "Hull" }; mesh.SetVertices(points); mesh.SetTriangles(corners, 0);
        var hull = o.AddComponent<MeshCollider>(); hull.convex = true; hull.sharedMesh = mesh;
        return hull;
    }
    internal void Forget(UnityBody b)
    {
        foreach (var c in b.Colliders) { bodies.Remove(c); if (c is MeshCollider m) Destroy(m.sharedMesh); }
        // Out of the world at once, not at the end of the frame.
        b.Object.SetActive(false); Destroy(b.Object);
    }
    public void Join(IBody a, IBody c, V3 at, V3 axis, bool hinge, double lo, double hi)
    {
        var A = (UnityBody)a; var C = (UnityBody)c; Vector3 anchor = C.Object.transform.InverseTransformPoint(U(at)); Joint joint;
        if (hinge) joint = C.Object.AddComponent<HingeJoint>();
        else { var j = C.Object.AddComponent<ConfigurableJoint>(); j.xMotion = j.yMotion = j.zMotion = ConfigurableJointMotion.Locked; joint = j; }
        joint.axis = C.Object.transform.InverseTransformDirection(UTurn(axis)); joint.anchor = anchor; joint.connectedBody = A.Body; joint.enableCollision = false;
        A.Body.solverIterations = C.Body.solverIterations = 16;
    }
    public IBody Loosen(object key, double mass)
    {
        var c = key as Collider;
        if (c == null) return null;
        if (c is MeshCollider m) m.convex = true;
        // Objects marked as static cannot move in Unity.
        var r = c.gameObject.AddComponent<Rigidbody>(); r.mass = (float)mass; r.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
        return BodyOf(c);
    }
}
