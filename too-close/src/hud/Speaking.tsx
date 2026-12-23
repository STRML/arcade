import { dumpKey, findController, type Entity } from "@spawnite/engine/core";
import { Icon, readLocalPlayer, useQuery, useSpeaking, useVoiceSession, useWorld, useWorldRead } from "@spawnite/engine";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { CarTrait } from "../car/car";
import { StandingTrait } from "../round/roundRecord";

/** The cars whose players speak now, as the interface's marks read them. */
export const speaking = new Set<Entity>();

function CarVoice({ car }: { car: Entity }) {
    const isSpeaking = useSpeaking(useWorldRead(useCallback((world) => findController(world, car), [car])));
    useEffect(() => {
        if (!isSpeaking) return;
        speaking.add(car);
        return () => void speaking.delete(car);
    }, [car, isSpeaking]);
    return null;
}

/** The engine's microphone, as the marks draw it. */
export const micMark = { html: "" };

/** Draws nothing: it hands the engine's word of who speaks to the
 *  interface, which is no React. */
export function Speaking() {
    const world = useWorld();
    const icon = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => void (micMark.html = icon.current?.innerHTML ?? ""), []);
    useEffect(() => {
        if (!import.meta.env.DEV) return;
        //  A development room carries no voice: a check names who would speak.
        Object.assign(window, {
            speakDev: (...names: string[]) => {
                const cars = world.query(StandingTrait).filter((car) => names.includes(car.get(StandingTrait)!.name));
                const players = cars.map((car) => findController(world, car)!);
                useVoiceSession.setState({ speakers: players.map((player) => dumpKey(world, player)), talking: players.includes(readLocalPlayer(world)!) });
            },
        });
    }, [world]);
    const cars = useQuery(CarTrait);
    return (
        <>
            <span ref={icon} hidden>
                <Icon name="mic" />
            </span>
            {cars.map((car) => (
                <CarVoice key={car} car={car} />
            ))}
        </>
    );
}
