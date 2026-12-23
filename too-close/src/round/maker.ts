import {
    ConnectionState,
    ConnectionTrait,
    readControlled,
    readPlayerId,
    readPlayerName,
    readPlayers,
    readPrivateRoom,
    readTrait,
    type AuthoritativeStep,
    type PlayerEntity,
} from "@spawnite/engine/core";
import { StandingTrait } from "./roundRecord";

/** Set by the recorder and the checks alone: which storm comes first, when,
 *  and for how long. */
export const rehearsal: Record<string, string | undefined> =
    (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

export const isHeld = (player: PlayerEntity) => readTrait(player, ConnectionTrait)?.state === ConnectionState.Held;

export function readSeat(step: AuthoritativeStep, player: PlayerEntity) {
    const [car] = readControlled(step.world, player, StandingTrait);
    return car?.get(StandingTrait)?.seat ?? -1;
}

/** The seat of whoever made this room, while that player is here. */
export function readMaker(step: AuthoritativeStep) {
    const maker = readPrivateRoom(step.world)?.leaderPlayerId;
    //  A local room has no maker: a check names one.
    const named = rehearsal["TAKE_MAKER"];
    const player = readPlayers(step.world).find((each) => (maker ? readPlayerId(each) === maker : named && readPlayerName(each) === named));
    return !player || isHeld(player) ? -1 : readSeat(step, player);
}
