/** Rate-independent touch steering. Pass the car's input, signed pedals, m/s and seconds.
 * Braking stays immediate. Leave tire and traction limits to the car model. */
export function driveInput(input: any, gas: any, turn: any, hand: any, speed: any, dt: any, { deadzone, curve, response }?: {
    deadzone?: number;
    curve?: number;
    response?: number;
}): any;
export function heading(a: any): {
    x: number;
    y: number;
    z: number;
    w: number;
};
export class Kimpact {
    /**
     * @param {object} R
     * @param {object} world
     * @param {{on?:(event:string,data:any)=>void,water?:number,frame?:{target?:number,level:number}}} [options]
     * R: the Rapier module. world: a Rapier world with gravity (0, -9.81, 0).
     * on(event, data) hears 'crash', 'hurt', 'topple', 'ejected', 'break', 'knock', 'blast' and 'gone'.
     */
    constructor(R: object, world: object, { on, water, frame }?: {
        on?: (event: string, data: any) => void;
        water?: number;
        frame?: {
            target?: number;
            level: number;
        };
    });
    /** Your own listener. `ears` holds more of them, for effects, the map or another module. */
    set on(f: any);
    get on(): any;
    cars: any[];
    people: any[];
    info: Map<any, any>;
    owner: Map<any, any>;
    known: number;
    time: number;
    things: Things;
    mine: any;
    tell: (name: any, e: any) => void;
    /**
     * Call once per drawn frame instead of step() and world.step(). It takes fixed steps, as many as the
     * time needs, and smooths what is drawn in between, so a car moves evenly on every screen.
     * Functions in `before` run ahead of each step and get its length.
     */
    advance(dt: any): void;
    substeps: number;
    rest: any;
    /** Where to draw a car, a thing or a standing person now: { position, rotation }. */
    where(x: any): any;
    ranged: boolean;
    /** Part of the map has no ground yet, or no longer: whatever is in this box { min: { x, z }, max: { x, z } } waits. */
    pause(box: any): void;
    resume(box: any): void;
    /**
     * Solid ground and walls from a list of boxes { surface, tag, box: [w, h, d], position, rotation }, as cobblecat
     * writes them. each: how many per step, so that a new sector of the map does not cost a frame.
     */
    /**
     * @param {any} solids
     * @param {{each?:number,done?:(ground:any)=>void}} [options]
     */
    addGround(solids: any, { each, done }?: {
        each?: number;
        done?: (ground: any) => void;
    }): {
        colliders: any[];
        left: any[];
        each: number;
        done: (ground: any) => void;
        ready: boolean;
    };
    removeGround(g: any): void;
    queue: any;
    /** Takes a collider of the map away. */
    forget(c: any): void;
    /**
     * Describe a collider of the map. surface: a material name such as 'Asphalt'. strength: newtons
     * until a post gives way, then it becomes a loose body with `mass` kilograms.
     */
    describe(collider: any, info?: {}): any;
    /**
     * A loose or fixed thing: addThing({ shape: 'box', size: { x, y, z }, material: 'Wood', position, rotation,
     * fixed, fill, velocity, color }). shape: box, ball or cylinder (standing). fill: how much of it is solid,
     * 0.12 for a crate. Weight, friction, bounce and breaking follow from the material.
     */
    addThing(options: any): {
        kind: string;
        body: any;
        collider: any;
        shape: any;
        size: {
            x: number;
            y: number;
            z: number;
        };
        material: any;
        matter: {
            density: any;
            friction: any;
            bounce: any;
            stiff: any;
            bend: number;
            crush: number;
            style: any;
        };
        fill: any;
        mass: number;
        volume: any;
        fixed: any;
        piece: any;
        size0: any;
        color: string | number;
        hidden: any;
        strong: number;
        was: any;
        wet: number;
        born: any;
    };
    /** Water in a box: { min, max } in metres, max.y is the surface. flow: its speed, density: 1025 for the sea. */
    addWater(area: any): any;
    /** An explosion of kg kilograms of TNT. */
    blast(at: any, kg?: number): void;
    set wind(v: any);
    get wind(): any;
    /** Is there nothing solid between two points? */
    sees(from: any, to: any, own: any): boolean;
    /** Hurts a person. harm: as blow(), struck() or landing() return it. */
    injure(p: any, harm: any, by?: {}): void;
    addCar(card: any, { position, angle, speed, driver, belted }?: {
        position?: {
            x: number;
            y: number;
            z: number;
        };
        angle?: number;
        speed?: number;
        driver?: boolean;
        belted?: boolean;
    }): {
        kind: string;
        card: any;
        spec: {
            name: string;
            card: import("./spec.js").CarCard;
            mass: number;
            wheelbase: number;
            comHeight: any;
            inertia: {
                x: number;
                y: number;
                z: number;
            };
            size: {
                x: number;
                y: number;
                z: number;
            };
            axles: {
                front: {
                    track: number;
                    z: number;
                    mount: number;
                    rest: number;
                    free: number;
                    longest: any;
                    shortest: number;
                    spring: number;
                    bump: number;
                    rebound: number;
                    bar: number;
                    load: number;
                    camber: number;
                    link: number;
                    brake: number;
                };
                rear: {
                    track: number;
                    z: number;
                    mount: number;
                    rest: number;
                    free: number;
                    longest: any;
                    shortest: number;
                    spring: number;
                    bump: number;
                    rebound: number;
                    bar: number;
                    load: number;
                    camber: number;
                    link: number;
                    brake: number;
                };
            };
            tire: {
                radius: number;
                width: number;
                grip: any;
                slipX: number;
                slipY: number;
                sense: number;
                side: any;
                load: number;
                stiffness: any;
                pressure: number;
                mass: number;
                inertia: number;
            };
            engine: {
                torque: any;
                peak: number;
                idle: number;
                redline: number;
                launch: any;
                inertia: number;
                drag: number[];
                lag: number;
                scale: any;
            };
            gears: {
                ratios: number[];
                final: number;
                reverse: any;
                shift: any;
                efficiency: any;
            };
            locks: any[][];
            driven: number[];
            brakes: {
                hand: number;
            };
            steer: {
                lock: number;
                rate: number;
                assist: any;
                ackermann: number;
                calm: number;
            };
            aero: {
                drag: number;
                front: any;
                rear: any;
            };
            aids: {
                abs: boolean;
                tc: boolean;
                esc: boolean;
            };
            crush: {
                width: number;
                height: number;
                nose: any;
                tail: number;
                low: number;
                high: number;
                lip: number;
                cellUp: number;
                front: {
                    depth: any;
                    base: number;
                    rate: number;
                };
                rear: {
                    depth: any;
                    base: number;
                    rate: number;
                };
                side: {
                    depth: number;
                    base: number;
                    rate: number;
                };
            };
        };
        state: {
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
        body: any;
        cell: any;
        shell: any[];
        input: {
            throttle: number;
            brake: number;
            steer: number;
            handbrake: number;
        };
        quiet: number;
        hurt: Set<any>;
        jolt: number;
        away: boolean;
    };
    /** Where the car is: centre of mass, speeds and axes. */
    frame(car: any): {
        x: {
            x: number;
            y: number;
            z: number;
        };
        y: {
            x: number;
            y: number;
            z: number;
        };
        z: {
            x: number;
            y: number;
            z: number;
        };
        p: any;
        v: any;
        w: any;
    };
    /** Call right before world.step(). dt has to be the world's time step. */
    step(dt: any): void;
    turn: any;
    /** A post, a lamp or a sign of the map breaks off. push: how fast it is thrown, in m/s, at the point `at`. */
    topple(old: any, { at, push }?: {
        at?: any;
        push?: {
            x: number;
            y: number;
            z: number;
        };
    }): void;
    /** A person who walks, staggers, falls and gets hurt. */
    addPerson({ position, angle, height, mass, health }?: {
        position?: {
            x: number;
            y: number;
            z: number;
        };
        angle?: number;
        height?: number;
        mass?: number;
        health?: number;
    }): {
        kind: string;
        walker: any;
        capsule: any;
        height: number;
        mass: number;
        health: number;
        want: {
            x: number;
            y: number;
            z: number;
        };
        angle: number;
        gait: {
            velocity: {
                x: number;
                y: number;
                z: number;
            };
            lean: {
                x: number;
                y: number;
                z: number;
            };
        };
        phase: number;
        legs: number;
        down: any;
        falling: number;
        standing: boolean;
        stagger: number;
        rising: number;
    };
    /** From standing to a loose body. pose: rotations per bone, relative to the parent, optional. */
    /**
     * @param {any} p
     * @param {{velocity?:{x:number,y:number,z:number},stunned?:number}} [options]
     */
    fall(p: any, { velocity, stunned }?: {
        velocity?: {
            x: number;
            y: number;
            z: number;
        };
        stunned?: number;
    }): void;
    rise(p: any): void;
    /**
     * Puts a car, a person or a thing somewhere else, at rest. position is what addCar, addPerson and addThing take:
     * the ground under a car, the feet of a person. Whoever was lying stands there.
     */
    place(x: any, position: any, angle: any): void;
    /** Where the feet of a person are now, smoothed. Of somebody lying: the ground under the hips, roughly. */
    feet(p: any): {
        x: number;
        y: number;
        z: number;
    };
    remove(x: any): void;
    #private;
}
import { Things } from './things.js';
