export class Effects {
    constructor(THREE: any, scene: any, physics: any, { puffs, sparks, shards, marks }?: {
        puffs?: number;
        sparks?: number;
        shards?: number;
        marks?: number;
    });
    puffs: {
        list: any[];
        most: any;
        g: any;
        at: Float32Array<ArrayBuffer>;
        tint: Float32Array<ArrayBuffer>;
        more: Float32Array<ArrayBuffer>;
        mesh: any;
    };
    sparks: {
        list: any[];
        most: any;
        g: any;
        at: Float32Array<ArrayBuffer>;
        tint: Float32Array<ArrayBuffer>;
    };
    shards: {
        list: any[];
        most: any;
        mesh: any;
        M: any;
        Q: any;
        P: any;
        S: any;
        E: any;
    };
    marks: {
        next: number;
        most: any;
        g: any;
        at: Float32Array<ArrayBuffer>;
        tint: Float32Array<ArrayBuffer>;
    };
    fire: any;
    hear: (name: any, e: any) => any;
    puff(p: any, v: any, { size, grow, life, color, alpha, heat, rise, drag }?: {
        size?: number;
        grow?: number;
        life?: number;
        color?: number[];
        alpha?: number;
        heat?: number;
        rise?: number;
        drag?: number;
    }): void;
    spark(p: any, v: any, life?: number): void;
    shard(p: any, v: any, floor: any): void;
    on_crash({ car, at, g }: {
        car: any;
        at: any;
        g: any;
    }): void;
    on_break({ thing, at, joules }: {
        thing: any;
        at: any;
        joules: any;
    }): void;
    on_topple({ body }: {
        body: any;
    }): void;
    on_blast({ at, kg }: {
        at: any;
        kg: any;
    }): void;
    glow: any;
    power: number;
    /** dt: seconds since the last frame. */
    update(dt: any, camera: any): void;
    dispose(): void;
    #private;
}
