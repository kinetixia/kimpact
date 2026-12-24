using System;
using System.Collections.Generic;
using Godot;
using Kimpact;

/// <summary>One car on screen: turning wheels and bodywork that bends.</summary>
public sealed class KimpactCarView
{
    sealed class Skin { public MeshInstance3D Node; public ArrayMesh Mesh; public Transform3D To; public List<(Godot.Collections.Array data, Vector3[] rest, int[] weld, Godot.Material look)> Parts = new List<(Godot.Collections.Array, Vector3[], int[], Godot.Material)>(); }
    readonly Car car; readonly Node3D[] wheels = new Node3D[4]; readonly bool[] turned = new bool[4]; readonly List<Skin> skins = new List<Skin>(); double seen;

    public KimpactCarView(Car car, RigidBody3D body, Node3D model)
    {
        this.car = car; car.View = this;
        model.Transform = new Transform3D(model.Basis, new Vector3(0, -(float)car.Spec.ComHeight, 0)); body.AddChild(model);
        for (int i = 0; i < 4; i++) if (model.FindChild("Wheel" + (i + 1), true, false) is Node3D w) { wheels[i] = w; turned[i] = w.Basis.X.X < 0; }
        foreach (var n in model.FindChildren("*", "MeshInstance3D", true, false))
        {
            var m = (MeshInstance3D)n; bool wheel = false;
            foreach (var w in wheels) wheel |= w != null && (w == m || w.IsAncestorOf(m));
            if (wheel || m.Mesh == null) continue;
            var to = Transform3D.Identity; for (Node3D p = m; p != null && p != body; p = p.GetParentNode3D()) to = p.Transform * to;
            skins.Add(new Skin { Node = m, To = to });
        }
    }
    public void Update()
    {
        var s = car.State;
        for (int i = 0; i < 4; i++)
        {
            var n = wheels[i]; if (n == null) continue;
            var w = s.Wheels[i]; n.Position = new Vector3((float)w.Mount.X, (float)(w.Mount.Y - w.Reach + car.Spec.ComHeight), (float)w.Mount.Z);
            n.Basis = new Basis(Vector3.Up, -(float)w.Angle) * new Basis(Vector3.Right, -(float)w.Turn) * (turned[i] ? new Basis(Vector3.Up, Mathf.Pi) : Basis.Identity);
        }
        double mark = s.Crush.Mark;
        if (Math.Abs(mark - seen) >= 0.004) { seen = mark; foreach (var k in skins) Bend(k, s.Crush); }
    }
    static void Bend(Skin k, Crush crush)
    {
        if (k.Mesh == null)
        {
            var from = k.Node.Mesh;
            for (int i = 0; i < from.GetSurfaceCount(); i++)
            {
                var data = from.SurfaceGetArrays(i); var rest = data[(int)Mesh.ArrayType.Vertex].AsVector3Array(); var known = new Dictionary<(Vector3, Vector3), int>(); var weld = new int[rest.Length]; var normals = data[(int)Mesh.ArrayType.Normal].AsVector3Array();
                for (int v = 0; v < rest.Length; v++) { var key = (rest[v], normals.Length > v ? normals[v].Snapped(0.05f) : default); if (!known.TryGetValue(key, out int first)) known[key] = first = v; weld[v] = first; }
                k.Parts.Add((data, rest, weld, k.Node.GetActiveMaterial(i)));
            }
            k.Node.Mesh = k.Mesh = new ArrayMesh();
        }
        k.Mesh.ClearSurfaces(); var back = k.To.AffineInverse();
        for (int i = 0; i < k.Parts.Count; i++)
        {
            var (data, rest, weld, look) = k.Parts[i]; var now = new Vector3[rest.Length]; var index = data[(int)Mesh.ArrayType.Index].AsInt32Array();
            for (int v = 0; v < rest.Length; v++) { var q = KimpactWorld.K(k.To * rest[v]); now[v] = back * KimpactWorld.G(q + crush.Bend(q)); }
            // New normals: the old one turned the way the surface around it turned.
            Vector3[] before = Normals(rest, index, weld), after = Normals(now, index, weld), old = data[(int)Mesh.ArrayType.Normal].AsVector3Array();
            for (int v = 0; v < old.Length; v++) if (before[v].LengthSquared() > 0.5f && after[v].LengthSquared() > 0.5f) old[v] = before[v].Dot(after[v]) > 0.9999f ? old[v] : new Quaternion(before[v], after[v]).Normalized() * old[v];
            var fresh = data.Duplicate(); fresh[(int)Mesh.ArrayType.Vertex] = now; fresh[(int)Mesh.ArrayType.Normal] = old; fresh[(int)Mesh.ArrayType.Tangent] = default;
            k.Mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, fresh); k.Mesh.SurfaceSetMaterial(i, look);
        }
    }
    static Vector3[] Normals(Vector3[] p, int[] index, int[] weld)
    {
        var n = new Vector3[p.Length]; int count = index.Length > 0 ? index.Length : p.Length;
        for (int i = 0; i + 2 < count; i += 3)
        {
            int a = index.Length > 0 ? index[i] : i, b = index.Length > 0 ? index[i + 1] : i + 1, c = index.Length > 0 ? index[i + 2] : i + 2; Vector3 f = (p[c] - p[a]).Cross(p[b] - p[a]);
            n[weld[a]] += f; n[weld[b]] += f; n[weld[c]] += f;
        }
        for (int i = 0; i < n.Length; i++) if (weld[i] == i) n[i] = n[i].LengthSquared() > 1e-20f ? n[i].Normalized() : default;
        for (int i = 0; i < n.Length; i++) n[i] = n[weld[i]];
        return n;
    }
}

