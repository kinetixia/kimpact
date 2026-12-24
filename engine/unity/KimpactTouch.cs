using System.Collections.Generic;
using UnityEngine;

/// <summary>Remembers what a body touched in the last step. kimpact adds it by itself.</summary>
public sealed class KimpactTouch : MonoBehaviour
{
    static readonly List<KimpactTouch> used = new List<KimpactTouch>();
    internal readonly List<(Collider other, Vector3 at)> Seen = new List<(Collider, Vector3)>();
    void OnCollisionEnter(Collision c) => Note(c);
    void OnCollisionStay(Collision c) => Note(c);
    void Note(Collision c)
    {
        if (c.contactCount == 0 || Seen.Count >= 6) return;
        if (Seen.Count == 0) used.Add(this);
        var p = c.GetContact(0); Seen.Add((p.otherCollider, p.point));
    }
    internal static void Clear() { foreach (var t in used) t.Seen.Clear(); used.Clear(); }
}
