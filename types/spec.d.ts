/**
 * @typedef {{mass:number,wheelbase:number,track:number,length:number,width:number,height:number,kw:number,
 * nm:number,redline:number,final:number,tyre:string,gears:number[],idle?:number,torqueCurve?:number[][],
 * bike?:boolean,name?:string,drive?:string,[key:string]:any}} CarCard
 */
/** @param {unknown} k @returns {string|null} */
export function checkCard(k: unknown): string | null;
/** @param {CarCard} k */
export function deriveSpec(k: CarCard): {
    name: string;
    card: CarCard;
    mass: number;
    wheelbase: number;
    comHeight: any;
    inertia: {
        x: number;
        y: number;
        z: number;
    };
    size: {
        x: number;
        y: number;
        z: number;
    };
    axles: {
        front: {
            track: number;
            z: number;
            mount: number;
            rest: number;
            free: number;
            longest: any;
            shortest: number;
            spring: number;
            bump: number;
            rebound: number;
            bar: number;
            load: number;
            camber: number;
            link: number;
            brake: number;
        };
        rear: {
            track: number;
            z: number;
            mount: number;
            rest: number;
            free: number;
            longest: any;
            shortest: number;
            spring: number;
            bump: number;
            rebound: number;
            bar: number;
            load: number;
            camber: number;
            link: number;
            brake: number;
        };
    };
    tire: {
        radius: number;
        width: number;
        grip: any;
        slipX: number;
        slipY: number;
        sense: number;
        side: any;
        load: number;
        stiffness: any;
        pressure: number;
        mass: number;
        inertia: number;
    };
    engine: {
        torque: any;
        peak: number;
        idle: number;
        redline: number;
        launch: any;
        inertia: number;
        drag: number[];
        lag: number;
        scale: any;
    };
    gears: {
        ratios: number[];
        final: number;
        reverse: any;
        shift: any;
        efficiency: any;
    };
    locks: any[][];
    driven: number[];
    brakes: {
        hand: number;
    };
    steer: {
        lock: number;
        rate: number;
        assist: any;
        ackermann: number;
        calm: number;
    };
    aero: {
        drag: number;
        front: any;
        rear: any;
    };
    aids: {
        abs: boolean;
        tc: boolean;
        esc: boolean;
    };
    crush: {
        width: number;
        height: number;
        nose: any;
        tail: number;
        low: number;
        high: number;
        lip: number;
        cellUp: number;
        front: {
            depth: any;
            base: number;
            rate: number;
        };
        rear: {
            depth: any;
            base: number;
            rate: number;
        };
        side: {
            depth: number;
            base: number;
            rate: number;
        };
    };
};
export type CarCard = {
    mass: number;
    wheelbase: number;
    track: number;
    length: number;
    width: number;
    height: number;
    kw: number;
    nm: number;
    redline: number;
    final: number;
    tyre: string;
    gears: number[];
    idle?: number;
    torqueCurve?: number[][];
    bike?: boolean;
    name?: string;
    drive?: string;
    [key: string]: any;
};
