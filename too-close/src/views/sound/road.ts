import { car as drive, CarMode } from "../../car/drive";
import { readUnder, type Under } from "../effects/soil";
import type { ShownCar } from "../scene";
import { clamp, type Loop, type Mix } from "./mix";

export class Road {
    private readonly asphalt: Loop;
    private readonly gravel: Loop;
    private readonly mud: Loop;
    private readonly scrub: Loop;
    private nextGrit = 0;
    private sliding = false;
    private lastSlide = -Infinity;
    private lastGrip = -Infinity;
    private peakSlip = 0;
    private tear?: GainNode;

    constructor(private readonly mix: Mix) {
        this.asphalt = mix.loop("asphalt");
        this.gravel = mix.loop("gravel");
        this.mud = mix.loop("mud");
        this.scrub = mix.loop("scrub");
    }

    step(mine: ShownCar, now: number, ground: Pick<Under, "isPaved" | "green" | "wet"> = readUnder(mine.position.x, mine.position.z)) {
        const rolling = mine.mode === CarMode.Ground && mine.above < 0.12;
        const speed = rolling ? clamp(mine.velocity.length() / drive.boostTopSpeed) : 0;
        const slip = rolling ? clamp((Math.abs(mine.slide) - 2.2) / 9) : 0;
        const handbrake = rolling && mine.isDrifting;
        const grass = ground.green > 0.75;
        if (handbrake && !this.sliding && now - this.lastSlide > 0.47) {
            this.sliding = true;
            this.lastSlide = now;
            this.peakSlip = 0;
            this.tear = this.mix.once(ground.isPaved ? "tar" : grass ? "grass" : "dirt", {
                level: (ground.isPaved ? 0.46 : 0.36) * Math.sqrt(speed),
                rate: 0.84 + speed * 0.26,
                pan: -mine.steer * 0.26,
                priority: 3,
                underImpact: true,
            });
        }
        if (this.sliding) {
            this.peakSlip = Math.max(this.peakSlip, slip);
            // Releasing the lever can leave the truck sliding for a moment.
            if (!handbrake && (slip < 0.21 || !rolling || speed < 0.18)) {
                this.sliding = false;
                this.tear?.gain.setTargetAtTime(0, now, 0.037);
                // Loose soil gives way without the sharp bite of rubber on pavement.
                if (rolling && ground.isPaved && this.peakSlip > 0.35 && now - this.lastGrip > 1.5) {
                    this.lastGrip = now;
                    this.mix.once("grip", {
                        level: 0.09 + this.peakSlip * 0.12,
                        rate: 0.66 + speed * 0.27,
                        cutoff: 1350,
                        priority: 2,
                        underImpact: true,
                    });
                }
            }
        }
        const wet = ground.isPaved ? 0 : clamp((ground.wet - 0.15) / 0.6);
        const rate = 0.59 + 0.69 * speed;
        const drag = this.sliding ? Math.max(0.46, slip) : 0;
        const rumble = Math.sqrt(speed) * clamp(speed * 5) * (1 + 0.58 * slip + 0.61 * drag);
        this.asphalt.follow(ground.isPaved ? rumble * 0.29 : 0, rate);
        this.gravel.follow(ground.isPaved ? 0 : rumble * (1 - wet) * 0.21, rate);
        this.mud.follow(rumble * wet * 0.22, rate * 0.91);
        const squeal = ground.isPaved ? 0.45 + 0.14 * drag : grass ? 0.1 : 0.19 - 0.12 * wet;
        this.scrub.follow(Math.max(slip, drag) * squeal * clamp(speed * 3), 0.76 + 0.34 * slip + 0.15 * speed);

        // The tires can stop while grit still hits the body inside the funnel.
        const grit = clamp((73 - mine.distance) / 48);
        if (now < this.nextGrit || grit < 0.05 || mine.isTumbling) return;
        this.nextGrit = now + (0.6 + Math.random() * 1.6) / grit;
        this.mix.once("grit", {
            level: (0.14 + Math.random() * 0.18) * grit,
            rate: 0.77 + Math.random() * 0.52,
            pan: Math.random() * 1.74 - 0.87,
        });
    }
}
