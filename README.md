# crashsmith

Cars that drive, crumple and hurt like real ones, and people with weight in their bodies. For browser games, Roblox, and as models for any other engine.

![A red hatchback on a city street](docs/images/street.jpg)

Everything in these pictures is drawn by the code of this plugin. No downloaded models or textures.

## Install

```
/plugin marketplace add kinetixia/crashsmith
/plugin install crashsmith@crashsmith
```

Then ask Claude Code, for example "add a drivable car to my three.js game" or "make people fall realistically when a car hits them". Node 20 or newer is needed.

## Compared with a real car

The hatchback follows a road test of a VW Golf 8 with 150 hp ([Auto Świat](https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1)).

| | crashsmith | real |
| --- | --- | --- |
| 0 to 50 km/h | 3.1 s | 3.2 s |
| 0 to 100 km/h | 8.4 s | 8.4 s |
| 0 to 130 km/h | 13.8 s | 13.2 s |
| Top speed | 223 km/h | 224 km/h |
| Braking from 100 km/h | 34.7 m | 34.7 m |

Grip, engine and drag were tuned to this test. The sedan, the van and the tiny rear-engined car use typical numbers for their class and were not compared with a test.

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

## In a browser game

```
node dist/crashsmith.mjs install src --for web
```

This copies plain JavaScript modules into your game. They work with [Rapier](https://rapier.rs) for the physics and [three.js](https://threejs.org) for the looks, which stay your own packages.

```js
const physics = new Crashsmith(R, world, { on: (name, event) => {} })
const car = physics.addCar(cars.Hatchback, { position: { x: 0, y: 0, z: 0 } })
car.input.throttle = 1
physics.step(1 / 60); world.step()
```

Try the street with four cars and pedestrians: `npm install`, `npm run demo`, then open `demo/index.html`.

## In Roblox

```
node dist/crashsmith.mjs install . --for roblox
```

It joins your Rojo project, or writes `crashsmith.rbxmx` for Insert from File. Give a part the tag `CrashsmithSpawn` and the attribute `Car` with the value `Hatchback`. Players sit down and drive. The server checks what the clients report.

The bending bodywork uses EditableMesh, which needs permission in a published game. Without it the car keeps its physics and shows a simple body.

## In another engine

```
node dist/crashsmith.mjs model Hatchback
node dist/crashsmith.mjs model person
```

You get `.glb` files for Godot, Unity, Unreal or Blender: cars with separate wheels, people with a skeleton. The physics itself exists in JavaScript and Luau only.

## Your own car

Put a data sheet in `.crashsmith/cars.json`. If you know real test results, `fit` tunes the car to them.

| Command | What it does |
| --- | --- |
| `cars` | lists all cars with their numbers |
| `measure <car>` | sprint, top speed, braking, cornering |
| `crash <car> --kmh 56` | a crash and what it does to the driver |
| `fit <car>` | tunes the car to measured numbers |

## Not tested yet

- Real Roblox Studio. The physics ran in the official Luau language with a stand-in for Roblox.
- Frame rate on real graphics cards and phones. The browser version ran in Chromium without one.
- Import of the `.glb` files into Godot, Unity and Unreal.

[Po polsku](docs/START-PL.md) · [Changes](CHANGELOG.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Sources and licences](NOTICE.md) · [MIT](LICENSE)
