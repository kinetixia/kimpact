// The whole of kimpact in a three.js game with one object. It keeps the time steps, draws everything,
// makes maps solid and shows smoke, sparks and tyre marks.
//   import * as THREE from 'three'
//   import RAPIER from '@dimforge/rapier3d-compat'
//   import { start } from './kimpact/play.js'
//   const play = await start({ THREE, RAPIER, scene, camera })
//   play.map(level)                                     every mesh of a three.js object is solid now
//   const car = play.car('Hatchback', { position: { x: 0, y: 0, z: 0 } })
//   car.input.throttle = 1
//   each frame, before you render: play.update(dt)
import { Kimpact } from './rapier.js'
import { Look, PersonView } from './three.js'
import { OwnCarView, OwnPersonView } from './own.js'
import { Effects } from './effects.js'
import { addCity, addScene } from './map.js'
import { newOccupant } from './occupant.js'
import { cars } from './cars.js'

/**
 * @typedef {{THREE:object,RAPIER:object,scene:object,camera:object,world?:object,on?:(event:string,data:any)=>void,
 * detail?:number,effects?:boolean,headlights?:number,reach?:number}} PlayOptions
 */
/** @param {PlayOptions} options */
export async function start({ THREE, RAPIER, scene, camera, world, on, detail = 0.5, effects = true, headlights = 2, reach = 170 }) {
  await RAPIER.init?.()
  if (!world) { world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = 1 / 60 }
  return new Play({ THREE, RAPIER, scene, camera, world, on, detail, effects, headlights, reach })
}
export class Play {
  /** @param {PlayOptions} options */
  constructor({ THREE, RAPIER, scene, camera, world, on, detail, effects, headlights, reach }) {
    Object.assign(this, { THREE, scene, camera, world, detail, views: new Map(), maps: new Set(), follow: null, night: false })
    this.physics = new Kimpact(RAPIER, world, { on }); this.physics.reach = reach
    this.look = new Look(THREE, { detail }); this.goods = this.look.things(scene, this.physics)
    this.effects = effects ? new Effects(THREE, scene, this.physics, effects === true ? {} : effects) : null
    this.beams = Array.from({ length: headlights }, () => { const l = new THREE.SpotLight('#fff1dc', 0, 55, 0.5, 0.75, 1.5); scene.add(l, l.target); return l })
  }
  /** name: a built-in car or your own data sheet. model: a three.js object of your own, front: where its nose points. */
  /**
   * @param {any} name
   * @param {{model?:object,front?:string,wheels?:any,color?:string,detail?:number,[key:string]:any}} [options]
   */
  car(name, { model, front, wheels, color, detail = this.detail, ...where } = {}) {
    const card = typeof name === 'string' ? cars[name] : name
    if (!card) throw new Error(`There is no car "${name}". Built in: ${Object.keys(cars).join(', ')}`)
    const car = this.physics.addCar(card, where), view = model ? new OwnCarView(this.look, model, car.spec, { front, wheels }) : this.look.car(car.spec, { color, detail })
    return this.#show(car, view)
  }
  /** Without `model` a person of kimpact, dressed by top, bottom, hair, skin, long, build. With it your rigged character. */
  /**
   * @param {{model?:object,animate?:Function,bones?:object,position?:object,angle?:number,height?:number,mass?:number,health?:number,[key:string]:any}} [options]
   */
  person({ model, animate, bones, position, angle, height = 1.76, mass, health, ...looks } = {}) {
    const p = this.physics.addPerson({ position, angle, height, mass, health })
    return this.#show(p, model ? new OwnPersonView(this.THREE, model, { height, animate, bones }) : new PersonView(this.look, { height, detail: this.detail, ...looks }))
  }
  /** Puts a car, a person or a thing somewhere else. For a person y is where the feet stand. */
  place(x, position, angle) { this.physics.place(x, position, angle); if (x.view) x.view.drawn = false; }
  thing(options) { return this.physics.addThing(options) }
  #show(x, view) { this.scene.add(view.group); this.views.set(x, view); x.view = view; return x }
  /** Any three.js object, or a sector of a map. Returns { remove() }. */
  map(object, options) { return this.#keep(addScene(this.physics, object, options)) }
  /** A city from cobblecat's loadCity(). */
  city(city, options) { return this.#keep(addCity(this.physics, city, { look: this.look, scene: this.scene, detail: this.detail, ...options })) }
  #keep(m) { this.maps.add(m); const remove = m.remove; m.remove = () => { this.maps.delete(m); remove() }; return m }

  /** Somebody sits down in a car: the person disappears into it. Returns the car. */
  enter(person, car) {
    if (person.down) return null
    person.seat = car; person.view.group.visible = false; person.walker.setEnabled(false); person.away = true
    car.state.occupants.driver ??= newOccupant({ belted: true, airbag: car.card.airbag !== false, door: -1 }); car.input.handbrake = 0; car.quiet = 0
    this.follow = car; return car
  }
  /** And gets out again on the left. */
  leave(person) {
    const car = person.seat
    if (!car?.spec) return
    const { p, x, v } = this.physics.frame(car), out = car.spec.card.width / 2 + 0.45
    person.seat = null; person.away = false; person.walker.setEnabled(true); person.view.group.visible = true
    person.walker.setTranslation({ x: p.x - x.x * out, y: p.y - car.spec.comHeight + person.height / 2 + 0.05, z: p.z - x.z * out }, true); person.walker.setLinvel(v, true); person.last = person.next = person.shown = null
    if (Math.hypot(v.x, v.z) > 4) this.physics.fall(person, { velocity: v })
    delete car.state.occupants.driver; Object.assign(car.input, { throttle: 0, brake: 0, steer: 0, handbrake: 1 }); this.follow = person
  }
  remove(x) { const v = this.views.get(x); if (v) { this.scene.remove(v.group); this.views.delete(x) } this.physics.remove(x) }

  /** Once per frame, before you render. dt in seconds. */
  update(dt) {
    const { physics, camera } = this, f = this.follow, spot = !f ? camera.position : f.kind === 'car' ? f.body.translation() : f.down ? f.down.parts.LowerTorso.body.translation() : f.kind === 'person' ? f.walker.translation() : f
    physics.focus = { x: spot.x, y: spot.y, z: spot.z }
    if (this.night) for (const c of physics.cars) c.input.lights = !!c.state.occupants.driver
    physics.advance(dt)
    for (const m of this.maps) m.update(camera)
    for (const [x, view] of this.views) {
      if (x.seat) continue
      const at = physics.where(x.down ? x.down.parts.LowerTorso : x).position, far = Math.hypot(at.x - camera.position.x, at.y - camera.position.y, at.z - camera.position.z)
      view.group.visible = far < 320
      if (!view.group.visible || (x.away && view.drawn)) continue
      view.drawn = true
      if (x.kind === 'car') view.update(x); else view.update(x, dt)
      view.from(far)
    }
    this.goods.update(); this.effects?.update(dt, camera); this.#beams()
  }
  // Light on the road only for the cars closest to the camera. The rest just have shining lamps.
  #beams() {
    if (!this.beams.length) return
    const c = this.camera.position, lit = this.physics.cars.filter(q => q.input.lights && !q.away).map(q => ({ q, d: Math.hypot(q.now.p.x - c.x, q.now.p.z - c.z) })).sort((a, b) => a.d - b.d)
    this.beams.forEach((l, i) => {
      const q = lit[i]?.q
      l.intensity = q && lit[i].d < 70 ? 160 : 0
      if (!q) return
      const w = this.physics.where(q), r = w.rotation, z = { x: 2 * (r.x * r.z + r.w * r.y), y: 2 * (r.y * r.z - r.w * r.x), z: 1 - 2 * (r.x * r.x + r.y * r.y) }, n = q.spec.crush.nose
      l.position.set(w.position.x - z.x * n, w.position.y - z.y * n + 0.12, w.position.z - z.z * n); l.target.position.set(l.position.x - z.x * 20, l.position.y - z.y * 20 - 1.6, l.position.z - z.z * 20)
    })
  }
}
