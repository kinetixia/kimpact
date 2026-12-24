---
name: physics
description: "Realistic car physics, crashes, bodywork damage, ragdolls and injuries for browser games, other engines and Roblox, with car and person models. Use for car handling, a drivable car, crash damage, a pedestrian hit, a ragdoll or falls, fizyka auta, jazda samochodem, wypadek, zgniatanie karoserii, ragdoll, obrażenia postaci. Not for maps, UI or general performance work."
---

# Physics of cars and people

Command: `node "${CLAUDE_PLUGIN_ROOT}/dist/crashsmith.mjs"`. Run it in the user's project folder. Do not rewrite the physics by hand. Install it, then connect it to the game.

First find out where the game runs: a browser game (`package.json` with three.js or similar, an HTML page), Roblox (`*.project.json`, `.luau`) or another engine.

## Browser and other JavaScript games

1. `install <source folder> --for web` writes the modules to `crashsmith/`.
2. The game needs its own `@dimforge/rapier3d-compat`, and `three` for the models. Install them if missing.
3. Connect them:

```js
import * as THREE from 'three'
import R from '@dimforge/rapier3d-compat'
import { Crashsmith } from './crashsmith/rapier.js'
import { Look, PersonView } from './crashsmith/three.js'
import { cars } from './crashsmith/index.js'

await R.init()
const world = new R.World({ x: 0, y: -9.81, z: 0 })
world.timestep = 1 / 60
const physics = new Crashsmith(R, world, { on: (name, e) => {} })   // crash, hurt, topple, ejected
physics.describe(groundCollider, { surface: 'Asphalt' })
physics.describe(lampCollider, { surface: 'Metal', strength: 60e3, mass: 95 })   // breaks off

const look = new Look(THREE), car = physics.addCar(cars.Hatchback, { position: { x: 0, y: 0, z: 0 }, angle: 0 })
const view = look.car(car.spec, { color: '#8e1b1d', detail: 0.55 })
scene.add(view.group)
const person = physics.addPerson({ position: { x: 3, y: 0, z: -9 } }), body = new PersonView(look, { height: 1.76, top: '#334' })
scene.add(body.group)

// a fixed step of 1/60 s, as often as needed
car.input.throttle = 1          // throttle, brake, handbrake 0..1, steer -1..1 (right is positive)
person.want = { x: 1.4, y: 0, z: 0 }   // walking speed in m/s
physics.step(1 / 60); world.step()
// every drawn frame
view.update(car.state, car.body.translation(), car.body.rotation(), car.input)
body.update(person, dt)
```

- Metres, kilograms, seconds, y up. A car looks along -z. `position` is the point on the ground under it.
- Call `physics.step` before `world.step`, always with the same fixed step. Never step with the raw frame time.
- Colliders that were not described count as asphalt.
- For good looks use `look.sky(renderer)`: `scene.background = sky.background`, `scene.environment = sky.texture`. Without an environment the paint looks flat.
- `view.from(distance)` and `body.from(distance)` hide details far away. `detail` 0.35 to 0.6 is enough for traffic.
- `sound.js` has `CarSound`: engine and crash sounds made in Web Audio, start it after the first click.
- Another JavaScript physics engine: use `newCar`, `feelGround` and `stepCar` from `index.js`. They need a ray cast and give back forces and the new motion.

## Other engines (Godot, Unity, Unreal, Blender)

`model <car>` and `model person` write `.glb` files with separate wheels and a skeleton of 15 bones. The physics itself runs in JavaScript and Luau only, so say that clearly. Its formulas in `web/*.js` can be ported when the user asks.

## Roblox

1. `install <project folder> --for roblox` adds the folders to a Rojo project. Without Rojo it writes `crashsmith.rbxmx` for Insert from File.
2. A part with the tag `CrashsmithSpawn` and the attribute `Car` = `Hatchback` creates a car there.
3. Characters with the tag `CrashsmithPerson` are treated like players.
4. Settings are in `shared/Config.luau`. `Damage = 0` turns injuries off. The BindableEvents `Hurt` and `Crash` tell the server scripts of the game what happened.
5. Bodywork that bends uses EditableMesh. A published game needs that permission. Without it the car shows `Crashsmith.Bodies.<name>`, a model imported from the `.glb`, or plain parts.

## A new car

Write a data sheet into `.crashsmith/cars.json` under its name, with the fields of a built-in one (`crashsmith/cars.js` after an install). Take mass, wheelbase, tyres, power, torque and gears from a source and tell the user which. If there is a road test, add its numbers under `real` and run `fit <name>`. Check with `measure <name>`, which prints game and real side by side. Do not name a car after a brand and do not add logos.

## Check before you say it works

- `measure` and `crash <car> --kmh 56` for numbers. Add `--unbelted`, `--post 0.3` or `--overlap 0.4`.
- In a browser game, start it, drive, hit something, and look at a screenshot.
- Tell the user what is a measurement and what is an estimate. Only `Hatchback` was compared with a road test. Injuries are a game model, not medical or safety advice.
