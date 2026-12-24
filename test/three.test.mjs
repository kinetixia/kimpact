import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { start } from '../web/play.js'
import { findBones } from '../web/own.js'
await R.init()
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected ${want} ± ${by}`)
const game = async (o = {}) => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), heard = [], play = await start({ THREE: T, RAPIER: R, scene, camera, on: (name, e) => heard.push({ name, ...e }), ...o })
  const road = new T.Mesh(new T.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new T.MeshBasicMaterial()); road.name = 'Road'
  return { play, scene, camera, heard, road, go(s, fps = 60) { for (let i = 0; i < s * fps; i++) play.update(1 / fps) } }
}
const box = (name, w, h, d, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial()); m.name = name; m.position.set(x, y, z); return m }

test('movement is even on every screen', async () => {
  const at = async fps => {
    const { play, road, go } = await game(), way = []
    play.map(road); const car = play.car('Hatchback', { speed: 20 }); play.follow = car; car.input.throttle = 0.3
    for (let i = 0; i < fps; i++) { play.update(1 / fps); way.push(car.view.group.position.z) }
    const steps = way.slice(10).map((z, i, l) => (i ? l[i - 1] - z : null)).filter(Boolean)
    return { end: way.at(-1), wobble: Math.max(...steps) / Math.min(...steps) }
  }
  const slow = await at(60), fast = await at(144)
  near(fast.end, slow.end, 0.4, 'way after a second'); assert.ok(fast.wobble < 1.12, `uneven steps: ${fast.wobble}`)
})
test('a scene becomes solid and can go again', async () => {
  const { play, road, go } = await game(), grass = box('Trawa', 20, 1, 20, 60, 1, 0), level = new T.Group(); level.add(road, grass)
  const map = play.map(level), names = map.colliders.map(c => play.physics.info.get(c.handle).name), car = play.car('Tiny', { position: { x: 60, y: 1.55, z: 0 } })
  assert.deepEqual(names, ['Asphalt', 'Grass']); go(1); near(car.body.translation().y - car.spec.comHeight, 1.5, 0.03, 'wheels on the box')
  const before = play.world.colliders.len(); map.remove(); assert.equal(play.world.colliders.len(), before - 2)
})
test('sectors: whatever has no ground waits for it', async () => {
  const { play, go } = await game(), { physics } = play, boxes = Array.from({ length: 100 }, (_, i) => ({ surface: 'asphalt', tag: 'road', box: [10, 1, 10], position: [(i % 10) * 10 - 45, -0.5, Math.floor(i / 10) * 10 - 45], rotation: [0, 0, 0, 1] }))
  let told = 0
  const hole = { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } }
  physics.pause(hole)
  const car = play.car('Sedan', { speed: 10 }), crate = play.thing({ size: 0.5, hidden: true, position: { x: 5, y: 0.25, z: 0 } })
  play.follow = { x: 0, y: 0, z: 0 }; physics.pause(hole); go(1)
  near(car.body.translation().y, car.spec.comHeight, 0.01, 'the car waits'); near(crate.body.translation().y, 0.25, 0.01, 'the crate waits')
  const g = physics.addGround(boxes, { each: 30, done: () => told++ }); assert.equal(g.ready, false); go(0.1); assert.ok(g.ready); assert.equal(told, 1)
  physics.resume(hole); go(0.5)
  near(car.body.translation().z, -5, 1.2, 'and drives on'); assert.ok(car.body.translation().y > 0.3)
  physics.removeGround(g); assert.equal(g.colliders.length, 0)
})
test('a city: lamps break off, bins fly, parked cars become real', async () => {
  const { play, heard, go } = await game(), prop = (kind, x, z, b, model) => { const object = new T.Object3D(); object.position.set(x, 0, z); return { object, kind, box: b, boxCenter: [0, b[1] / 2, 0], surface: 'Metal', model } }
  const city = { weather: { wet: 1 }, solids: [{ tag: 'road', surface: 'asphalt', box: [200, 1, 200], position: [0, -0.5, 0] }], props: [prop('sign', 0, -14, [0.1, 2.7, 0.1]), prop('bin', 0.3, -19, [0.45, 0.95, 0.45]), prop('tree', 40, 0, [0.4, 2.8, 0.4]), prop('car', 3.4, -20, [4.3, 1.45, 1.8], 'car1')], sync() {} }
  const map = play.city(city), car = play.car('Hatchback', { speed: 14 }); play.follow = car; go(2)
  assert.ok(heard.some(e => e.name === 'topple')); assert.ok(city.props[0].object.position.length() > 14.5 || Math.abs(city.props[0].object.quaternion.w) < 0.98, 'the sign moved on the map too')
  assert.ok(city.props[1].object.position.z < -20, 'the bin was pushed'); assert.equal(city.props[2].object.position.x, 40)
  assert.equal(map.cars.size, 1); assert.ok(city.props[3].object.scale.x < 0.01); assert.ok(play.physics.water > 0)
  map.remove(); assert.equal(map.cars.size, 0); assert.equal(play.physics.cars.length, 1)
})
test('an own car model turns its wheels and dents', async () => {
  const { play, road, go } = await game(), g = new T.Group(), shell = new T.Mesh(new T.BoxGeometry(180, 110, 420, 8, 6, 24), new T.MeshStandardMaterial()); shell.position.y = 85; shell.name = 'Body'; g.add(shell)
  for (const x of [-80, 80]) for (const z of [-130, 130]) { const w = new T.Mesh(new T.CylinderGeometry(32, 32, 20, 16).rotateZ(Math.PI / 2), new T.MeshStandardMaterial()); w.name = `Wheel_${x > 0 ? 'L' : 'R'}_${z}`; w.position.set(x, 32, z); g.add(w) }
  road.add(box('Wall', 10, 3, 1, 0, 1.5, -14)); play.map(road)
  const car = play.car('Hatchback', { model: g, speed: 15 }), v = car.view, size = new T.Box3().setFromObject(v.group).getSize(new T.Vector3())
  assert.ok(v.wheelsTurn); near(size.z, car.spec.card.length, 0.01, 'length in metres')
  play.follow = car; go(0.5); play.scene.updateMatrixWorld(true); const low = new T.Box3().setFromObject(v.wheels[0].turn, true); near(low.min.y, 0, 0.04, 'tyre on the road'); assert.ok(v.wheels[0].roll.rotation.x !== 0)
  go(1.5); assert.ok(car.state.crush.worst > 0.2); assert.notEqual(v.body[0].mesh.geometry, v.body[0].rest)
  const nose = new T.Box3().setFromBufferAttribute(v.body[0].mesh.geometry.attributes.position).min.z, was = new T.Box3().setFromBufferAttribute(v.body[0].rest.attributes.position).min.z
  assert.ok(nose > was + 0.15, `the nose gave way: ${nose - was}`)
})
test('an own character in a T-pose lowers its arms, walks, falls and gets up', async () => {
  const { play, road, go } = await game(), B = {}, rig = new T.Group()
  const bone = (n, up, x, y, turn = [0, 0, 0]) => { const b = new T.Bone(), w = new T.Matrix4().compose(new T.Vector3(x, y, 0), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(1, 1, 1)); b.name = 'mixamorig:' + n; b.userData.w = w; (up ? B[up] : rig).add(b); (up ? B[up].userData.w.clone().invert().multiply(w) : w).decompose(b.position, b.quaternion, b.scale); B[n] = b }
  bone('Hips', null, 0, 1); bone('Spine', 'Hips', 0, 1.1); bone('Spine2', 'Spine', 0, 1.35); bone('Head', 'Spine2', 0, 1.6)
  for (const [s, k] of [['Left', 1], ['Right', -1]]) { const r = [0, 0, (-k * Math.PI) / 2]; bone(s + 'Arm', 'Spine2', k * 0.18, 1.45, r); bone(s + 'ForeArm', s + 'Arm', k * 0.46, 1.45, r); bone(s + 'Hand', s + 'ForeArm', k * 0.72, 1.45, r); bone(s + 'UpLeg', 'Hips', k * 0.1, 0.95, [Math.PI, 0, 0]); bone(s + 'Leg', s + 'UpLeg', k * 0.1, 0.52, [Math.PI, 0, 0]); bone(s + 'Foot', s + 'Leg', k * 0.1, 0.09) }
  const g = new T.BoxGeometry(0.4, 1.76, 0.2).translate(0, 0.88, 0), n = g.attributes.position.count
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Array(n * 4).fill(0), 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4))
  const skin = new T.SkinnedMesh(g, new T.MeshStandardMaterial()); rig.add(skin); rig.updateMatrixWorld(true); skin.bind(new T.Skeleton(Object.values(B)))
  assert.equal(findBones(rig).LeftUpperArm, B.LeftArm)
  play.map(road); const p = play.person({ model: rig }), at = b => B[b].getWorldPosition(new T.Vector3()); play.follow = p
  p.want = { x: 0, y: 0, z: -1.4 }; go(1.5); rig.updateWorldMatrix(true, true)
  assert.ok(at('LeftHand').y < at('LeftForeArm').y && at('LeftForeArm').y < at('LeftArm').y, 'arms hang down'); assert.ok(at('LeftArm').x < at('RightArm').x, 'left is left when walking along -z'); near(Math.min(at('LeftFoot').y, at('RightFoot').y), 0.1, 0.05, 'a foot on the ground')
  p.want = { x: 0, y: 0, z: 0 }; play.physics.fall(p, { velocity: { x: 0, y: 0, z: -3 }, stunned: 0.5 }); go(1); rig.updateWorldMatrix(true, true); assert.ok(at('Head').y < 0.7, `lies: ${at('Head').y}`)
  go(7); rig.updateWorldMatrix(true, true); assert.ok(!p.down); near(at('Head').y, 1.6, 0.1, 'stands again')
})
test('in and out of a car', async () => {
  const { play, road, go } = await game(); play.map(road)
  const me = play.person({ position: { x: -3, y: 0, z: 0 }, detail: 0.3 }), car = play.car('Tiny', { driver: false }); go(0.2)
  play.enter(me, car); car.input.throttle = 1; go(2); assert.ok(car.body.translation().z < -1.5, `drove: ${car.body.translation().z}`); assert.equal(me.view.group.visible, false)
  car.input.throttle = 0; car.input.brake = 1; go(3); play.leave(me); go(0.5)
  assert.ok(!me.down, 'on their feet'); assert.ok(me.view.group.visible); near(me.walker.translation().z, car.body.translation().z, 0.6, 'next to the car')
})
test('a city that was just loaded settles without knocks', async () => {
  const { play, heard, go } = await game(), bin = (x, y) => { const object = new T.Object3D(); object.position.set(x, y, -12); return { object, kind: 'bin', box: [0.45, 0.95, 0.45], boxCenter: [0, 0.475, 0], surface: 'Metal' } }
  const city = { solids: [{ tag: 'road', surface: 'asphalt', box: [200, 1, 200], position: [0, -0.5, 0] }], props: [bin(0, 0.15), bin(0.3, 0), bin(3, 0.2)], sync() {} }
  play.city(city); go(4); assert.equal(heard.filter(e => e.name === 'knock').length, 0)
  const car = play.car('Hatchback', { speed: 12 }); play.follow = car; go(2); assert.ok(heard.some(e => e.name === 'knock'), 'a car that hits them is heard')
})
test('a city costs nothing while nobody touches it, also far away', async () => {
  const { play, go } = await game(), bin = z => { const object = new T.Object3D(); object.position.set(0, 0, z); return { object, kind: 'bin', box: [0.45, 0.95, 0.45], boxCenter: [0, 0.475, 0], surface: 'Metal' } }
  let calls = 0
  const city = { solids: [{ tag: 'road', surface: 'asphalt', box: [900, 1, 900], position: [0, -0.5, 0] }], props: [0, 0.3, 300, 300.3, 310, 310.3].map(bin), sync() { calls++ } }
  play.follow = { x: 0, y: 0, z: 0 }; play.city(city); go(4); calls = 0; go(2); assert.equal(calls, 0)
  play.follow = { x: 0, y: 0, z: 300 }; go(4); calls = 0; go(1); assert.equal(calls, 0, 'after the player went there')
})
test('put somewhere else: feet on the ground, at rest, standing', async () => {
  const { play, road, go } = await game(); play.map(road)
  const me = play.person({ detail: 0.3 }), car = play.car('Tiny', { position: { x: -9, y: 0, z: 0 }, speed: 10 }); play.follow = me; go(0.5)
  play.physics.fall(me, { velocity: { x: 0, y: 0, z: -4 } }); go(0.4); assert.ok(me.down)
  play.place(me, { x: 20, y: 0, z: 5 }, 1); play.place(car, { x: 30, y: 0, z: 0 }, Math.PI); go(0.5)
  const f = play.physics.feet(me), c = play.physics.where(car).position
  assert.ok(!me.down); near(f.x, 20, 0.05, 'x'); near(f.y, 0, 0.05, 'feet'); near(f.z, 5, 0.05, 'z'); near(me.angle, 1, 0.01, 'angle')
  near(c.x, 30, 0.05, 'car x'); near(c.z, 0, 0.05, 'car stands'); near(c.y, car.spec.comHeight, 0.02, 'car height')
})
