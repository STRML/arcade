import { defineRoom } from "@spawnite/engine/core";

/** A group's own place: its start line and its rounds. Neither kind is on a
 *  list of servers: an invite opens this one, and the queue fills the other. */
export const lobby = { listed: false };
/** A storm with whoever comes, whose rounds start by themselves. */
export const quick = { listed: false };
/** How long a search waits for others before it leaves with whoever came. */
export const searchSeconds = 10;
export const mostPlayers = 12;

export const room = defineRoom({
    tickRate: 60,
    minTickRate: 60,
    maxPlayers: mostPlayers,
    textChat: false,
    //  Everybody in the room hears everybody. A microphone starts off: hold V.
    voice: true,
    kinds: { lobby, quick },
    queues: {
        //  Nobody waits for a second person: computer drivers fill the cars, and
        //  a storm that runs asks for people to take their places (round/fill.ts).
        quick: { kind: "quick", minPlayers: 1, maxGroupSize: mostPlayers, waitForFullSeconds: searchSeconds, backfill: "manual" },
    },
    //  Play opens a room of the player's own, which friends join by its
    //  invite. While the game is unlisted only this one has a link that works.
    play: { own: "lobby" },
    buttons: { quick: { queue: "quick", label: "Quick play" } },
});
