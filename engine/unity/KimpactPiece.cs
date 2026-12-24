using UnityEngine;

/// <summary>Frees the mesh of a broken piece together with it. kimpact adds it by itself.</summary>
public sealed class KimpactPiece : MonoBehaviour
{
    void OnDestroy() { var f = GetComponent<MeshFilter>(); if (f != null) Destroy(f.sharedMesh); }
}
