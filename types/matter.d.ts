/**
 * Joules that a thing takes before it comes apart. Thin things bend and snap, thick ones have to
 * be crushed. A crate or a bottle, with fill below 0.6, gives way at its walls and joints.
 */
export function toughness(m: any, shape: any, s: any, fill?: number): number;
/** A thing hits a person. */
export function blow(m: any, mass: any, speed: any): {
    damage: number;
    legs: number;
    stunned: number;
    down: boolean;
    death: number;
};
/**
 * Pieces of a broken thing, in its own axes: [{ centre, faces, volume, size, turn }]. at: where it
 * was hit. force: joules of the blow as a share of its toughness. turn: only the walls of a round
 * hollow thing are turned, by this angle around y.
 */
export function shatter(m: any, shape: any, s: any, { fill, at, force, seed }?: {
    fill?: number;
    at?: {
        x: number;
        y: number;
        z: number;
    };
    force?: number;
    seed?: number;
}): any[];
/**
 * The pressure wave of an explosion. mass: kilograms of TNT. Kinney and Graham, Explosive Shocks in
 * Air. pressure in pascals, impulse in pascal seconds on a surface that faces it.
 */
export function blast(mass: any, distance: any): {
    pressure: number;
    time: number;
    impulse: number;
};
/** What the pressure alone does to a person. */
export function blastHarm(pressure: any): {
    damage: number;
    legs: number;
    stunned: number;
    down: boolean;
    death: number;
};
/** @type {Record<string, {density:number,friction:number,bounce:number,stiff:number,bend:number,crush:number,style:string|null}>} */
export const Materials: Record<string, {
    density: number;
    friction: number;
    bounce: number;
    stiff: number;
    bend: number;
    crush: number;
    style: string | null;
}>;
export function material(name: any): {
    density: any;
    friction: any;
    bounce: any;
    stiff: any;
    bend: number;
    crush: number;
    style: any;
};
export function volumeOf(shape: any, s: any): number;
export function share(m: any, other: any): number;
export function energy(a: any, b: any, speed: any): number;
export function facing(shape: any, s: any, b: any, dir: any): any;
export namespace roughness {
    let box: number;
    let ball: number;
    let cylinder: number;
}
