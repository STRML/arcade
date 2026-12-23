import { Button, readControlled, readGameSeconds, readLocalPlayer, sendCommand, useWorld, useWorldRead, type World } from "@spawnite/engine";
import { quickMatch } from "../round/quick";
import { rounds } from "../round/rounds";
import { After, findRound, overSeconds, RoundPhase, RoundTrait, StandingTrait } from "../round/roundRecord";
import "./startLine.css";

/** The ways out of the final board, or nothing while a round runs. */
function readAfter(world: World) {
    const round = findRound(world)?.get(RoundTrait);
    if (!round || round.phase !== RoundPhase.Over) return null;
    const player = readLocalPlayer(world);
    const mine = player && readControlled(world, player, StandingTrait)[0]?.get(StandingTrait);
    return {
        isQuick: round.isQuick,
        after: (mine?.after ?? After.None) as After,
        //  In a lobby its host alone starts the next one.
        canAgain: round.isQuick || round.starter < 0 || round.starter === mine?.seat,
        seconds: Math.max(0, Math.ceil(round.phaseAt + overSeconds - readGameSeconds(world))),
    };
}

/** Under the final board: another round, or back to the lobby, which comes by itself. */
export function AfterRound({ isTouch }: { isTouch: boolean }) {
    const world = useWorld();
    const read = useWorldRead(readAfter);
    if (!read) return null;
    const { isQuick, after, canAgain, seconds } = read;
    const isLooking = after === After.Asking || after === After.Searching;
    const isRefused = after === After.Refused;
    const isChoosing = isRefused || (after === After.None && seconds > 0);
    const says =
        after === After.Found ? "Players found" : after === After.Home || (after === After.None && seconds === 0) ? "Back to the lobby" : isLooking ? "Finding players" : null;
    return (
        <div className={`after${isTouch ? " is-touch" : ""}${isRefused ? " is-refused" : ""}`}>
            {isRefused ? <p className="line-wait">The way back did not open. Try again.</p> : null}
            {canAgain && isChoosing ? (
                <Button className="line-button is-start" onPress={() => void sendCommand(world, isQuick ? quickMatch.commands.again : rounds.commands.start, {})}>
                    Play again
                </Button>
            ) : null}
            {says ? <p className="line-wait">{says}</p> : null}
            {isQuick && (isLooking || isChoosing) ? (
                <Button className="line-button" onPress={() => void sendCommand(world, quickMatch.commands.goBack, {})}>
                    Back to lobby{isLooking || isRefused ? "" : ` ${seconds}`}
                </Button>
            ) : null}
            {!isQuick && seconds > 0 ? (
                <p className="line-wait">
                    Back to the lobby in <b>{seconds}</b>
                </p>
            ) : null}
        </div>
    );
}
