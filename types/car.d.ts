export function newCar(spec: any): {
    spec: any;
    wheels: {
        mount: {
            x: number;
            y: number;
            z: number;
        };
        front: boolean;
        left: number;
        reach: any;
        speed: number;
        spin: number;
        turn: number;
        angle: number;
        tire: {
            ux: number;
            uy: number;
            slip: number;
            fx: number;
            fy: number;
            peakX: number;
        };
        load: any;
        abs: boolean;
        heat: number;
        flat: boolean;
        bent: number;
        jam: number;
        drive: any;
        grounded: boolean;
        bump: number;
        along: number;
    }[];
    crush: {
        zones: {
            name: any;
            axis: any;
            side: any;
            face: any;
            depth: any;
            base: any;
            rate: any;
            columns: any;
        }[];
        cell: {
            x: number;
            y: number;
            z: number;
        };
        middle: {
            x: number;
            y: number;
            z: number;
        };
        hardest: number;
        worst: number;
    };
    rpm: any;
    gear: number;
    shifting: number;
    since: number;
    wait: number;
    throttle: number;
    boost: number;
    steer: number;
    coolant: number;
    temp: number;
    alive: boolean;
    water: number;
    gravity: {
        x: number;
        y: number;
        z: number;
    };
    accel: {
        x: number;
        y: number;
        z: number;
    };
    travelled: number;
    occupants: {};
    skid: number;
    outside: any;
};
/** Start at `speed` m/s with turning wheels and a fitting gear. */
export function setSpeed(s: any, speed: any): void;
/** Three rays per wheel. cast(origin, vector) returns { t, normal, surface, velocity } or null. */
export function feelGround(s: any, b: any, cast: any, coarse?: boolean): any;
export function torqueAt(curve: any, rpm: any): any;
/**
 * Moves everything on by one frame.
 * input: { throttle, brake, steer, handbrake, gear?, clutch? }, 0..1, steer -1..1 (right is +).
 * Returns the mean { force, torque } in world axes about the centre of mass, without gravity,
 * and `body`, where the car would be if nothing else touched it.
 */
export function stepCar(s: any, start: any, input: any, ground: any, hits: any, time: any): {
    force: {
        x: number;
        y: number;
        z: number;
    };
    torque: {
        x: number;
        y: number;
        z: number;
    };
    body: any;
    flat: boolean;
};
/** What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres. */
export function wear(s: any, dt: any): void;
