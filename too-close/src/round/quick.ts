import {
    defineCommand,
    definePlugin,
    defineSystem,
    isQueueServiceConfigured,
    isRoomKind,
    isTicketMatchFound,
    joinQueue,
    leaveQueue,
    MatchFoundEvent,
    Phase,
    PlayersReturnedEvent,
    QueueJoinedEvent,
    QueueJoinRefusal,
    QueueLeaveRefusal,
    QueueLeftEvent,
    readCommands,
    readControlled,
    readEvents,
    readGameSeconds,
    readMatch,
    readPlayerId,
    readPlayers,
    readTickets,
    returnPlayers,
    setTrait,
    TicketEndedEvent,
    TicketEndReason,
    type AuthoritativeStep,
    type PlayerEntity,
    type PlayerId,
    type World,
} from "@spawnite/engine/core";
import { quick, room } from "../room";
import { fillStorm } from "./fill";
import { isHeld, readMaker, readSeat } from "./maker";
import { After, findRound, isQueued, Line, overSeconds, QuickState, RoundPhase, RoundTrait, StandingTrait } from "./roundRecord";

/** The lobby's own search, while it has one. */
export const readSearch = (step: AuthoritativeStep) => readTickets(step).filter(({ queueName }) => queueName === "quick");

const readPeople = (step: AuthoritativeStep) =>
    readPlayers(step.world).filter((player) => readControlled(step.world, player, StandingTrait)[0]?.get(StandingTrait)?.isPerson);

/** The group a player came to the storm with, whoever of it is here. */
function readGroup(step: AuthoritativeStep, player: PlayerEntity) {
    const id = readPlayerId(player);
    const group = readMatch(step)?.groups.find(({ members }) => members.some(({ playerId }) => playerId === id));
    if (!group) return [player];
    const ids = new Set(group.members.map(({ playerId }) => playerId));
    return readPeople(step).filter((each) => ids.has(readPlayerId(each)));
}

/** What the lobby's search is now. The press holds from its own second until
 *  the platform says it ended: its list may lag behind its answer, and drops
 *  the search as soon as a match has it, while that match's room still starts. */
export function decideSearch({ state, isListed, tickets, joined, found, ended, left, isGone, since }: {
    state: QuickState;
    /** The list has held this search. */
    isListed: boolean;
    /** The searches listed now: whether each has its match. */
    tickets: readonly { isFound: boolean }[];
    /** This tick's answers: the join's refusal or null, and the ticket's end. */
    joined?: QueueJoinRefusal | null;
    found: boolean;
    ended?: TicketEndReason;
    left?: QueueLeaveRefusal | null;
    /** Nobody who searched is here any more. */
    isGone: boolean;
    /** Seconds in this state. */
    since: number;
}): QuickState {
    if (isGone) return QuickState.Open;
    //  A new press outlives the end of the search cancelled before it.
    if (ended && !(ended === TicketEndReason.Left && state === QuickState.Asking)) return ended === TicketEndReason.Left ? QuickState.Open : QuickState.Failed;
    if (found || left === QueueLeaveRefusal.AlreadyMatched) return QuickState.Found;
    if (state === QuickState.Asking && joined !== undefined)
        return joined === null || joined === QueueJoinRefusal.AlreadyQueued ? QuickState.Searching : QuickState.Failed;
    const isListedNow = tickets.length > 0;
    //  A match already played can stay on the list for a minute.
    const isOpenSearch = tickets.some((ticket) => !ticket.isFound);
    switch (state) {
        case QuickState.Asking:
            return isListedNow ? QuickState.Searching : since > answerSeconds ? QuickState.Failed : state;
        case QuickState.Stopping:
            if (left === null) return QuickState.Open;
            return since > stopSeconds ? (isListedNow ? QuickState.Searching : QuickState.Open) : state;
        case QuickState.Searching:
            if (tickets.some((ticket) => ticket.isFound)) return QuickState.Found;
            if (isListedNow) return state;
            //  Off the list with no end said: its match took it.
            if (isListed) return QuickState.Found;
            return since > answerSeconds ? QuickState.Failed : state;
        case QuickState.Found:
            //  A match nobody reached gives the search back.
            if (since <= foundSeconds) return state;
            return isOpenSearch ? QuickState.Searching : QuickState.Failed;
        default:
            //  A search this lobby did not press, or that came back to it.
            return isOpenSearch ? QuickState.Searching : state === QuickState.Failed ? state : QuickState.Open;
    }
}

