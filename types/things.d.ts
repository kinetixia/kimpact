export class Things {
    constructor(cs: any, groups: any);
    /**
     * @param {{size?:number|object,mass?:number,velocity?:object,spin?:object,color?:string|number,[key:string]:any}} [options]
     */
    add({ shape, size, material: name, position, rotation, fixed, fill, mass, breaks, velocity, spin, color, hidden, piece, size0 }?: {
        size?: number | object;
        mass?: number;
        velocity?: object;
        spin?: object;
        color?: string | number;
        [key: string]: any;
    }): {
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
    remove(t: any): void;
    pieces: any;
    /** Breaks a thing now. joules: what hit it. push: where the pieces go, in m/s. */
    shatter(t: any, { at, joules, push }?: {
        at?: any;
        joules?: number;
        push?: {
            x: number;
            y: number;
            z: number;
        };
    }): {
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
    }[];
    /** A blow from outside, such as a car. velocity: how fast the other one came. */
    hit(t: any, { at, mass, velocity, by }: {
        at: any;
        mass: any;
        velocity: any;
        by?: {
            density: any;
            friction: any;
            bounce: any;
            stiff: any;
            bend: number;
            crush: number;
            style: any;
        };
    }): boolean;
    /** Runs before every world.step(). */
    step(dt: any): void;
    at(p: any, reach?: number): any;
    /** What water does to a car: it floats until enough has leaked in. */
    car(car: any, b: any, dt: any): void;
    /** An explosion. kg: kilograms of TNT. A gas bottle is about 5, a hand grenade 0.2. */
    blast(at: any, kg: any): void;
    #private;
}
