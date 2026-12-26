/** ['stand' | 'stagger' | 'fall', steps] after a push that changed the speed by `push` m/s. */
export function balance(push: any, height?: number, weak?: number): (string | number)[];
export function landing(speed: any): {
    damage: number;
    legs: number;
    stunned: number;
    down: boolean;
    death: number;
};
export function struck(speed: any): {
    damage: number;
    legs: number;
    stunned: number;
    down: boolean;
    death: number;
};
export function seated(o: any): {
    damage: number;
    legs: number;
    stunned: number;
    down: boolean;
    death: number;
};
/** Walking with weight: the speed the legs can deliver and the lean in radians. */
export function walk(g: any, want: any, dt: any, grip?: number, hurt?: number): any[];
export namespace Injury {
    function head(hic: any): number;
    function chest(g: any): number;
    function pedestrian(kmh: any): number;
    function pedestrianSevere(kmh: any): number;
    function fall(speed: any): number;
    function any(a: any, b: any): number;
    function damage(death: any, serious: any): number;
}
export namespace Mass {
    let Head: number;
    let UpperTorso: number;
    let LowerTorso: number;
    let UpperArm: number;
    let LowerArm: number;
    let Hand: number;
    let UpperLeg: number;
    let LowerLeg: number;
    let Foot: number;
}
export namespace Joints {
    namespace Neck {
        let tilt: number[];
        let cone: number;
        let twist: number;
        let strong: number;
        let slack: number;
    }
    namespace Waist {
        let tilt_1: number[];
        export { tilt_1 as tilt };
        let cone_1: number;
        export { cone_1 as cone };
        let twist_1: number;
        export { twist_1 as twist };
        let strong_1: number;
        export { strong_1 as strong };
        let slack_1: number;
        export { slack_1 as slack };
    }
    namespace Shoulder {
        let tilt_2: number[];
        export { tilt_2 as tilt };
        let cone_2: number;
        export { cone_2 as cone };
        let twist_2: number;
        export { twist_2 as twist };
        let strong_2: number;
        export { strong_2 as strong };
        let slack_2: number;
        export { slack_2 as slack };
    }
    namespace Elbow {
        export let bend: number[];
        let strong_3: number;
        export { strong_3 as strong };
        let slack_3: number;
        export { slack_3 as slack };
    }
    namespace Wrist {
        let tilt_3: number[];
        export { tilt_3 as tilt };
        let cone_3: number;
        export { cone_3 as cone };
        let twist_3: number;
        export { twist_3 as twist };
        let strong_4: number;
        export { strong_4 as strong };
        let slack_4: number;
        export { slack_4 as slack };
    }
    namespace Hip {
        let tilt_4: number[];
        export { tilt_4 as tilt };
        let cone_4: number;
        export { cone_4 as cone };
        let twist_4: number;
        export { twist_4 as twist };
        let strong_5: number;
        export { strong_5 as strong };
        let slack_5: number;
        export { slack_5 as slack };
    }
    namespace Knee {
        let bend_1: number[];
        export { bend_1 as bend };
        let strong_6: number;
        export { strong_6 as strong };
        let slack_6: number;
        export { slack_6 as slack };
    }
    namespace Ankle {
        let tilt_5: number[];
        export { tilt_5 as tilt };
        let cone_5: number;
        export { cone_5 as cone };
        let twist_5: number;
        export { twist_5 as twist };
        let strong_7: number;
        export { strong_7 as strong };
        let slack_7: number;
        export { slack_7 as slack };
    }
}
export function tone(since: any, stunned: any): number;
export function newGait(): {
    velocity: {
        x: number;
        y: number;
        z: number;
    };
    lean: {
        x: number;
        y: number;
        z: number;
    };
};