/** Who the lobby's search took, while it runs: a friend who came after the
 *  press is not left behind with it. */
const searchers = new WeakMap<World, ReadonlySet<PlayerId>>();

/** In the lobby: one press takes everybody to a storm with whoever comes. */
function runLobby(step: AuthoritativeStep) {
    const round = findRound(step.world);
    const record = round?.get(RoundTrait);
    if (!round || !record) return;
    const now = readGameSeconds(step);
    const people = readPeople(step).filter((player) => !isHeld(player));
    const was = record.quick as QuickState;
    let state = was;
    let isListed = record.isListed;
    if (!isQueueServiceConfigured(step)) state = QuickState.None;
    else {
        const tickets = readSearch(step).map((ticket) => ({ isFound: ticket.matchId !== null || isTicketMatchFound(step, ticket) }));
        const last = <T,>(records: readonly { record: T }[]) => records.at(-1)?.record;
        const left = last(readEvents(step, QueueLeftEvent));
        state = decideSearch({
            state: was === QuickState.None ? QuickState.Open : was,
            isListed,
            tickets,
            joined: last(readEvents(step, QueueJoinedEvent))?.reason,
            found: readEvents(step, MatchFoundEvent).length > 0,
            ended: last(readEvents(step, TicketEndedEvent))?.reason,
            left: left ? (left.refused.find(({ reason }) => reason !== QueueLeaveRefusal.NotQueued)?.reason ?? null) : undefined,
            isGone: !people.some((player) => searchers.get(step.world)?.has(readPlayerId(player)) ?? true),
            since: now - record.quickAt,
        });
        isListed = isQueued(state) && (isListed || tickets.length > 0);
        if (!isQueued(state)) searchers.delete(step.world);
    }

    const maker = readMaker(step);
    let searchedAt = record.searchedAt;
    for (const command of readCommands(step, quickMatch.commands.search)) {
        if (state === QuickState.None) command.refuse("not-here");
        else if (record.line === Line.Off) command.refuse("round-running");
        else if (maker >= 0 && readSeat(step, command.player) !== maker) command.refuse("not-the-maker");
        else {
            //  A second press finds the search under way, and changes nothing.
            if (!isQueued(state)) {
                joinQueue(step, people, room.queues!.quick);
                searchers.set(step.world, new Set(people.map(readPlayerId)));
                state = QuickState.Asking;
                isListed = false;
                searchedAt = now;
            }
            command.accept();
        }
    }
    for (const command of readCommands(step, quickMatch.commands.cancel)) {
        if (maker >= 0 && readSeat(step, command.player) !== maker) command.refuse("not-the-maker");
        else {
            if (state === QuickState.Asking || state === QuickState.Searching) {
                leaveQueue(step, people);
                state = QuickState.Stopping;
            }
            command.accept();
        }
    }
    for (const command of [...readCommands(step, quickMatch.commands.goBack), ...readCommands(step, quickMatch.commands.again)]) command.refuse("not-here");
    setTrait(step, round, RoundTrait, { isQuick: false, quick: state, isListed, searchedAt, ...(state === was ? {} : { quickAt: now }) });
}

/** An answer of the platform's that never came, and a move that never did. */
const answerSeconds = 30;
const moveSeconds = 20;
const stopSeconds = 8;
/** The platform gives a match's players 60 seconds to be reached. */
const foundSeconds = 75;

/** In the storm it led to: from the final board each group goes for another
 *  match or back to its lobby, and nobody is left behind. */
