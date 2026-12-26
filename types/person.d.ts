/**
 * look: { height, build (0.9 slim .. 1.2 heavy), skin, hair, top, bottom, shoes, sole, long (hair), seed, detail }
 * Returns { meshes: [{ name, material, color, position, normal, index, shade, bones, weights }], height }.
 */
export function personModel({ height, build, skin: tan, hair, top, bottom, shoes, sole, long, seed, detail }?: {
    height?: number;
    build?: number;
    skin?: string;
    hair?: string;
    top?: string;
    bottom?: string;
    shoes?: string;
    sole?: string;
    long?: boolean;
    seed?: number;
    detail?: number;
}): {
    meshes: any[];
    height: number;
    build: number;
};
/**
 * The pose of somebody who stands, walks or runs. state: { speed, phase (metres walked), lean
 * { x, z } in radians in the person's own axes, limp 0..1, time }. Returns { hips, turns } with one
 * rotation per bone relative to its parent. A planted foot moves back exactly as fast as the
 * person moves forward, so it does not slide.
 */
export function stride({ speed, phase, lean, limp, time, height }: {
    speed?: number;
    phase?: number;
    lean?: {
        x: number;
        y: number;
        z: number;
    };
    limp?: number;
    time?: number;
    height?: number;
}): {
    hips: {
        x: number;
        y: number;
        z: number;
    };
    turns: {
        LowerTorso: {
            w: number;
            x: number;
            y: number;
            z: number;
        };
        UpperTorso: {
            w: number;
            x: number;
            y: number;
            z: number;
        };
        Head: {
            w: number;
            x: number;
            y: number;
            z: number;
        };
    };
};
/** Bone positions and rotations from a pose, standing at `at` (feet) and facing `angle`. */
export function place({ hips, turns }: {
    hips: any;
    turns: any;
}, at: any, angle: any, height: any): {};
/** Bone positions and rotations of a loose body made by rapier.js. */
export function loose(down: any, height: any): {};
export const BONES: (string | number)[][];
export const boneIndex: {
    [k: string]: number;
};
export function blend(a: any, b: any, t: any): {
    [k: string]: {
        p: {
            x: number;
            y: number;
            z: number;
        };
        q: {
            x: number;
            y: number;
            z: number;
            w: number;
        };
    };
};
