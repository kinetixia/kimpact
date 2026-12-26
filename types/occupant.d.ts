export function newOccupant({ belted, airbag, door }?: {
    belted?: boolean;
    airbag?: boolean;
    door?: number;
}): {
    belted: boolean;
    airbag: boolean;
    door: number;
    chest: {
        x: number;
        y: number;
        z: number;
    };
    chestSpeed: {
        x: number;
        y: number;
        z: number;
    };
    head: {
        x: number;
        y: number;
        z: number;
    };
    headSpeed: {
        x: number;
        y: number;
        z: number;
    };
    awake: number;
    fired: number;
    hic: number;
    chestG: number;
    headG: number;
    trace: any[];
    ejected: any;
    glass: boolean;
};
/** a: what an accelerometer in the car reads, in the car's axes, without gravity. */
export function stepOccupant(s: any, a: any, dt: any, dent?: number): void;
/** A whole crash at once: the change of speed in the car's axes and how long it took. */
export function crashOccupant(s: any, change: any, time: any, dent?: number): void;
