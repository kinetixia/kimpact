# kimpact po polsku

Realistyczna fizyka całej gry: auta, ludzie i przedmioty. Działa w grach przeglądarkowych, a do innych silników daje na razie modele.

1. W Claude Code: `/plugin marketplace add kinetixia/kimpact`, potem `/plugin install kimpact@kimpact`.
2. Napisz, czego chcesz, na przykład „dodaj do mojej gry w three.js auto, którym da się jeździć” „niech szyby w sklepie pękają” albo „niech skrzynie pływają w rzece”.

## Gra w przeglądarce

`install src --for web` kopiuje moduły do gry. Potrzebują pakietów `@dimforge/rapier3d-compat` i `three`.

Próbna ulica: `npm install`, `npm run demo`, potem otwórz `demo/index.html`.

## Przedmioty

Podajesz materiał i rozmiar, a waga, tarcie, odbicie i wytrzymałość wychodzą same. Polecenie `things` pokazuje typowe wagi i wysokość, z której rzecz pęka. Działa też woda, wiatr i wybuch podany w kilogramach trotylu.

## Inne silniki

`model Hatchback` i `model person` zapisują pliki `.glb`. Sama fizyka działa na razie tylko w JavaScript.

## Co jest zmierzone

Kompakt porównano z testem prawdziwego auta: 8,4 s do 100 km/h i 34,7 m hamowania ze 100 km/h, tak jak w teście. Pozostałe auta mają typowe wartości dla swojej klasy.

Nie sprawdzono jeszcze na telefonach, na zwykłej karcie graficznej ani w Godot, Unity i Unreal.
