/** The bones of a person now: walking, lying or getting up. `view` remembers the last pose. */
export function posed(view: any, person: any, dt: any): {};
export class Look {
    constructor(THREE: any, { detail }?: {
        detail?: number;
    });
    T: any;
    detail: number;
    models: Map<any, any>;
    paints: Map<any, any>;
    people: Map<any, any>;
    clothes: Map<any, any>;
    material: {
        glass: any;
        broken: any;
        small: any;
        black: any;
        trim: any;
        gap: any;
        under: any;
        mesh: any;
        bowl: any;
        cover: any;
        light: any;
        beam: any;
        red: any;
        glow: any;
        chrome: any;
        plate: any;
        eu: any;
        cloth: any;
        rubber: any;
        groove: any;
        alloy: any;
        disc: any;
    };
    paint(color: any, flake?: number): any;
    geometry(m: any): any;
    /** Geometry is made once for each data sheet and shared by every car that uses it, until one is dented. */
    model(spec: any, detail?: number): any;
    /**
     * @param {any} spec
     * @param {{color?:string,flake?:number,detail?:number}} [options]
     */
    car(spec: any, { color, flake, detail }?: {
        color?: string;
        flake?: number;
        detail?: number;
    }): CarView;
    /** Draws every thing that physics.addThing() made, and its pieces. Call update() on it once a frame. */
    things(scene: any, physics: any): ThingViews;
    /** A clear or grey sky to light the scene with. Returns { texture, sun } where sun is a direction. */
    sky(renderer: any, { elevation, heading, cloud }?: {
        elevation?: number;
        heading?: number;
        cloud?: number;
    }): {
        texture: any;
        background: any;
        sun: any;
    };
}
/** One car on screen. Call update(car) once a frame, or update(state, position, rotation, input). */
export class CarView {
    constructor(look: any, spec: any, paint: any, detail: any);
    look: any;
    spec: any;
    group: any;
    body: any[];
    wheels: {
        turn: any;
        roll: any;
        side: number;
    }[];
    seen: number;
    lamps: {
        rear?: undefined;
        front?: undefined;
    } | {
        rear: any;
        front: any;
    };
    nearby: any[];
    distant: any[];
    own(material: any): any;
    update(state: any, position: any, rotation: any, input?: {}): void;
    /** Tell it how far the camera is, and it leaves out what cannot be seen from there. */
    from(distance: any): void;
    far: any;
    /** Bends the bodywork. Does nothing while the crush zones have not changed. */
    dent(crush: any, again?: boolean): void;
    stale: any;
}
/** One person on screen. Call update(person) once a frame with a person from rapier.js. */
export class PersonView {
    constructor(look: any, options?: {});
    T: any;
    height: any;
    group: any;
    bones: any[];
    time: number;
    last: any;
    lean: {
        x: number;
        z: number;
    };
    sets: any[];
    /** Tell it how far the camera is, and it switches to a lighter model. */
    from(distance: any): void;
    far: any;
    set(bones: any): void;
    update(person: any, dt?: number): void;
}
import { ThingViews } from './thingview.js';
