<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="images/banner-still.webp">
  <img src="images/banner.webp" width="100%" alt="Tablica rejestracyjna z napisem kimpact spada na mokrą ulicę, gnie się przy uderzeniu i opiera o barierę, a dookoła lecą odłamki szkła">
</picture>

# kimpact po polsku

Realistyczna fizyka całej gry: auta, ludzie i przedmioty. Działa w grach przeglądarkowych, w Godocie i w Unity.

1. W Claude Code: `/plugin marketplace add kinetixia/kimpact`, potem `/plugin install kimpact@kimpact`.
2. Napisz, czego chcesz, na przykład „dodaj do mojej gry w three.js auto, którym da się jeździć”, „niech szyby w sklepie pękają” albo „niech skrzynie pływają w rzece”.

## Gra w przeglądarce

`install src --for web` kopiuje moduły do gry. Potrzebują pakietów `@dimforge/rapier3d-compat` i `three`. Całość podłącza się jednym obiektem z `kimpact/play.js`:

- `play.map(obiekt)` robi z dowolnej sceny three.js twardą mapę, `play.city(city)` robi to z mapą z cobblecat. Latarnie da się ściąć, a zaparkowane auto staje się prawdziwe, gdy podejdziesz.
- `play.car(...)` i `play.person(...)` przyjmują też Twoje własne modele z plików `.glb`. Auto się gnie, a postać z kośćmi chodzi, przewraca się i wstaje.
- `play.update(dt)` co klatkę. Dym, iskry, odłamki, ogień i ślady opon pojawiają się same.

## Przedmioty

Podajesz materiał i rozmiar, a waga, tarcie, odbicie i wytrzymałość wychodzą same. Polecenie `things` pokazuje typowe wagi i wysokość, z której rzecz pęka. Działa też woda, wiatr i wybuch podany w kilogramach trotylu.

## Godot i Unity

`install folder-gry --for godot` albo `--for unity` kopiuje całą fizykę jako C#. W scenie wystarczy jeden `KimpactWorld`. `model Hatchback` i `model person` zapisują modele `.glb`.

- Godot 4 w wersji .NET: sprawdzone w 4.6, wyniki takie jak w przeglądarce. Można też sterować z GDScript.
- Unity: kod kompiluje się z Unity 2021.3, ale nie był jeszcze uruchomiony w edytorze. Modele wczytuje pakiet glTFast.
- Unreal dostaje na razie same modele.

## Co jest zmierzone

Kompakt porównano z testem prawdziwego auta: 8,4 s do 100 km/h i 34,7 m hamowania ze 100 km/h, tak jak w teście. Pozostałe auta mają typowe wartości dla swojej klasy.

Nie sprawdzono jeszcze na telefonach, na zwykłej karcie graficznej ani w edytorze Unity.
