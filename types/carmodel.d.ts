/**
 * spec: from deriveSpec. detail 1 is for close-ups, 0.5 for traffic.
 * Returns { meshes, wheels }: body meshes, and one wheel to be placed four times.
 */
export function carModel(spec: any, { detail }?: {
    detail?: number;
}): {
    meshes: any[];
    wheel: any[];
    size: any[];
};
/** One wheel, its axle along x and its outer face to +x. */
export function wheelModel(spec: any, detail?: number): any[];
