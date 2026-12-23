import { vi } from "vitest";
import { Horns } from "../src/views/sound/horns";
import { Mix } from "../src/views/sound/mix";

/** One recording that plays: it ends at its own end or when it is stopped, and throws where a browser's would. */
class Source {
    buffer?: { duration: number };
    loop = false;
    loopStart = 0;
    loopEnd = 0;
    onended?: () => void;
    playbackRate = { value: 1 };
    from?: number;
    to = Infinity;

    constructor(private readonly context: Sound) {}

    connect = <To>(to: To) => to;

    start(at = 0) {
        if (this.from !== undefined) throw new Error("It has started already.");
        this.from = Math.max(at, this.context.currentTime);
        if (!this.loop) this.to = Math.min(this.to, this.from + this.buffer!.duration / this.playbackRate.value);
        this.context.sources.add(this);
    }

    stop(at = 0) {
        if (this.from === undefined) throw new Error("It has not started.");
        this.to = Math.max(at, this.context.currentTime);
    }
}

/** A stand-in for Web Audio: a clock, and what plays by it. */
class Sound {
    currentTime = 0;
    state = "running";
    sources = new Set<Source>();
    private readonly param = (value = 0) => ({ value, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
    private readonly node = () => ({ context: this, connect: <To>(to: To) => to, disconnect() {}, gain: this.param(1), frequency: this.param(), Q: this.param(), pan: this.param() });
    createGain = this.node;
    createBiquadFilter = this.node;
    createStereoPanner = this.node;
    createWaveShaper = this.node;
    createBufferSource = () => new Source(this);

    advance(seconds: number) {
        if (this.state !== "running") return;
        this.currentTime += seconds;
        for (const source of this.sources)
            if (this.currentTime >= source.to) {
                this.sources.delete(source);
                source.onended?.();
            }
    }
}

const takes: Record<string, number> = { hornstart: 0.284, hornhold: 2.24, hornend: 0.5 };

/** The page's horns on that stand-in, with a count of those that began. */
export function openHorns() {
    //  No recording is fetched: the horn's three are lengths alone.
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    vi.stubGlobal("window", globalThis.window ?? {});
    const sound = new Sound();
    const mix = new Mix({ context: sound } as unknown as AudioNode, false);
    vi.spyOn(mix, "findTake").mockImplementation((name) => ({ duration: takes[name]! }) as AudioBuffer);
    const note = vi.spyOn(mix, "note");
    return { sound, horns: new Horns(mix), readBegun: () => note.mock.calls.filter(([line]) => line.startsWith("~ horn")).length };
}
