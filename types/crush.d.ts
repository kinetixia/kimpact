export function newCrush(k: any): {
    zones: {
        name: any;
        axis: any;
        side: any;
        face: any;
        depth: any;
        base: any;
        rate: any;
        columns: any;
    }[];
    cell: {
        x: number;
        y: number;
        z: number;
    };
    middle: {
        x: number;
        y: number;
        z: number;
    };
    hardest: number;
    worst: number;
};
export function stepCrush(s: any, hits: any, b: any, dt: any): {
    x: number;
    y: number;
    z: number;
}[];
/** The other half of a crash between two cars: `at` on this car, in its own axes, was pushed in along `inward`. */
export function dent(s: any, at: any, inward: any, deep: any): void;
/** Mean and deepest lasting crush of a zone, in metres. */
export function depth(s: any, name: any): number[];
export function readDents(s: any, text: any, most?: number): boolean;
/** How far a point of the bodywork moves. `q` is relative to the centre of mass, in metres. */
export function bend(s: any, q: any): {
    x: number;
    y: number;
    z: number;
};
export function writeDents(s: any): any;
