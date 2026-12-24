# kimpact

Physics for a whole game. Cars crumple, people have weight in their bodies, and things break, float and fly by what they are made of.

![A red hatchback on a city street](docs/images/street.jpg)

Everything in these pictures is drawn by the code of this plugin. No downloaded models or textures.

## Install

```
/plugin marketplace add kinetixia/kimpact
/plugin install kimpact@kimpact
```

Then ask Claude Code, for example "add a drivable car to my three.js game", "make the shop windows break" or "let crates float in the river". Node 20 or newer is needed.

## Compared with a real car

The hatchback follows a road test of a VW Golf 8 with 150 hp ([Auto Świat](https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1)).

| | kimpact | real |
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

This copies plain JavaScript modules into your game. They work with [Rapier](https://rapier.rs) for the physics and [three.js](https://threejs.org) for the looks, which stay your own packages.

```js
const physics = new Kimpact(R, world, { on: (name, event) => {} })
const car = physics.addCar(cars.Hatchback, { position: { x: 0, y: 0, z: 0 } })
car.input.throttle = 1
physics.step(1 / 60); world.step()
```

Try the street with four cars, pedestrians and a yard full of things: `npm install`, `npm run demo`, then open `demo/index.html`.

## In another engine

```
node dist/kimpact.mjs model Hatchback
node dist/kimpact.mjs model person
```

You get `.glb` files for Godot, Unity, Unreal or Blender: cars with separate wheels, people with a skeleton. The physics itself runs in JavaScript only for now.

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
- Import of the `.glb` files into Godot, Unity and Unreal.

[Po polsku](docs/START-PL.md) · [Changes](CHANGELOG.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Sources and licences](NOTICE.md) · [MIT](LICENSE)
