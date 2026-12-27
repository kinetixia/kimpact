export function balanceBike(c: any, dt: any, gas?: number, trick?: number, rider?: boolean): void;
export function driveFallback(c: any, dt: any, gas: any, turn: any, hand: any, { nearest, bump, height, sea, box, pose }: {
    nearest: any;
    bump: any;
    height: any;
    sea?: number;
    box?: number[];
    pose?: () => void;
}): void;
export namespace bikeEngines {
    namespace sport {
        let mass: number;
        let kw: number;
        let nm: number;
        let idle: number;
        let powerAt: number;
        let redline: number;
        let gears: number[];
        let final: number;
        let area: number;
    }
    namespace stunt {
        let mass_1: number;
        export { mass_1 as mass };
        let kw_1: number;
        export { kw_1 as kw };
        let nm_1: number;
        export { nm_1 as nm };
        let idle_1: number;
        export { idle_1 as idle };
        let powerAt_1: number;
        export { powerAt_1 as powerAt };
        let redline_1: number;
        export { redline_1 as redline };
        let gears_1: number[];
        export { gears_1 as gears };
        let final_1: number;
        export { final_1 as final };
        let area_1: number;
        export { area_1 as area };
    }
}
