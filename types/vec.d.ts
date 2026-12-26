export function V(x?: number, y?: number, z?: number): {
    x: number;
    y: number;
    z: number;
};
export function add(a: any, b: any): {
    x: number;
    y: number;
    z: number;
};
export function sub(a: any, b: any): {
    x: number;
    y: number;
    z: number;
};
export function mul(a: any, k: any): {
    x: number;
    y: number;
    z: number;
};
export function dot(a: any, b: any): number;
export function cross(a: any, b: any): {
    x: number;
    y: number;
    z: number;
};
export function len(a: any): number;
export function unit(a: any): {
    x: number;
    y: number;
    z: number;
};
export function clamp(v: any, lo: any, hi: any): number;
export function turn(b: any, l: any): {
    x: number;
    y: number;
    z: number;
};
