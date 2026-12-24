using System;
using System.Collections.Generic;
using UnityEngine;
using Kimpact;

/// <summary>One car on screen: turning wheels and bodywork that bends.</summary>
public sealed class KimpactCarView
{
    sealed class Skin { public MeshFilter Filter; public Mesh Mesh; public Vector3[] Rest, Normals, Before; public int[] Index, Weld; public Matrix4x4 To; }
    readonly Car car; readonly Transform body; readonly Transform[] wheels = new Transform[4]; readonly Quaternion[] rest = new Quaternion[4]; readonly List<Skin> skins = new List<Skin>(); double seen;

    public KimpactCarView(Car car, Transform body, GameObject model)
    {
        this.car = car; this.body = body; car.View = this;
        var root = model.transform; root.SetParent(body, false); root.localPosition = new Vector3(0, -(float)car.Spec.ComHeight, 0); root.localRotation = Quaternion.identity;
        foreach (var t in model.GetComponentsInChildren<Transform>(true)) for (int i = 0; i < 4; i++) if (t.name == "Wheel" + (i + 1)) wheels[i] = t;
        // A car has its front wheels ahead. Models from a .glb look the other way in Unity.
        if (wheels[0] != null && body.InverseTransformPoint(wheels[0].position).z < 0) root.localRotation = Quaternion.Euler(0, 180, 0);
        for (int i = 0; i < 4; i++) if (wheels[i] != null) rest[i] = Quaternion.Inverse(body.rotation) * wheels[i].rotation;
        foreach (var f in model.GetComponentsInChildren<MeshFilter>(true))
        {
            bool wheel = false; foreach (var w in wheels) wheel |= w != null && f.transform.IsChildOf(w);
            if (wheel || f.sharedMesh == null) continue;
            if (!f.sharedMesh.isReadable) { Debug.LogWarning($"kimpact: {f.name} cannot bend. Turn on Read/Write in the import settings of the model."); continue; }
            skins.Add(new Skin { Filter = f, To = body.worldToLocalMatrix * f.transform.localToWorldMatrix });
        }
    }
    public void Update()
    {
        if (body == null) return;
        var s = car.State;
        for (int i = 0; i < 4; i++)
        {
            if (wheels[i] == null) continue;
            var w = s.Wheels[i]; wheels[i].position = body.TransformPoint(new Vector3((float)w.Mount.X, (float)(w.Mount.Y - w.Reach), -(float)w.Mount.Z));
            wheels[i].rotation = body.rotation * Quaternion.AngleAxis((float)w.Angle * Mathf.Rad2Deg, Vector3.up) * Quaternion.AngleAxis((float)w.Turn * Mathf.Rad2Deg, Vector3.right) * rest[i];
        }
        double mark = s.Crush.Mark;
        if (Math.Abs(mark - seen) >= 0.004) { seen = mark; foreach (var k in skins) Bend(k, s.Crush); }
    }
    static void Bend(Skin k, Crush crush)
    {
        if (k.Mesh == null)
        {
            // A copy of its own: other cars share the original.
            k.Mesh = k.Filter.mesh; k.Mesh.MarkDynamic(); k.Rest = k.Mesh.vertices; k.Normals = k.Mesh.normals; k.Index = k.Mesh.triangles; k.Weld = new int[k.Rest.Length]; var known = new Dictionary<(Vector3, Vector3Int), int>();
            for (int v = 0; v < k.Rest.Length; v++) { var key = (k.Rest[v], k.Normals.Length > v ? Vector3Int.RoundToInt(k.Normals[v] * 20) : default); if (!known.TryGetValue(key, out int first)) known[key] = first = v; k.Weld[v] = first; }
            k.Before = Facing(k.Rest, k);
        }
        var now = new Vector3[k.Rest.Length]; var back = k.To.inverse;
        for (int v = 0; v < now.Length; v++) { var q = KimpactWorld.K(k.To.MultiplyPoint3x4(k.Rest[v])); now[v] = back.MultiplyPoint3x4(KimpactWorld.U(q + crush.Bend(q))); }
        // New normals: the old one turned the way the surface around it turned.
        var after = Facing(now, k); var normals = new Vector3[k.Normals.Length];
        for (int v = 0; v < normals.Length; v++) normals[v] = Vector3.Dot(k.Before[v], after[v]) > 0.9999f ? k.Normals[v] : Quaternion.FromToRotation(k.Before[v], after[v]) * k.Normals[v];
        k.Mesh.vertices = now; if (normals.Length > 0) k.Mesh.normals = normals; k.Mesh.RecalculateBounds();
    }
    static Vector3[] Facing(Vector3[] p, Skin k)
    {
        var n = new Vector3[p.Length];
        for (int i = 0; i + 2 < k.Index.Length; i += 3) { int a = k.Index[i], b = k.Index[i + 1], c = k.Index[i + 2]; var f = Vector3.Cross(p[b] - p[a], p[c] - p[a]); n[k.Weld[a]] += f; n[k.Weld[b]] += f; n[k.Weld[c]] += f; }
        // Not Vector3.normalized: it gives up on small triangles.
        for (int i = 0; i < n.Length; i++) if (k.Weld[i] == i) { float l = n[i].magnitude; n[i] = l > 1e-12f ? n[i] / l : Vector3.up; }
        for (int i = 0; i < n.Length; i++) n[i] = n[k.Weld[i]];
        return n;
    }
}

