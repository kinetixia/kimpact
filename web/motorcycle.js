// Single-track model. The caller supplies the road height and the collision query.
export class Motorcycle {
  constructor({ x = 0, z = 0, angle = 0 } = {}) {
    Object.assign(this, { x, z, angle, speed: 0, lean: 0, spin: 0 })
  }
  step(dt, { steer = 0, brake = 0, throttle = 0 }, move, grip = 0.9) {
    const limit = 9.81 * grip
    const a = throttle * 6 - brake * limit - 0.18 - 0.0019 * this.speed ** 2
    const speed = Math.max(0, this.speed + a * dt)
    const curvature = Math.tan(0.5 * steer) / 1.44
    const yaw = Math.max(-limit / Math.max(1, speed), Math.min(limit / Math.max(1, speed), speed * curvature))
    this.angle -= yaw * dt
    this.lean += (Math.atan((yaw * speed) / 9.81) - this.lean) * (1 - Math.exp(-7 * dt))
    const p = { x: this.x - Math.sin(this.angle) * speed * dt, z: this.z - Math.cos(this.angle) * speed * dt }
    if (move(p) === false) {
      this.speed = 0
      return
    }
    this.spin += (speed * dt) / 0.32
    this.speed = speed
    this.x = p.x
    this.z = p.z
  }
}
