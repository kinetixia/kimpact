using System.Collections.Generic;
using Godot;
using Kimpact;

/// <summary>A solid body of Godot, the way kimpact sees it.</summary>
public sealed class GodotBody : IBody
{
    readonly KimpactWorld owner; readonly RigidBody3D body;
    public readonly PhysicsBody3D Node; public AnimatableBody3D Shell; public Godot.Collections.Array<Rid> Self { get; private set; }
    public object Tag { get; }
    public GodotBody(KimpactWorld owner, PhysicsBody3D node, object tag) { this.owner = owner; Node = node; body = node as RigidBody3D; Tag = tag; Ready(); }
    internal void Ready() { Self = new Godot.Collections.Array<Rid> { Node.GetRid() }; if (Shell != null) Self.Add(Shell.GetRid()); }
    PhysicsDirectBodyState3D State => PhysicsServer3D.BodyGetDirectState(Node.GetRid());

    // Bodies made by kimpact have their centre of mass in the middle.
    public V3 P => Tag != null || body == null ? KimpactWorld.K(Node.GlobalPosition) : KimpactWorld.K(Node.GlobalPosition + State.CenterOfMass);
    public Quat Q => KimpactWorld.K(Node.GlobalBasis.GetRotationQuaternion());
    public V3 V { get => body == null ? default : KimpactWorld.K(body.LinearVelocity); set { if (body != null) { body.Sleeping = false; body.LinearVelocity = KimpactWorld.G(value); } } }
    public V3 W => body == null ? default : KimpactWorld.K(body.AngularVelocity);
    public double Mass => body?.Mass ?? double.PositiveInfinity;
    public bool Dynamic => body != null && !body.Freeze;
    public bool Asleep => body != null && body.Sleeping;
    public void Sleep() { if (body != null) body.Sleeping = true; }
    public void Wake() { if (body != null) body.Sleeping = false; }
    public void Remove() => owner.Forget(this);
    Vector3 Arm(V3 at) => KimpactWorld.G(at) - Node.GlobalPosition;
    public void Force(V3 f) => body?.ApplyCentralForce(KimpactWorld.G(f));
    public void ForceAt(V3 f, V3 at) => body?.ApplyForce(KimpactWorld.G(f), Arm(at));
    public void Torque(V3 t) => body?.ApplyTorque(KimpactWorld.G(t));
    public void Impulse(V3 j) => body?.ApplyCentralImpulse(KimpactWorld.G(j));
    public void ImpulseAt(V3 j, V3 at) => body?.ApplyImpulse(KimpactWorld.G(j), Arm(at));
    public void Spin(V3 j) => body?.ApplyTorqueImpulse(KimpactWorld.G(j));
    public void Damp(double linear, double angular) { if (body == null) return; body.LinearDamp = (float)linear; body.AngularDamp = (float)angular; }
    public void Touches(List<Contact> into)
    {
        if (body == null) return;
        var s = State;
        for (int i = 0, n = s.GetContactCount(); i < n; i++)
        {
            if (!(s.GetContactColliderObject(i) is CollisionObject3D other)) continue;
            var b = owner.BodyOf(other); Vector3 at = s.GetContactLocalPosition(i);
            // The outside of a car is pushed by nobody in Godot, so the car itself gets the blow.
            if (b?.Shell != null && other == b.Shell) b.ImpulseAt(-KimpactWorld.K(s.GetContactImpulse(i)), KimpactWorld.K(at));
            into.Add(new Contact { Body = b, Key = owner.KeyOf(other, s.GetContactColliderShape(i)), At = KimpactWorld.K(at) });
        }
    }
}
