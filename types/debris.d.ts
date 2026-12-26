export function detach(view: any, crush: any): {
    name: string | number;
    side: string | number;
    group: any;
    center: any;
    size: any;
}[];
export function fragments(physics: any, scene: any, view: any, car: any): {
    update(): void;
    dispose(): void;
};
