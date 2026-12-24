using UnityEngine;

/// <summary>Says what an object of the map and everything below it is made of. Without it kimpact reads the name of the physics material.</summary>
public sealed class KimpactSurface : MonoBehaviour
{
    [Tooltip("Asphalt, Concrete, Grass, Mud, Ice, Wood, Metal and so on.")] public string surface = "Asphalt";
    [Tooltip("Newtons until a post or a sign gives way. 0: never.")] public float strength;
    [Tooltip("Kilograms, once it has broken off.")] public float mass = 90;
}
