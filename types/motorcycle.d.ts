export class Motorcycle {
    constructor({ x, z, angle }?: {
        x?: number;
        z?: number;
        angle?: number;
    });
    step(dt: any, { steer, brake, throttle }: {
        steer?: number;
        brake?: number;
        throttle?: number;
    }, move: any, grip?: number): void;
    speed: number;
    x: any;
    z: any;
}
