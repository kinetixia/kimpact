<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/banner-still.webp">
  <img src="docs/images/banner.webp" width="100%" alt="A number plate that says kimpact drops onto a wet street, crumples as it hits the ground and comes to rest against a barrier, while broken glass flies around it">
</picture>

<h1 align="center">Physics for a whole game</h1>

Cars crumple, people have weight in their bodies, and things break, float and fly by what they are made of.

![A red hatchback on a city street](docs/images/street.jpg)

Everything in these pictures is drawn by the code of this plugin. No downloaded models or textures.

<p align="center">
  <a href="#install"><strong>Install</strong></a> &nbsp;&nbsp;
  <a href="#new">New</a> &nbsp;&nbsp;
  <a href="#compared-with-a-real-car">Against a real car</a> &nbsp;&nbsp;
  <a href="#in-a-browser-game">In your game</a> &nbsp;&nbsp;
  <a href="#not-tested-yet">Not tested yet</a> &nbsp;&nbsp;
  <a href="docs/START-PL.md" lang="pl">Po&nbsp;polsku</a>
</p>

## Install

```
/plugin marketplace add kinetixia/kimpact
/plugin install kimpact@kimpact
```

Then ask Claude Code, for example "add a drivable car to my three.js game", "make the shop windows break" or "let crates float in the river". Node 20 or newer is needed.

## New

| What | In short |
| --- | --- |
| Motorcycles | Two wheels that lean and balance |
| Parts that come off | Mirrors and number plates break off in a crash |
| Calmer steering | Touch and gamepad steering with a dead zone and a curve you choose |
| Big maps | Less work each frame, and no more spiral of catch-up after a stall |

## Compared with a real car

The hatchback follows a road test of a VW Golf 8 with 150 hp.

| | kimpact | real |
| --- | --- | --- |
| 0 to 50 km/h | 3.1 s | 3.2 s |
| 0 to 100 km/h | 8.4 s | 8.4 s |
| 0 to 130 km/h | 13.8 s | 13.2 s |
| Top speed | 223 km/h | 224 km/h |
| Braking from 100 km/h | 34.7 m | 34.7 m |

Grip, engine and drag were tuned to this test. The sedan, the van and the tiny rear-engined car use typical numbers for their class and were not compared with a test.

[The road test in Auto Świat](https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1)

## What a crash does

![The same hatchback after hitting a wall at 55 km/h](docs/images/crash.jpg)

The bodywork is split into zones that give way with a certain force. The crash therefore depends on speed, weight and where the car is hit. The metal, the wheels and the engine suffer from the same dent.

| Hatchback into a wall | With belt | Without belt |
| --- | --- | --- |
| 48 km/h | damage 20 of 100 | 45 |
| 56 km/h | 23 | 45 |
| 70 km/h | 23 | 100 |

The driver has a belt, an airbag and a head that can hit the steering wheel. Injuries follow published crash-test measures such as HIC. They are a model for games, not safety advice.

## People

![A pedestrian on the bonnet](docs/images/person.jpg)

- Body parts have the share of weight they have in a real body, and joints stop where real ones do.
- People need a moment to start and to stop walking, and planted feet do not slide.
- A pedestrian is thrown further by a faster car. After a light hit they get up, sometimes with a limp.
- Falls from a height count too.

## Things

![A car in a stack of crates](docs/images/crates.jpg)

Say what a thing is made of and how big it is. Weight, friction, bounce and strength follow.

| Thing | Weight | Breaks when it falls on concrete from |
| --- | --- | --- |
| Pane of glass, 1 m² | 10 kg | about 0.3 m |
| Bottle | 0.9 kg | 0.6 m |
| Brick | 3.7 kg | 1.4 m |
| Wooden crate, 60 cm | 14 kg | 2.5 m |

Glass cracks from the point of the hit, wood splits along the grain, crates come apart into boards. A thrown brick goes on through the window. The numbers come from handbook values for each material and simple bending, so read them as "about".

