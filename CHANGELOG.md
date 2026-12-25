# Changes

## 0.4.5

- A car that hits a wall at about 100 km/h or more no longer bounces back like a ball. Godot was not affected.

## 0.4.4

- A city map no longer places all its props again in every frame while some of them are far from the player.

## 0.4.3

- Benches, bins and tables of a map settle silently after loading. Before, each of them sent a `knock`.

## 0.4.2

- `place(x, position, angle)` puts a car, a person or a thing somewhere else. `physics.feet(person)` says where somebody stands.

## 0.4.1

- Cars no longer drive up planters and low walls and tip over. The lower edge of the bumper stops them, also in Godot and Unity.
- `physics.on` gives back your own listener, so wrapping it no longer ends in an endless loop.

## 0.4.0

- One object for a three.js game: `start()` in `play.js` keeps the steps, draws, makes maps solid and shows effects.
- `physics.advance(dt)` takes fixed steps and smooths the movement between them. `physics.where(car)` says where to draw.
- Your own models: cars from a `.glb` with turning wheels and dents, rigged characters that walk, fall and get up.
- Maps: `addScene` for any three.js object, `addCity` for cobblecat with lamps that break off, loose bins and benches and parked cars that become real.
- Big worlds: `addGround` and `removeGround` for sectors, `pause` and `resume` for places without ground, `focus` and `reach` for everything far away.
- Smoke, dust, sparks, splinters, steam, spray, fire and tyre marks.
- Traffic costs less than half: 20 moving and 60 parked cars with 60 people went from about 10 to under 5 ms per step on the same machine.
- A car in the distance is drawn with 9 meshes instead of 47. People of the same build share their shape, whatever they wear.
- Blasts break off lamps and signs.

## 0.3.0

- The whole physics in C# for Godot 4 (.NET) and Unity: cars, crashes, people, things, water, wind and blasts, with their looks. `install --for godot` and `--for unity`.
- In Godot also from GDScript, with signals.
- Tests compare C# with JavaScript number by number, and the same scenes in Godot with the browser.

## 0.2.0

- New name: kimpact, formerly crashsmith. The class is now `Kimpact`, the folder `.kimpact/`.
- Physics of things: weight, friction, bounce and strength by material, glass, wood and stone that break into real pieces.
- Water with lift and drag, cars that fill up and sink, people who swim, wind, blasts.
- Things hurt people, and cars plough through them.
- Models of crates, barrels, glass, bricks and all their pieces, sounds of every material.
- Command `things`.
- Roblox is no longer supported. Version 0.1.0 was the last one with it.

## 0.1.0

- Car physics: tyres, suspension, engine, gearbox, ABS and stability control, checked against a road test.
- Bodywork that crumples, wheels and engine that suffer, posts that break off.
- Driver with belt and airbag, injuries, being thrown out of the car.
- People who walk with weight, fall, are hit by cars and get up again.
- Models of four cars and of people, drawn by code, also as `.glb`.
- Kits for browser games (Rapier, three.js) and Roblox, with the same physics in both.
- Commands `cars`, `measure`, `crash`, `fit`, `model`, `install`.
