// Data sheets as C#, for Godot and Unity. The numbers live in web/cars.js alone.
import { checkCard } from '../web/spec.js'

const TEXT = ['body', 'tyre', 'drive'], FLAGS = ['turbo', 'electric', 'abs', 'tc', 'esc', 'airbag']
const NUMBERS = ['mass', 'wheelbase', 'track', 'length', 'width', 'height', 'kw', 'nm', 'redline', 'final', 'front', 'grip', 'gripSide', 'idle', 'travel', 'tyreStiffness', 'ride', 'barFront', 'barRear', 'lsd', 'split', 'scale', 'shift', 'lock', 'steerRate', 'assist', 'cd', 'liftFront', 'liftRear', 'crushFront', 'crush56', 'comHeight', 'powerAt', 'torqueAt', 'launch', 'reverse', 'efficiency', 'area', 'overhang']
const big = k => k[0].toUpperCase() + k.slice(1)
function card(name, c) {
  const problem = checkCard(c)
  if (problem) throw new Error(`${name}: ${problem}`)
  const list = a => { if (!Array.isArray(a) || !a.every(Number.isFinite)) throw new Error(`${name}: a list holds something that is no number.`); return `new double[] { ${a.join(', ')} }` }
  const set = [`Name = ${JSON.stringify(name)}`]
  for (const k of TEXT) if (c[k] !== undefined) { if (!/^[\w ./]{1,24}$/.test(c[k])) throw new Error(`${name}: ${k} holds characters that do not belong there.`); set.push(`${big(k)} = "${c[k]}"`) }
  for (const k of NUMBERS) if (c[k] !== undefined) { if (!Number.isFinite(c[k])) throw new Error(`${name}: ${k} has to be a number.`); set.push(`${big(k)} = ${c[k]}`) }
  for (const k of FLAGS) if (c[k] !== undefined) set.push(`${big(k)} = ${c[k] === true}`)
  set.push(`Gears = ${list(c.gears)}`)
  if (c.torqueCurve) set.push(`TorqueCurve = new[] { ${c.torqueCurve.map(list).join(', ')} }`)
  return `        public static CarCard ${name} => new CarCard { ${set.join(', ')} };`
}
/** cars: { Name: data sheet }. Names have to be checked before. */
export const carsCs = cars => `// Written by "kimpact install" from the data sheets. Change .kimpact/cars.json and install again.
namespace Kimpact
{
    public static class CarCards
    {
${Object.entries(cars).map(([n, c]) => card(n, c)).join('\n')}
        public static readonly string[] Names = { ${Object.keys(cars).map(n => `"${n}"`).join(', ')} };
        public static CarCard Of(string name)
        {
            switch (name)
            {
${Object.keys(cars).map(n => `                case "${n}": return ${n};`).join('\n')}
                default: return null;
            }
        }
    }
}
`