![A car, a crate and barrels in the water](docs/images/dock.jpg)

- Things float as deep as their density says. A car floats for about a minute, fills up and sinks.
- Wind carries off a cardboard box and leaves a brick.
- A blast is given in kilograms of TNT. It gets weaker with distance, and walls protect.

## In a browser game

```
node dist/kimpact.mjs install src --for web
```

This copies plain JavaScript modules into your game. They work with Rapier for the physics and three.js for the looks, which stay your own packages. No build step is needed.

```js
import { start } from './kimpact/play.js'

const play = await start({ THREE, RAPIER, scene, camera })
play.map(level)
const car = play.car('Hatchback', { position: { x: 0, y: 0, z: 0 } })
car.input.throttle = 1

play.update(dt)   // every frame
```

- `play.map` makes any three.js object solid. A big map can come and go in sectors, and whatever has no ground yet waits.
- **Your own models work too.** A car from a `.glb` gets the handling and the dents, a rigged character walks, falls and gets up. Bones named as in Mixamo, Blender, VRM or Unreal are found by themselves.
- Smoke, sparks, splinters, spray, fire and tyre marks follow from the physics.
- Movement is even on a 60 Hz and on a 144 Hz screen.

20 moving and 60 parked cars, 60 people and 100 things take 3 to 5 ms per step on one core of a cloud server. It was not measured on phones.

### With a city and its people

A street from cobblecat becomes solid with `play.city(city)`. Lamps and signs break off, bins and benches fall over, and a parked car becomes a real one when you come close. getaway adds the police, the shops and everybody else.

