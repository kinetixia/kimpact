// Data sheets. Write your own the same way, or let `crashsmith fit` tune one to measured numbers.
// Only `Hatchback` is checked against a road test. The others are typical numbers for their class.
export const Hatchback = {
  // A compact hatchback with 150 hp: a VW Golf 8 1.5 eTSI DSG as measured by Auto Świat,
  // https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1
  name: 'Hatchback', body: 'hatch', mass: 1436, front: 0.6, wheelbase: 2.62, track: 1.53, length: 4.28, width: 1.79, height: 1.46, drive: 'fwd',
  grip: 1.279, gripSide: 0.79, scale: 0.986, tyre: '225/45 R17', kw: 110, nm: 250, turbo: true, idle: 800, powerAt: 5500, redline: 6400,
  gears: [3.5, 2.09, 1.34, 0.93, 0.7178, 0.6, 0.5], final: 4.4, shift: 0.12, cd: 0.244, area: 2.21,
  real: { to50: 3.2, to100: 8.4, to130: 13.2, top: 224, stop100: 34.7 }
}
export const Sedan = {
  name: 'Sedan', body: 'sedan', mass: 1620, front: 0.5, wheelbase: 2.85, track: 1.58, length: 4.71, width: 1.83, height: 1.44, drive: 'rwd', lsd: 0.15,
  grip: 1.24, gripSide: 0.74, tyre: '225/45 R18', kw: 140, nm: 310, turbo: true, idle: 750, powerAt: 5000, redline: 6800,
  gears: [5.25, 3.36, 2.17, 1.72, 1.32, 1, 0.82, 0.64], final: 2.81, shift: 0.12, cd: 0.26, area: 2.22
}
export const Van = {
  name: 'Van', body: 'van', mass: 2350, front: 0.55, wheelbase: 3.4, track: 1.73, length: 5.6, width: 2.02, height: 2.45, comHeight: 0.86, drive: 'fwd',
  grip: 1.08, tyre: '215/75 R16', kw: 103, nm: 340, turbo: true, idle: 800, powerAt: 3600, redline: 4600,
  gears: [3.9, 2.1, 1.3, 0.92, 0.72, 0.6], final: 4.3, shift: 0.35, cd: 0.33, area: 4.2
}
export const Tiny = {
  // A rear-engined city car from the seventies. No electronics, thin tyres.
  name: 'Tiny', body: 'hatch', mass: 675, front: 0.42, wheelbase: 1.84, track: 1.17, length: 3.05, width: 1.38, height: 1.34, comHeight: 0.5, drive: 'rwd',
  grip: 0.92, tyre: '135/80 R12', kw: 17.7, nm: 42, idle: 850, powerAt: 4500, redline: 5400,
  gears: [3.25, 2.07, 1.3, 0.87], final: 4.33, shift: 0.45, cd: 0.42, area: 1.55, abs: false, tc: false, esc: false, airbag: false, crushFront: 0.75
}
export const cars = { Hatchback, Sedan, Van, Tiny }