/// <summary>One person on screen: walks, falls, lies, gets up. Needs the bones of `kimpact model person`.</summary>
public sealed class KimpactPersonView
{
    public readonly GameObject Root; readonly Person person; readonly PersonPose pose = new PersonPose(); readonly Transform[] bones = new Transform[PersonPose.Bones.Length]; readonly Quaternion[] rest = new Quaternion[PersonPose.Bones.Length];
    public KimpactPersonView(Person person, GameObject root)
    {
        this.person = person; Root = root; person.View = this; root.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
        foreach (var t in root.GetComponentsInChildren<Transform>(true)) for (int i = 0; i < bones.Length; i++) if (t.name == PersonPose.Bones[i].name) { bones[i] = t; rest[i] = t.rotation; }
        // The model looks along -z after its import, a person of Unity along +z.
        var left = Array.FindIndex(PersonPose.Bones, b => b.name == "LeftUpperArm");
        if (bones[left] != null && bones[left].position.x > 0) for (int i = 0; i < rest.Length; i++) rest[i] = Quaternion.Euler(0, 180, 0) * rest[i];
        foreach (var s in root.GetComponentsInChildren<SkinnedMeshRenderer>(true)) s.updateWhenOffscreen = true;
        if (bones[0] == null) Debug.LogWarning("kimpact: this model of a person has no bone named LowerTorso.");
    }
    public void Update(float dt)
    {
        var now = pose.Update(person, dt);
        for (int i = 0; i < bones.Length; i++) if (bones[i] != null) bones[i].SetPositionAndRotation(KimpactWorld.U(now[i].P), KimpactWorld.U(now[i].Q) * rest[i]);
    }
}

