/**
 * @typedef {{THREE:object,RAPIER:object,scene:object,camera:object,world?:object,on?:(event:string,data:any)=>void,
 * detail?:number,effects?:boolean,headlights?:number,reach?:number}} PlayOptions
 */
/** @param {PlayOptions} options */
export function start({ THREE, RAPIER, scene, camera, world, on, detail, effects, headlights, reach }: PlayOptions): Promise<Play>;
export class Play {
    /** @param {PlayOptions} options */
    constructor({ THREE, RAPIER, scene, camera, world, on, detail, effects, headlights, reach }: PlayOptions);
    physics: Kimpact;
    look: Look;
    goods: import("./thingview.js").ThingViews;
    effects: Effects;
    beams: any[];
    /** name: a built-in car or your own data sheet. model: a three.js object of your own, front: where its nose points. */
    /**
     * @param {any} name
     * @param {{model?:object,front?:string,wheels?:any,color?:string,detail?:number,[key:string]:any}} [options]
     */
    car(name: any, { model, front, wheels, color, detail, ...where }?: {
        model?: object;
        front?: string;
        wheels?: any;
        color?: string;
        detail?: number;
        [key: string]: any;
    }): any;
    /** Without `model` a person of kimpact, dressed by top, bottom, hair, skin, long, build. With it your rigged character. */
    /**
     * @param {{model?:object,animate?:Function,bones?:object,position?:object,angle?:number,height?:number,mass?:number,health?:number,[key:string]:any}} [options]
     */
    person({ model, animate, bones, position, angle, height, mass, health, ...looks }?: {
        model?: object;
        animate?: Function;
        bones?: object;
        position?: object;
        angle?: number;
        height?: number;
        mass?: number;
        health?: number;
        [key: string]: any;
    }): any;
    /** Puts a car, a person or a thing somewhere else. For a person y is where the feet stand. */
    place(x: any, position: any, angle: any): void;
    thing(options: any): {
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
    /** Any three.js object, or a sector of a map. Returns { remove() }. */
    map(object: any, options: any): any;
    /** A city from cobblecat's loadCity(). */
    city(city: any, options: any): any;
    /** Somebody sits down in a car: the person disappears into it. Returns the car. */
    enter(person: any, car: any): any;
    follow: any;
    /** And gets out again on the left. */
    leave(person: any): void;
    remove(x: any): void;
    /** Once per frame, before you render. dt in seconds. */
    update(dt: any): void;
    #private;
}
export type PlayOptions = {
    THREE: object;
    RAPIER: object;
    scene: object;
    camera: object;
    world?: object;
    on?: (event: string, data: any) => void;
    detail?: number;
    effects?: boolean;
    headlights?: number;
    reach?: number;
};
import { Kimpact } from './rapier.js';
import { Look } from './three.js';
import { Effects } from './effects.js';
