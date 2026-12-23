import { RoundPhase, stormSeconds } from "../../round/roundRecord";
import { shown } from "../scene";
import type { Mix } from "./mix";

export class Receiver {
    private nextAt = 0;
    private hasStarted = false;
    private wasReady = false;
    private lastSecond = -1;

    constructor(private readonly mix: Mix) {}

    // Schedule once while the audio clock still waits for a gesture.
    prime() {
        if (this.hasStarted) return;
        if (!this.mix.once("ignition", { level: 0.64, priority: 4, playOnResume: true })) return;
        this.hasStarted = true;
        this.wasReady = shown.phase === RoundPhase.Ready;
        this.nextAt = this.mix.context.currentTime + 0.86;
    }

    private countdown() {
        const left = Math.ceil(stormSeconds - shown.stormClock);
        if (shown.phase === RoundPhase.Over && this.lastSecond > 0) {
            this.mix.once("finish", { level: 0.83, priority: 5 });
        }
        if (shown.phase !== RoundPhase.Storm) this.lastSecond = -1;
        else if (left > 0 && (this.lastSecond < 0 || left < this.lastSecond)) {
            const final = left <= 3;
            if (left <= 10 && !this.mix.once("clock", { level: final ? 0.5 : 0.27, rate: 0.72, cutoff: 680, priority: final ? 5 : 4 })) return;
            this.lastSecond = left;
        }
    }

    step() {
        const now = this.mix.context.currentTime;
        this.countdown();
        if (this.wasReady && shown.phase === RoundPhase.Storm && now >= this.nextAt) {
            this.mix.once("launch", { level: 0.64, priority: 4 });
        }
        this.wasReady = shown.phase === RoundPhase.Ready;
    }
}
