export class ThingViews {
    /** scene: where to draw. physics: a Kimpact. Call update() once a frame. */
    constructor(look: any, scene: any, physics: any);
    material(name: any, color: any, big: any): any;
    geometry(t: any): any;
    update(): void;
}