[cobblecat](https://github.com/kinetixia/cobblecat) · [getaway](https://github.com/kinetixia/getaway)

[Rapier](https://rapier.rs) · [three.js](https://threejs.org)

## In Godot and Unity

![A crashed car, a crate flying apart and a person on the ground, in Godot](docs/images/godot.jpg)

*Godot 4.6. The car, the crate and the person come from the same code as in the browser.*

```
node dist/kimpact.mjs install path/to/project --for godot
node dist/kimpact.mjs install path/to/project --for unity
node dist/kimpact.mjs model Hatchback
```

The first two copy the whole physics as C#, the last one writes the model of a car as `.glb`. Put one `KimpactWorld` into the scene:

```csharp
var car = kimpact.AddCar(CarCards.Hatchback, Vector3.Zero, 0, carModel);
car.Input.Throttle = 1;
kimpact.AddThing(Shape.Box, new Vector3(1, 1, 0.004f), "Glass", windowPlace, isFixed: true);
kimpact.Blast(place, 2);
```

- **Godot 4, .NET edition.** Tested in 4.6 with Jolt and with the older Godot physics. From GDScript use `SpawnCar`, `DriveCar`, `SpawnThing` and the signals.
- **Unity.** The code compiles against Unity 2021.3. It has not been run in Unity yet. Import the models with glTFast.
- **Unreal and others.** Models only, no physics.

| The same scene | Browser | Godot |
| --- | --- | --- |
| Hatchback, 0 to 100 km/h | 8.4 s | 8.4 s |
| Hatchback, braking from 100 km/h | 34.7 m | 34.8 m |
| Wall at 56 km/h, mean crush of the front | 0.59 m | 0.57 m |
| Head-on with the sedan, 50 km/h each | 0.71 m | 0.68 m |
| Pedestrian hit at 40 km/h, thrown | 13.8 m | 14.0 m |

## Your own car

Put a data sheet in `.kimpact/cars.json`. If you know real test results, `fit` tunes the car to them.

| Command | What it does |
| --- | --- |
| `cars` | lists all cars with their numbers |
| `measure <car>` | sprint, top speed, braking, cornering |
| `crash <car> --kmh 56` | a crash and what it does to the driver |
| `things` | what common things weigh and when they break |
| `fit <car>` | tunes the car to measured numbers |

## Not tested yet

- Frame rate on real graphics cards and phones. The browser version ran in Chromium without one.
- Anything inside the Unity editor, and the `.glb` files in Unity and Unreal.
- Exported Godot games. The tests run the project itself.

[Po polsku](docs/START-PL.md) · [Changes](CHANGELOG.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Sources and licences](NOTICE.md) · [MIT](LICENSE)

## More from Kinetixia

| Project | What it does |
| --- | --- |
| [cobblecat](https://github.com/kinetixia/cobblecat) | Real streets for your game |
| [fpsfit](https://github.com/kinetixia/fpsfit) | Makes games run faster |
| [getaway](https://github.com/kinetixia/getaway) | Robberies, police and traffic |
| [npcbit](https://github.com/kinetixia/npcbit) | Residents who talk and remember |
| [bugrook](https://github.com/kinetixia/bugrook) | Finds bugs and security holes |
| [playermind](https://github.com/kinetixia/playermind) | Where Roblox players get stuck |
| [looplynx](https://github.com/kinetixia/looplynx) | Why a Roblox game stutters |
| [backtrack](https://github.com/kinetixia/backtrack) | Undoes one thing Claude did |
| [stunttux](https://github.com/kinetixia/stunttux) | Tries Linux changes on a copy first |
| [tungral](https://github.com/kinetixia/tungral) | Hardening for Debian |

<details>
<summary><strong>Technical notes</strong></summary>

### Local checks

With Node.js 24, run `npm ci`, then `npm run lint`, `npm run types` and `npm test`. Run `npm run format` to apply Prettier to source and test files. The checks workflow is manual only.

The declarations in `types/` mirror `web/`. Copy the matching declaration files alongside the JavaScript modules in a TypeScript game. Run `npm run types` after changing the web API.

### City example

Run `node bench/city.mjs` to time a fixed simulation with 20 cars and 20,000 ground boxes. The local development dependency is pinned to Rapier 0.20.0. Applications supplying their own Rapier still control their own version.

Motorcycle in web/motorcycle.js is a single-track controller with limited lateral acceleration. Supply the movement and collision callback. The fragments helper in web/debris.js uses the generated car model to detach mirrors and plates from the affected car, spawns physical pieces and retires them after 20 seconds. Call update each frame and dispose on shutdown. The intact fleet keeps shared geometry.

### Mobile input and bounded catch-up

Import `driveInput` and `Kimpact` from `web/rapier.js`. Call `driveInput(car.input, gas, turn, hand, speed, dt)` once per simulation update with signed pedal and steering values from −1 to 1, a handbrake flag, speed in m/s and seconds. Steering eases near center, turns more slowly at speed and returns faster. Releasing the throttle and applying the brake take effect immediately.

Pass `{frame}` as the third Kimpact argument to share a bugrook FramePacer. At a 30 Hz target with 60 Hz simulation, `advance(dt)` allows three steps per draw, or two under sustained overload. Excess whole steps count towards `droppedTime`. The simulation can slow down during stalls without increasing the integration step. Read `substeps` for the latest count.

For games that already animate rider lean and use a narrow paired-wheel collision proxy, a vehicle card with `bike: true` accepts a combined rider and vehicle mass of 120–500 kg and a 0.1–0.6 m proxy track. It uses lighter hubs and stabilised roll inertia. This proxy is separate from the dedicated Motorcycle model.

### Two-wheel controls

The web entry exports `balanceBike`, `bikeEngines` and `driveFallback`. Keep the rider and vehicle in world coordinates during dismounts. Run fallback motion only while the physics owner is unavailable, never alongside a live rigid body.

The optional final parameter of `driveInput(input, gas, turn, hand, speed, dt, options)` calibrates a particular controller. Use `deadzone` from 0 to 0.9 to suppress neutral drift, `curve` from 0 (linear) to 1 (quadratic) for fine adjustments and `response` from 0.25 to 4 for steering speed. Full travel remains available. Defaults of 0, 0.38 and 1 retain the original response.

</details>
