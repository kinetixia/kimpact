/**
 * Every mesh of a three.js object becomes solid, where it stands now. surface: a name for all of it, or a
 * function (mesh) => name. Without it the names of meshes and materials are read. Meshes with
 * userData.solid === false stay out, `skip` leaves out more: skip: mesh => mesh.name.startsWith('Leaf').
 */
/**
 * @param {any} physics
 * @param {any} root
 * @param {{surface?:string|Function,skip?:Function}} [options]
 */
export function addScene(physics: any, root: any, { surface, skip }?: {
    surface?: string | Function;
    skip?: Function;
}): {
    colliders: any[];
    update(): void;
    remove(): void;
};
/**
 * A city from cobblecat's loadCity(). Ground and walls become solid, lamps and signs break off, bins and
 * benches fall over. With { look, scene } a parked car turns into a real one when somebody comes within
 * `near` metres, and `map.cars` lists them. cars: false leaves the parked cars to another module, solids: false the ground.
 */
export function addCity(physics: any, city: any, { solids, cars: park, props, near, look, scene, detail, paints }?: {
    solids?: boolean;
    cars?: boolean;
    props?: boolean;
    near?: number;
    look?: any;
    scene?: any;
    detail?: number;
    paints?: string[][];
}): {
    colliders: any[];
    cars: Map<any, any>;
    update(camera: any): void;
    remove(): void;
};
