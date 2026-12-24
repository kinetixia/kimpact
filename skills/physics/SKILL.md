---
name: physics
description: "Realistic physics of a whole game: car handling and crash damage, ragdolls and injuries, things with true weight that break, float, get blown away, explosions. For browser games, Godot and Unity, with models. Use for a drivable car, a crash, a pedestrian hit, falls, crates, breaking glass or walls, water, wind, a blast, fizyka gry, jazda autem, wypadek, ragdoll, obrażenia, niszczenie, tłuczenie szyb, pływanie, wybuch. Not for maps, UI, game rules or general performance work."
---

# Physics of a whole game

Command: `node "${CLAUDE_PLUGIN_ROOT}/dist/kimpact.mjs"`. Run it in the user's project folder. Do not rewrite the physics by hand. Install it, then connect it to the game.

First find out where the game runs: a browser game (`package.json` with three.js or similar, an HTML page), Godot (`project.godot`), Unity (`Assets/`) or something else.

## Browser and other JavaScript games

1. `install <source folder> --for web` writes the modules to `kimpact/`.
2. The game needs its own `@dimforge/rapier3d-compat`, and `three` for the models. Install them if missing.
3. Connect them:

```js
import * as THREE from 'three'
import R from '@dimforge/rapier3d-compat'
import { Kimpact } from './kimpact/rapier.js'
import { Look, PersonView } from './kimpact/three.js'
import { cars } from './kimpact/index.js'

await R.init()
const world = new R.World({ x: 0, y: -9.81, z: 0 })
world.timestep = 1 / 60
const physics = new Kimpact(R, world, { on: (name, e) => {} })   // crash, hurt, topple, ejected, break, knock, blast, gone
physics.describe(groundCollider, { surface: 'Asphalt' })
physics.describe(lampCollider, { surface: 'Metal', strength: 60e3, mass: 95 })   // breaks off

const look = new Look(THREE), car = physics.addCar(cars.Hatchback, { position: { x: 0, y: 0, z: 0 }, angle: 0 })
const view = look.car(car.spec, { color: '#8e1b1d', detail: 0.55 })
scene.add(view.group)
const person = physics.addPerson({ position: { x: 3, y: 0, z: -9 } }), body = new PersonView(look, { height: 1.76, top: '#334' })
scene.add(body.group)

physics.addThing({ material: 'Wood', size: 0.6, fill: 0.11, position: { x: 2, y: 0.3, z: -6 } })          // a crate
const goods = look.things(scene, physics)   // draws all things and their pieces

// a fixed step of 1/60 s, as often as needed
car.input.throttle = 1          // throttle, brake, handbrake 0..1, steer -1..1 (right is positive)
person.want = { x: 1.4, y: 0, z: 0 }   // walking speed in m/s
physics.step(1 / 60); world.step()
// every drawn frame
view.update(car.state, car.body.translation(), car.body.rotation(), car.input)
body.update(person, dt)
goods.update()
```

- Metres, kilograms, seconds, y up. A car looks along -z. `position` is the point on the ground under it.
- Call `physics.step` before `world.step`, always with the same fixed step. Never step with the raw frame time.
- Colliders that were not described count as asphalt.
- For good looks use `look.sky(renderer)`: `scene.background = sky.background`, `scene.environment = sky.texture`. Without an environment the paint looks flat.
- `view.from(distance)` and `body.from(distance)` hide details far away. `detail` 0.35 to 0.6 is enough for traffic.
- `sound.js` has `CarSound`: engine and crash sounds made in Web Audio, start it after the first click.
- Another JavaScript physics engine: use `newCar`, `feelGround` and `stepCar` from `index.js`. They need a ray cast and give back forces and the new motion.

## Things, water, wind, blasts

```js
physics.addThing({ material: 'Glass', size: { x: 1, y: 1, z: 0.004 }, position, fixed: true })      // a window
physics.addThing({ material: 'Metal', shape: 'cylinder', size: { x: 0.58, y: 0.88, z: 0.58 }, fill: 0.0095, position })
physics.addWater({ min: { x: -9, y: -4, z: -9 }, max: { x: 9, y: 0, z: 9 } })   // max.y is the surface
physics.wind = { x: 8, y: 0, z: 0 }                                             // m/s
physics.blast({ x: 0, y: 0.5, z: 0 }, 2)                                        // kilograms of TNT
```

