/** Which bone of a skeleton is which part of the body: { Head: Bone, ... }. */
export function findBones(object: any, own?: {}): {};
/** A car model of your own on a kimpact car. `wheelsTurn` is false when no four separate wheels were found. */
export class OwnCarView extends CarView {
    constructor(look: any, object: any, spec: any, { front, wheels }?: {
        front?: string;
        wheels?: any;
    });
    wheelsTurn: boolean;
    from(): void;
}
/**
 * A rigged character of your own. animate: a function ({ person, speed, dt }) that plays your own walking
 * clips. Then kimpact only takes over while the person falls, lies and gets up. bones: { Head: 'name' } for
 * names that are not recognised. Give every person an own copy of the model (SkeletonUtils.clone).
 */
export class OwnPersonView {
    constructor(THREE: any, object: any, { height, animate, bones }?: {
        height?: number;
        animate?: any;
        bones?: {};
    });
    T: any;
    group: any;
    inner: any;
    map: {};
    missing: (string | number)[];
    flip: any;
    scale: number;
    low: any;
    order: any[];
    tall: number;
    tmp: any[];
    /** Poses the skeleton from kimpact's own bones. */
    set(bones: any, foot: any, angle: any): void;
    update(person: any, dt?: number): void;
    posed: boolean;
    floor: boolean;
    from(): void;
}
import { CarView } from './three.js';
