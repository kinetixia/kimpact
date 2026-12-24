# Changes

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
