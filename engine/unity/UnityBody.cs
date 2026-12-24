using System.Collections.Generic;
using UnityEngine;
using Kimpact;

/// <summary>A solid body of Unity, the way kimpact sees it.</summary>
public sealed class UnityBody : IBody
{
    readonly KimpactWorld owner; public readonly GameObject Object; public Rigidbody Body; internal KimpactTouch Watch; internal readonly List<Collider> Colliders = new List<Collider>();
    public object Tag { get; }
    public UnityBody(KimpactWorld owner, GameObject o, Rigidbody body, object tag) { this.owner = owner; Object = o; Body = body; Tag = tag; }

    // Bodies made by kimpact have their centre of mass in the middle.
    public V3 P => KimpactWorld.K(Body == null ? Object.transform.position : Tag != null ? Body.position : Body.worldCenterOfMass);
    public Quat Q => KimpactWorld.K(Body == null ? Object.transform.rotation : Body.rotation);
#if UNITY_6000_0_OR_NEWER
    public V3 V { get => Body == null ? default : KimpactWorld.K(Body.linearVelocity); set { if (Body != null) Body.linearVelocity = KimpactWorld.U(value); } }
    public void Damp(double linear, double angular) { if (Body == null) return; Body.linearDamping = (float)linear; Body.angularDamping = (float)angular; }
#else
    public V3 V { get => Body == null ? default : KimpactWorld.K(Body.velocity); set { if (Body != null) Body.velocity = KimpactWorld.U(value); } }
    public void Damp(double linear, double angular) { if (Body == null) return; Body.drag = (float)linear; Body.angularDrag = (float)angular; }
#endif
    public V3 W => Body == null ? default : KimpactWorld.KTurn(Body.angularVelocity);
    public double Mass => Body == null ? double.PositiveInfinity : Body.mass;
    public bool Dynamic => Body != null && !Body.isKinematic;
    public bool Asleep => Body != null && Body.IsSleeping();
    public void Sleep() { if (Body != null) Body.Sleep(); }
    public void Wake() { if (Body != null) Body.WakeUp(); }
    public void Remove() => owner.Forget(this);
    public void Force(V3 f) { if (Body != null) Body.AddForce(KimpactWorld.U(f)); }
    public void ForceAt(V3 f, V3 at) { if (Body != null) Body.AddForceAtPosition(KimpactWorld.U(f), KimpactWorld.U(at)); }
    public void Torque(V3 t) { if (Body != null) Body.AddTorque(KimpactWorld.UTurn(t)); }
    public void Impulse(V3 j) { if (Body != null) Body.AddForce(KimpactWorld.U(j), ForceMode.Impulse); }
    public void ImpulseAt(V3 j, V3 at) { if (Body != null) Body.AddForceAtPosition(KimpactWorld.U(j), KimpactWorld.U(at), ForceMode.Impulse); }
    public void Spin(V3 j) { if (Body != null) Body.AddTorque(KimpactWorld.UTurn(j), ForceMode.Impulse); }
    public void Touches(List<Contact> into)
    {
        if (Watch == null) return;
        foreach (var (other, at) in Watch.Seen)
        {
            if (other == null) continue;
            var b = owner.BodyOf(other); into.Add(new Contact { Body = b, Key = b?.Tag != null ? (object)b : other, At = KimpactWorld.K(at) });
        }
    }
}