- Weight, friction, bounce and strength come from `material` and the real size. Never set a mass by feel. Names are in `matter.js` (Wood, Metal, Glass, Brick, Concrete, Ice, Ceramic, Rubber, Cardboard, Plastic and others). `things` prints typical weights and the height from which a thing breaks.
- `fill` is how much of the thing is solid. A crate has about 0.11, a steel barrel 0.0095, a football 0.066. Below 0.6 it breaks into boards or walls, not lumps.
- `shape`: box, ball, cylinder (standing). `rotation` is a quaternion. `color` tints it, `breaks: false` keeps it whole, `hidden: true` when the game draws it itself.
- Pieces are limited: `physics.things.most = 240`. The oldest go first. Lower it for phones.
- The `break` event gives `{ thing, pieces, at, joules }`. Use it for sound (`CarSound.hit`, `.blast`), dust and score.
- A blast only computes physics. Fire, smoke and light are up to the game.
- Cars float for about a minute and then sink. People swim by themselves in deep water.

## Godot and Unity

`install <project> --for godot` or `--for unity` copies the same physics as C# into `kimpact/` (Unity: `Assets/kimpact/`). Own cars from `.kimpact/cars.json` go into `CarCards.cs`, so install again after a change. `model <car>` and `model person` write the `.glb` files.

- One `KimpactWorld` per scene: a node in Godot, a component on an empty object in Unity. Make everything through it: `AddCar`, `AddPerson`, `AddThing`, `AddWater`, `Blast`, `Remove`. `KimpactWorld.World` has the events (`Crashed`, `DriverHurt`, `Ejected`, `PersonHurt`, `Toppled`, `Broke`, `Knocked`, `Exploded`) and lists. Drive with `car.Input`, walk with `person.Want` in m/s.
- `World`, `CarCards`, `Shape` and the rest are in the namespace `Kimpact`. There -z is forward in both engines. `KimpactWorld.K` and `.G` (Godot) or `.U` (Unity) convert vectors.
- Do not move bodies of kimpact from outside and do not add a second physics to them, such as `VehicleBody3D` or wheel colliders.
- Godot: needs the .NET edition and a C# project (a `.csproj`, made by "Create C# Solution"). Jolt is the better choice in the project settings. The map stays on collision layer 1, kimpact uses 1 to 6. Say what the ground is with metadata `surface` on the body or its shape, and `strength` (newtons) and `mass` on posts that may break off. GDScript: `SpawnCar(name, position, angle, model)` gives the body, then `DriveCar(body, throttle, brake, steer, handbrake)`, `SpawnThing(...)`, signals `CarCrashed`, `ThingBroke`, `SomebodyHurt`.
- Unity: the map gets a `KimpactSurface` component, or physics materials named like the surface. kimpact takes five layers from `firstLayer` (24) on. Import models with glTFast and turn on Read/Write, or the metal cannot bend. An own car model needs children `Wheel1` to `Wheel4` (front left, front right, rear left, rear right). Tell the user that it was compiled against Unity 2021.3 but never run in the editor, and ask what they see.
- A fixed step of 1/60 s is what was tested.
- Unreal gets models only. Its physics would have to be ported from `engine/core/*.cs`.

## A new car

Write a data sheet into `.kimpact/cars.json` under its name, with the fields of a built-in one (`kimpact/cars.js` after an install). Take mass, wheelbase, tyres, power, torque and gears from a source and tell the user which. If there is a road test, add its numbers under `real` and run `fit <name>`. Check with `measure <name>`, which prints game and real side by side. Do not name a car after a brand and do not add logos.

## Check before you say it works

- `measure` and `crash <car> --kmh 56` for numbers. Add `--unbelted`, `--post 0.3` or `--overlap 0.4`.
- In a browser game, start it, drive, hit something, and look at a screenshot.
- Tell the user what is a measurement and what is an estimate. Only `Hatchback` was compared with a road test. The strength of materials comes from handbook values and simple bending, so say "about". Injuries are a game model, not medical or safety advice.
