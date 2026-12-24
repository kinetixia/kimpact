# crashsmith po polsku

Realistyczna fizyka aut i ludzkiego ciała do gier w przeglądarce i do Roblox, a do innych silników gotowe modele.

1. W Claude Code: `/plugin marketplace add kinetixia/crashsmith`, potem `/plugin install crashsmith@crashsmith`.
2. Napisz, czego chcesz, na przykład „dodaj do mojej gry w three.js auto, którym da się jeździć” albo „niech przechodzień realistycznie upada po potrąceniu”.

## Gra w przeglądarce

`install src --for web` kopiuje moduły do gry. Potrzebują pakietów `@dimforge/rapier3d-compat` i `three`.

Próbna ulica: `npm install`, `npm run demo`, potem otwórz `demo/index.html`.

## Roblox

| Krok | Co zrobić |
| --- | --- |
| 1 | `install . --for roblox`. Bez Rojo powstaje plik `crashsmith.rbxmx` |
| 2 | Bez Rojo: prawy przycisk na ReplicatedStorage, Insert from File, wybierz ten plik |
| 3 | Daj klockowi tag `CrashsmithSpawn` i atrybut `Car` o wartości `Hatchback` |

Wyginana blacha używa EditableMesh. W opublikowanej grze trzeba mieć na to zgodę Roblox. Bez niej auto jeździ tak samo, ale ma prostą karoserię.

## Inne silniki

`model Hatchback` i `model person` zapisują pliki `.glb`. Sama fizyka działa tylko w JavaScript i Luau.

## Co jest zmierzone

Kompakt porównano z testem prawdziwego auta: 8,4 s do 100 km/h i 34,7 m hamowania ze 100 km/h, tak jak w teście. Pozostałe auta mają typowe wartości dla swojej klasy.

Nie sprawdzono jeszcze w prawdziwym Roblox Studio, na telefonach ani w Godot, Unity i Unreal.
