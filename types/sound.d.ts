export class CarSound {
    constructor(context?: AudioContext);
    context: AudioContext;
    noise: AudioBuffer;
    out: GainNode;
    tone: BiquadFilterNode;
    engine: GainNode;
    voices: (string | number | OscillatorNode)[][];
    skid: GainNode;
    squeal: BiquadFilterNode;
    wind: GainNode;
    update(state: any, speed: any): void;
    /** A knock or a break of a thing. strength 0..1, size in metres: small things sound higher. */
    hit(material: any, strength: any, size?: number, broke?: boolean): void;
    busy: any;
    /** An explosion of kg kilograms at a distance in metres. It arrives as late as sound does. */
    blast(kg: any, distance?: number): void;
    /** strength 0..1 */
    crash(strength: any): void;
}
