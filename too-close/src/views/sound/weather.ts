import { measureLength } from "@spawnite/engine/core";
import { car as drive, CarMode, liftRadius, windRadius } from "../../car/drive";
import { readHeight } from "../../world/land";
import { PropKind, type Prop } from "../../world/props";
import { RoundPhase } from "../../round/roundRecord";
import { stormUniforms } from "../storm/atmosphere";
import { readDread, shown, type ShownCar } from "../scene";
import { clamp, readPan, type Loop, type Mix } from "./mix";

interface BreakOptions {
    mine: ShownCar;
    isWall?: boolean;
    isSeen?: boolean;
}

const soundSpeed = 343;

export class Weather {
    private lastFlash = -Infinity;
    private nextWood = 0;
    private nextWire = 0;
    private nextWall = 0;
    private readonly funnel: Loop;
    private readonly wall: Loop;
    private readonly draft: Loop;
    private readonly buffet: Loop;
    private readonly altitude: Loop;

    constructor(private readonly mix: Mix) {
        this.funnel = mix.loop("funnel", true);
        this.wall = mix.loop("wall", true);
        this.draft = mix.loop("draft");
        this.buffet = mix.loop("buffet");
        this.altitude = mix.loop("altitude");
    }

    breakAt(prop: Prop, { mine, isWall, isSeen }: BreakOptions) {
        const now = this.mix.context.currentTime;
        const wire = prop.kind === PropKind.Pole;
        const distance = measureLength(prop.x - mine.position.x, prop.y - mine.position.y, prop.z - mine.position.z);
        const level = (isSeen ? 1 : 0.73) * clamp((145 - distance) / 90) / (1 + distance / 71);
        if (level < 0.04) return;
        if (wire) {
            if (now < this.nextWire) return;
            this.nextWire = now + 0.89;
        } else if (isWall) {
            if (now < this.nextWall) return;
            this.nextWall = now + 0.87;
        } else {
            if (now < this.nextWood) return;
            this.nextWood = now + 0.35;
        }
        this.mix.once(wire ? "wire" : isWall ? "barn" : "timber", {
            level: level * (wire ? 0.46 : isWall ? 0.95 : 0.74),
            pan: readPan(prop.x, prop.z),
            rate: (prop.kind === PropKind.Tree ? 0.79 : 0.87) + Math.random() * (wire ? 0.4 : 0.21),
            cutoff: 15000 / (1 + distance / 45),
            at: now + distance / soundSpeed,
            priority: wire || isWall ? 2 : 1,
        });
    }

    private thunder(mine: ShownCar, now: number) {
        // The sky flashes several times in one discharge. Its vector stores
        // horizontal coordinates in x and y, and brightness in z.
        const flash = stormUniforms.flash.value;
        if (shown.phase !== RoundPhase.Storm || flash.z <= 0 || now - this.lastFlash < 1) return;
        this.lastFlash = now;
        const distance = measureLength(flash.x - mine.position.x, flash.y - mine.position.z);
        this.mix.once("thunder", {
            at: now + distance / soundSpeed,
            pan: readPan(flash.x, flash.y) * 0.79,
            level: 0.87 / (1 + distance / 186),
            cutoff: 13200 / (1 + distance / 44),
            rate: 0.88 + Math.random() * 0.18,
            priority: 2,
        });
    }

    step(mine: ShownCar, now: number, ground = readHeight(mine.position.x, mine.position.z)) {
        if (this.mix.running) this.thunder(mine, now);
        const { storm } = shown;
        const held = mine.mode === CarMode.Lifted;
        const height = mine.position.y - ground;
        const high = clamp((height - 9) / 31);
        const below = 1 - high * 0.94;
        const away = Math.max(0, mine.distance - liftRadius);
        const pressure = readDread(mine);
        const near = held ? 1 : 1 / (1 + away / 73);
        const inside = held ? 1 : clamp(1 - away / (windRadius - liftRadius));
        const side = held ? 0 : readPan(storm.x, storm.z);
        const rush = clamp(measureLength(mine.velocity.x, mine.velocity.z) / drive.boostTopSpeed);
        const boost = mine.isBoosting && mine.boost > 0.02 && !held ? 1 : 0;
        this.funnel.pan?.setTargetAtTime(side * 0.46, now, 0.13);
        this.funnel.cutoff?.setTargetAtTime(280 + 1450 * near, now, 0.15);
        this.funnel.follow((held ? 0.65 : 0.39 * near) * below, 0.85 + 0.17 * near);
        this.wall.pan?.setTargetAtTime(side * 0.72, now, 0.088);
        this.wall.cutoff?.setTargetAtTime(980 + 7400 * inside, now, 0.14);
        this.wall.follow((held ? 0.68 : 0.32 * inside * Math.sqrt(inside)) * below, 0.87 + 0.22 * inside + 0.11 * pressure);
        this.draft.follow((0.039 + 0.22 * rush * Math.sqrt(rush) + 0.062 * inside + 0.11 * boost) * below, 0.69 + 0.55 * rush + 0.18 * boost + 0.19 * pressure);
        this.buffet.follow(0.53 * pressure, 0.84 + 0.27 * pressure);
        this.altitude.follow(high * 0.38, 0.87 + 0.19 * high);
    }
}
