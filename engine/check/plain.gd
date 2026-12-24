extends Node3D
# A game in GDScript, far away from the other scenes.
var world
var car
var time := 0.0
var heard := []

func _ready():
	world = load("res://kimpact/KimpactWorld.cs").new()
	add_child(world)
	world.connect("ThingBroke", func(material, _at, _kg): heard.append(material))
	car = world.SpawnCar("Tiny", Vector3(800, 0, 0), 0.0, null)
	world.SpawnThing("Box", Vector3(0.5, 0.5, 0.5), "Wood", Vector3(820, 6, 0), 0.12, false)

func _physics_process(delta):
	if car == null: return
	time += delta
	world.DriveCar(car, 1.0, 0.0, 0.0, 0.0)
	if time > 5.0:
		print("GDSCRIPT ", "ok" if car.linear_velocity.length() > 6.0 and heard == ["Wood"] else "failed %s %s" % [car.linear_velocity, heard])
		car = null
