/** A curve through points [x, y] without overshoot. */
export function line(points: any): (x: any) => any;
/** Distance to a polygon with rounded corners, negative inside. */
export function poly(x: any, y: any, p: any, r?: number): number;
/**
 * A grid over S(u, v), which returns [x, y, z]. us and vs are the grid lines. cuts are functions
 * (point, u, v) => distance in metres. Triangles are split along them, so edges are clean on any
 * grid. pick(point, u, v) names the material of a face or returns null to leave a hole.
 */
export function sheet(kit: any, name: any, S: any, us: any, vs: any, { cuts, pick, flip, round, lift }: {
    cuts?: any[];
    pick: any;
    flip?: boolean;
    round?: boolean;
    lift?: number;
}): void;
/** A strip along a path on a surface, for gaps between panels and for trim. */
export function ribbon(kit: any, name: any, material: any, path: any, normals: any, width: any, lift?: number): void;
/** Turns a profile [[radius, along], ...] around the x axis. */
export function lathe(kit: any, name: any, material: any, profile: any, steps: any, at?: number[], side?: number): void;
/** A box with bevelled edges. axes are three [x, y, z] directions, default the usual ones. */
export function block(kit: any, name: any, material: any, at: any, size: any, bevel?: number, axes?: number[][]): void;
/** A box with fully rounded sides. power 2 is an egg, 6 almost a box. */
export function blob(kit: any, name: any, material: any, at: any, size: any, power?: number, steps?: number, axes?: number[][]): void;
export function mix(a: any, b: any, t: any): any;
export function smooth(a: any, b: any, x: any): number;
export function box(x: any, y: any, cx: any, cy: any, hx: any, hy: any, r: any): number;
export class Mesh {
    constructor(name: any, material: any);
    name: any;
    material: any;
    position: any[];
    normal: any[];
    index: any[];
    vertex(p: any, n: any): number;
    get triangles(): number;
}
export class Kit {
    meshes: Map<any, any>;
    get(name: any, material: any): any;
    list(): any[];
}
export function norm(a: any): number[];
declare function cross(a: any, b: any): number[];
declare function sub(a: any, b: any): number[];
export { cross as cross3, sub as sub3 };