function runStorm(step: AuthoritativeStep) {
    const round = findRound(step.world);
    if (!round) return;
    setTrait(step, round, RoundTrait, { isQuick: true, quick: QuickState.None });
    const now = readGameSeconds(step);
    const { phase, phaseAt } = round.get(RoundTrait)!;
    fillStorm(step, readPeople(step).length);
    const isOver = phase === RoundPhase.Over;
    const carOf = (player: PlayerEntity) => readControlled(step.world, player, StandingTrait)[0];
    const read = (player: PlayerEntity) => (carOf(player)?.get(StandingTrait)?.after ?? After.None) as After;
    const mark = (players: readonly PlayerEntity[], after: After) => {
        for (const player of players) {
            const car = carOf(player);
            if (car && read(player) !== after) setTrait(step, car, StandingTrait, { after, afterAt: now });
        }
    };
    const here = readPeople(step).filter((player) => !isHeld(player));
    const named = (ids: readonly string[]) => here.filter((player) => ids.includes(readPlayerId(player)));
    const isFree = (player: PlayerEntity) => read(player) === After.None || read(player) === After.Refused;
    const sendHome = (players: readonly PlayerEntity[]) => {
        if (players.length === 0) return;
        returnPlayers(step, players);
        mark(players, After.Home);
    };

    //  What the platform said of each search.
    for (const { record } of readEvents(step, QueueJoinedEvent)) if (record.reason !== null) mark(named(record.playerIds).filter((player) => read(player) === After.Asking), After.None);
    for (const { record } of readEvents(step, TicketEndedEvent)) mark(named(record.playerIds).filter((player) => read(player) === After.Searching), After.None);
    for (const { record } of readEvents(step, MatchFoundEvent)) mark(named(record.playerIds).filter((player) => read(player) !== After.Home), After.Found);
    for (const { record } of readEvents(step, PlayersReturnedEvent))
        mark(named(record.refused.map(({ playerId }) => playerId)).filter((player) => read(player) === After.Home), After.Refused);
    const searching = new Set<string>(readSearch(step).flatMap(({ playerIds, waitingPlayerIds }) => [...playerIds, ...waitingPlayerIds]));
    for (const player of here) {
        const after = read(player);
        const since = now - (carOf(player)?.get(StandingTrait)?.afterAt ?? now);
        const hasTicket = searching.has(readPlayerId(player));
        if (after === After.Asking && hasTicket) mark([player], After.Searching);
        else if (after === After.Searching && !hasTicket) mark([player], After.Found);
        else if (after === After.Asking && since > answerSeconds) mark([player], After.None);
        else if (after === After.Found && since > moveSeconds) mark([player], After.None);
        else if (after === After.Home && since > moveSeconds) mark([player], After.Refused);
    }

    for (const command of readCommands(step, quickMatch.commands.again)) {
        const group = readGroup(step, command.player).filter((player) => !isHeld(player) && isFree(player));
        if (!isOver) command.refuse("round-running");
        else {
            if (isFree(command.player)) {
                joinQueue(step, group, room.queues!.quick);
                mark(group, After.Asking);
            }
            command.accept();
        }
    }
    for (const command of readCommands(step, quickMatch.commands.goBack)) {
        const group = readGroup(step, command.player).filter((player) => !isHeld(player));
        if (!isOver) command.refuse("round-running");
        else {
            const looking = group.filter((player) => read(player) === After.Asking || read(player) === After.Searching);
            if (looking.length > 0) leaveQueue(step, looking);
            sendHome([...looking, ...group.filter(isFree)]);
            command.accept();
        }
    }
    for (const command of [...readCommands(step, quickMatch.commands.search), ...readCommands(step, quickMatch.commands.cancel)])
        command.refuse("not-here");
    if (isOver && now - phaseAt >= overSeconds) sendHome(here.filter((player) => read(player) === After.None));
}

const refusals = ["not-here", "not-the-maker", "round-running"] as const;

/** Quick play: out of the lobby into a storm that starts by itself. */
export const quickMatch = definePlugin(() => ({
    name: "quick-match",
    commands: {
        search: defineCommand({}, { refusals }),
        cancel: defineCommand({}, { refusals }),
        goBack: defineCommand({}, { refusals }),
        again: defineCommand({}, { refusals }),
    },
    systems: [
        defineSystem({
            name: "run",
            phase: Phase.Rules,
            answers: ["search", "cancel", "goBack", "again"],
            run: (step) => (isRoomKind(step.world, quick) ? runStorm(step) : runLobby(step)),
        }),
    ],
}));
