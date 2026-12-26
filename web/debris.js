import { depth } from './crush.js'

// Only damaged cars need independent buffers. Keep the intact fleet batched by material.
export function detach(view, crush) {
  const T = view.look.T,
    removed = (view.removed ??= new Set())
  const pieces = []
  for (const [side, name, threshold] of [
    ['left', 'mirror', 0.09],
    ['right', 'mirror', 0.09],
    ['front', 'plate', 0.18],
    ['rear', 'plate', 0.18],
  ]) {
    if (removed.has(side) || depth(crush, side)[1] < threshold) continue
    removed.add(side)
    const group = new T.Group()
    for (const part of view.body) {
      const rest = part.rest,
        source = rest.attributes.position
      const range = rest.userData?.detachable?.find((r) => r.name === name)
      if (!range) continue
      const { mesh } = part
      const index = mesh.geometry.index.array,
        keep = [],
        lost = []
      for (let n = 0; n < index.length; n += 3) {
        const id = index[n]
        const axis = name === 'mirror' ? source.getX(id) : source.getZ(id)
        const match = id >= range.start && id < range.end && axis < 0 === (side === 'left' || side === 'front')
        const dest = match ? lost : keep
        dest.push(id, index[n + 1], index[n + 2])
      }
      if (!lost.length) continue
      if (mesh.geometry === rest) mesh.geometry = rest.clone()
      mesh.geometry.setIndex(keep)
      if (!view.nearby.includes(mesh)) continue
      const positions = []
      for (const i of lost) positions.push(source.getX(i), source.getY(i), source.getZ(i))
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geo.computeVertexNormals()
      group.add(new T.Mesh(geo, mesh.material))
    }
    if (!group.children.length) continue
    const box = new T.Box3().setFromObject(group),
      center = box.getCenter(new T.Vector3())
    for (const child of group.children) child.position.sub(center)
    pieces.push({
      name,
      side,
      group,
      center,
      size: box.getSize(new T.Vector3()).max(new T.Vector3(0.035, 0.035, 0.035)),
    })
  }
  return pieces
}

// Call once per frame for the player's car, including while looking out through the windscreen.
export function fragments(physics, scene, view, car) {
  const active = []
  let last = 0
  return {
    update() {
      const crush = car.state.crush
      if (crush.worst > 0 && last !== physics.time) {
        last = physics.time
        for (const piece of detach(view, crush)) {
          const rotation = car.body.rotation(),
            origin = car.body.translation()
          const position = piece.center.applyQuaternion(rotation).add(origin)
          const thing = physics.addThing({
            position,
            rotation,
            size: piece.size,
            velocity: car.body.linvel(),
            spin: { x: 4, y: 2, z: 5 },
            hidden: true,
            material: 'Metal',
            mass: piece.name === 'mirror' ? 1.1 : 0.25,
            breaks: false,
          })
          active.push({ thing, group: piece.group, until: physics.time + 20 })
          scene.add(piece.group)
        }
      }
      for (let i = active.length - 1; i >= 0; i--) {
        const p = active[i]
        if (physics.time >= p.until) {
          scene.remove(p.group)
          p.group.children.forEach((m) => m.geometry.dispose())
          physics.remove(p.thing)
          active.splice(i, 1)
          continue
        }
        p.group.position.copy(p.thing.body.translation())
        p.group.quaternion.copy(p.thing.body.rotation())
      }
    },
    dispose() {
      for (const p of active) {
        scene.remove(p.group)
        p.group.children.forEach((m) => m.geometry.dispose())
        physics.remove(p.thing)
      }
      active.length = 0
    },
  }
}