/// <summary>Meshes and materials for things and their pieces. Works with the built-in pipeline, URP and HDRP.</summary>
public sealed class KimpactPaint
{
    readonly Dictionary<string, Texture2D> sheets = new Dictionary<string, Texture2D>(); readonly Dictionary<string, UnityEngine.Material> paints = new Dictionary<string, UnityEngine.Material>(); readonly Dictionary<string, Mesh> shapes = new Dictionary<string, Mesh>(); UnityEngine.Material plain;
    public void Draw(Thing t, GameObject o)
    {
        string key = t.Piece != null ? null : $"{t.Shape} {t.Size} {t.Fill < 0.6} {Looks.Kind(t.Material.Name)}";
        if (key == null || !shapes.TryGetValue(key, out var mesh)) { mesh = Build(Mesh3.Of(t)); if (key != null) shapes[key] = mesh; }
        var p = Looks.Of(t); var color = t.Look is Color c ? c : new Color((float)p.R, (float)p.G, (float)p.B); var r = o.AddComponent<MeshRenderer>(); var main = Material(p, color); o.AddComponent<MeshFilter>().sharedMesh = mesh;
        // The second part of a mesh is the iron around a barrel.
        r.sharedMaterials = mesh.subMeshCount > 1 ? new[] { main, Material(p, new Color(color.r * 0.2f, color.g * 0.25f, color.b * 0.36f)) } : new[] { main };
        if (p.Alpha < 0.5) r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        if (key == null) o.AddComponent<KimpactPiece>();
    }
    static Mesh Build(Mesh3 m)
    {
        int n = m.Points.Count; var points = new Vector3[n]; var normals = new Vector3[n]; var uv = new Vector2[n]; var light = new List<int>(); var dark = new List<int>();
        for (int i = 0; i < n; i++) { points[i] = KimpactWorld.U(m.Points[i]); normals[i] = KimpactWorld.U(m.Normals[i]); uv[i] = new Vector2((float)m.Uv[i].u, (float)m.Uv[i].v); (m.Tone[i - i % 3].r < 0.5 ? dark : light).Add(i); }
        var mesh = new Mesh { name = "Thing" }; if (n > 65000) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
        mesh.vertices = points; mesh.normals = normals; mesh.uv = uv; mesh.subMeshCount = dark.Count > 0 ? 2 : 1; mesh.SetTriangles(light, 0); if (dark.Count > 0) mesh.SetTriangles(dark, 1);
        mesh.RecalculateTangents();
        return mesh;
    }
    UnityEngine.Material Material(Paint p, Color color)
    {
        color.a = (float)p.Alpha; string key = $"{p.Sheet} {color} {p.Metal} {p.Rough}";
        if (paints.TryGetValue(key, out var m)) return m;
        // The material of a plain cube fits the pipeline of the project and is in every build.
        if (plain == null) { var cube = GameObject.CreatePrimitive(PrimitiveType.Cube); cube.SetActive(false); plain = cube.GetComponent<MeshRenderer>().sharedMaterial; UnityEngine.Object.Destroy(cube); }
        paints[key] = m = new UnityEngine.Material(plain) { name = "kimpact " + key };
        void Number(string name, double v) { if (m.HasProperty(name)) m.SetFloat(name, (float)v); }
        foreach (var name in new[] { "_BaseColor", "_Color" }) if (m.HasProperty(name)) m.SetColor(name, color);
        Number("_Metallic", p.Metal); Number("_Smoothness", 1 - p.Rough); Number("_Glossiness", 1 - p.Rough);
        if (p.Alpha < 1)
        {
            Number("_Surface", 1); Number("_SurfaceType", 1); Number("_Mode", 3); Number("_SrcBlend", 1); Number("_DstBlend", 10); Number("_ZWrite", 0); Number("_Cull", 0); m.renderQueue = 3000; m.SetOverrideTag("RenderType", "Transparent");
            m.EnableKeyword("_ALPHAPREMULTIPLY_ON"); m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
        }
        if (p.Sheet == null) return m;
        if (!sheets.TryGetValue(p.Sheet, out var sheet)) { sheets[p.Sheet] = sheet = new Texture2D(Looks.Side, Looks.Side, TextureFormat.RGB24, true) { name = "kimpact " + p.Sheet, wrapMode = TextureWrapMode.Repeat, anisoLevel = 8 }; sheet.SetPixelData(Looks.Sheet(p.Sheet), 0); sheet.Apply(true, true); }
        foreach (var name in new[] { "_BaseMap", "_BaseColorMap", "_MainTex" }) if (m.HasProperty(name)) m.SetTexture(name, sheet);
        return m;
    }
}
