export function shape(slide: any, s: any): number;
export function wetness(s: any, water: any, speed: any, pressure: any): number;
export function stepTire(t: any, k: any, s: any, mu: any, vx: any, vy: any, tread: any, fz: any, camber: any, dt: any): void;
/** @type {Record<string, {grip:number,slide:number,rolling:number,soft:number,rough:number,wet:number}>} */
export const Surfaces: Record<string, {
    grip: number;
    slide: number;
    rolling: number;
    soft: number;
    rough: number;
    wet: number;
}>;
export function surface(name: any): {
    grip: any;
    slide: any;
    rolling: any;
    soft: any;
    rough: any;
    wet: any;
};
export function newTire(): {
    ux: number;
    uy: number;
    slip: number;
    fx: number;
    fy: number;
    peakX: number;
};