/// <summary>One person on screen: walks, falls, lies, gets up. Needs a skeleton with the bones of `kimpact model person`.</summary>
public sealed class KimpactPersonView
{
    public readonly Node3D Root; readonly Person person; readonly Skeleton3D skeleton; readonly PersonPose pose = new PersonPose(); readonly int[] bones = new int[PersonPose.Bones.Length];
    public KimpactPersonView(Person person, Node3D root)
    {
        this.person = person; Root = root; person.View = this;
        var found = root.FindChildren("*", "Skeleton3D", true, false); skeleton = found.Count > 0 ? (Skeleton3D)found[0] : null;
        if (skeleton == null) GD.PushWarning("kimpact: this model of a person has no skeleton.");
        for (int i = 0; i < bones.Length; i++) bones[i] = skeleton?.FindBone(PersonPose.Bones[i].name) ?? -1;
    }
    public void Update(double dt)
    {
        var now = pose.Update(person, dt);
        if (skeleton == null) return;
        // The skeleton travels with the hip, so that the renderer knows where the person is.
        Root.GlobalPosition = KimpactWorld.G(now[0].P); var back = skeleton.GlobalTransform.AffineInverse();
        for (int i = 0; i < bones.Length; i++) if (bones[i] >= 0) skeleton.SetBoneGlobalPose(bones[i], back * new Transform3D(new Basis(KimpactWorld.G(now[i].Q)), KimpactWorld.G(now[i].P)));
    }
}

/// <summary>Meshes and materials for things and their pieces.</summary>
public sealed class KimpactPaint
{
    readonly Dictionary<string, ImageTexture> sheets = new Dictionary<string, ImageTexture>(); readonly Dictionary<string, StandardMaterial3D> paints = new Dictionary<string, StandardMaterial3D>(); readonly Dictionary<string, ArrayMesh> shapes = new Dictionary<string, ArrayMesh>();
    public MeshInstance3D Mesh(Thing t)
    {
        string key = t.Piece != null ? null : $"{t.Shape} {t.Size} {t.Fill < 0.6} {Looks.Kind(t.Material.Name)}";
        if (key == null || !shapes.TryGetValue(key, out var mesh)) { mesh = Build(Mesh3.Of(t)); if (key != null) shapes[key] = mesh; }
        var p = Looks.Of(t);
        return new MeshInstance3D { Mesh = mesh, MaterialOverride = Material(p, t.Look is Color c ? c : new Color((float)p.R, (float)p.G, (float)p.B)), CastShadow = p.Alpha < 0.5 ? GeometryInstance3D.ShadowCastingSetting.Off : GeometryInstance3D.ShadowCastingSetting.On };
    }
    static ArrayMesh Build(Mesh3 m)
    {
        int n = m.Points.Count; var points = new Vector3[n]; var normals = new Vector3[n]; var uv = new Vector2[n]; var tone = new Color[n];
        // Godot wants its triangles clockwise.
        for (int i = 0; i < n; i++) { int j = i % 3 == 1 ? i + 1 : i % 3 == 2 ? i - 1 : i; points[j] = KimpactWorld.G(m.Points[i]); normals[j] = KimpactWorld.G(m.Normals[i]); uv[j] = new Vector2((float)m.Uv[i].u, (float)m.Uv[i].v); tone[j] = new Color((float)m.Tone[i].r, (float)m.Tone[i].g, (float)m.Tone[i].b); }
        var data = new Godot.Collections.Array(); data.Resize((int)Godot.Mesh.ArrayType.Max);
        data[(int)Godot.Mesh.ArrayType.Vertex] = points; data[(int)Godot.Mesh.ArrayType.Normal] = normals; data[(int)Godot.Mesh.ArrayType.TexUV] = uv; data[(int)Godot.Mesh.ArrayType.Color] = tone;
        var mesh = new ArrayMesh(); mesh.AddSurfaceFromArrays(Godot.Mesh.PrimitiveType.Triangles, data);
        return mesh;
    }
    StandardMaterial3D Material(Paint p, Color color)
    {
        color.A = (float)p.Alpha; string key = $"{p.Sheet} {color.ToHtml()} {p.Metal} {p.Rough}";
        if (paints.TryGetValue(key, out var m)) return m;
        paints[key] = m = new StandardMaterial3D { AlbedoColor = color, Metallic = (float)p.Metal, Roughness = (float)p.Rough, VertexColorUseAsAlbedo = true, TextureFilter = BaseMaterial3D.TextureFilterEnum.LinearWithMipmapsAnisotropic };
        if (p.Alpha < 1) { m.Transparency = BaseMaterial3D.TransparencyEnum.Alpha; m.CullMode = BaseMaterial3D.CullModeEnum.Disabled; }
        if (p.Sheet == null) return m;
        if (!sheets.TryGetValue(p.Sheet, out var sheet)) { var i = Image.CreateFromData(Looks.Side, Looks.Side, false, Image.Format.Rgb8, Looks.Sheet(p.Sheet)); i.GenerateMipmaps(); sheets[p.Sheet] = sheet = ImageTexture.CreateFromImage(i); }
        m.AlbedoTexture = sheet;
        return m;
    }
}
