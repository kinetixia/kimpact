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
3. Connect them. In a three.js game one object does it all:

```js
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { start } from './kimpact/play.js'

const play = await start({ THREE, RAPIER, scene, camera, on: (name, e) => {} })   // crash, hurt, topple, ejected, break, knock, blast, gone
play.map(level, { surface: mesh => mesh.name.includes('road') ? 'Asphalt' : 'Concrete' })
const car = play.car('Hatchback', { position: { x: 0, y: 0, z: 0 }, angle: 0, color: '#8e1b1d' })
const me = play.person({ position: { x: 3, y: 0, z: -9 }, top: '#334' })
play.thing({ material: 'Wood', size: 0.6, fill: 0.11, position: { x: 2, y: 0.3, z: -6 } })   // a crate
play.follow = me                       // who the player is, so that far away things rest

car.input.throttle = 1                 // throttle, brake, handbrake 0..1, steer -1..1 (right is positive), lights
me.want = { x: 1.4, y: 0, z: 0 }       // walking speed in m/s
play.enter(me, car); play.leave(me)    // get in and out
// every frame, before renderer.render
play.update(dt)
```

- Metres, kilograms, seconds, y up. A car looks along -z. `position` is the point on the ground under it. If the game uses other units, scale its map, not the physics.
- Move the player with `want`, a car with `input`. Never set the position of a mesh or body by hand each frame. To put a car, a person or a thing elsewhere use `play.place(x, { x, y, z }, angle)`, where y is the ground under it (for a thing its middle).
- Draw or follow with a camera from `play.physics.where(car)`, which is smoothed: `{ position, rotation }`. For a person that is the middle of the body, `play.physics.feet(me)` gives the feet.
- Build the first person of each `build`/`long`/`seed` and the first car of each kind while the game loads. That takes up to a second, every further one about a millisecond.
- `play.night = true` turns on lamps, and two spot lights for the closest cars. `effects: false` leaves out smoke and sparks. `play.effects.light` (0 to 1) darkens smoke at night.
- For good looks the scene needs an environment. Without a map that brings its own: `const sky = play.look.sky(renderer)`, then `scene.background = sky.background`, `scene.environment = sky.texture`.
- `play.remove(x)` for cars, people and things.
- The effects use a `ShaderMaterial`, so they need `WebGLRenderer`. With `WebGPURenderer` pass `effects: false`.

### Models of the game itself

Use them when the game already has cars or characters:

```js
play.car('Sedan', { model: gltf.scene, front: '+z' })                 // where its nose points: '+z', '-z', '+x', '-x'
play.person({ model: SkeletonUtils.clone(gltf.scene), animate: ({ speed, dt }) => {} })
```

- Take the built-in card closest in size and weight, or write one. The model is scaled to its length.
- Wheels are found by names such as wheel, tire, koło, or given with `wheels: ['FL', 'FR', 'RL', 'RR']`. They must be four separate meshes, `car.view.wheelsTurn` says whether that worked. A body with few triangles dents roughly.
- Characters need a humanoid skeleton. An error names the bones that were not found, then pass `bones: { Head: 'name' }`. With `animate` the game plays its own clips and kimpact takes over for falling, lying and getting up. Without it kimpact also walks.
- Look at a screenshot: wheels in the arches, nose in front, feet on the ground.

### Maps, cities, endless worlds

- `play.map(object)` makes every mesh solid and returns `{ remove() }`. Without `surface` the names of meshes and materials are read. Leave out leaves, decals and water with `skip` or `userData.solid = false`. Use simple meshes for collision if the game has them.
- cobblecat: `play.city(await loadCity(...))`. Lamps, signs and bollards break off, bins and benches are loose, parked cars become real when somebody is near. Grip follows `city.weather.wet`.
- With ruckus in the game let it handle the town's cars: `play.city(city, { cars: false })`. Pass `player: me` as its instructions say, and call `play.update(dt)` before `ruckus.update(dt)`. `play.enter` is only for cars made with `play.car`.
- Sectors: `physics.addGround(boxes, { each: 80, done })`, `physics.removeGround(handle)`. Before the ground of an area goes, `physics.pause({ min: { x, z }, max: { x, z } })`, after it is back `resume` with the same object. Beyond `physics.reach` (170 m) from the player everything rests by itself, so load collision a little further than that.

### Without three.js, or by parts

`new Kimpact(RAPIER, world, { on })` from `rapier.js` is the physics alone, `physics.advance(dt)` steps it and the world. Do not call `world.step()` as well. Functions in `physics.before` run ahead of each step, `physics.ears` holds more listeners. `physics.describe(collider, { surface: 'Metal', strength: 60e3, mass: 95 })` makes a post that breaks off. `Look`, `PersonView`, `Effects`, `addScene`, `addCity`, `OwnCarView` can be used one by one.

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
- In a game with `play.js` use `play.thing(...)`, everything else is on `play.physics`.
- The `break` event gives `{ thing, pieces, at, joules }`. Use it for sound (`CarSound.hit`, `.blast`), dust and score.
- `play.js` shows fire, smoke and light of a blast. With `rapier.js` alone they are up to the game, or use `new Effects(THREE, scene, physics)`.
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

## Controller calibration

Use driveInput with normalized inputs and signed speed in m/s. Keep the optional deadzone, curve and response in a host profile shared by equivalent controls. Measure neutral stick noise before setting the deadzone. Test full lock, release, pedal reversal and non-finite samples at 30 and 60 Hz. Keep braking immediate. Avoid stacking multiple filters on the same axis.
