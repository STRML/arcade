import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KeepAwake } from "../src/hud/KeepAwake";
import { HoldWide } from "../src/hud/HoldWide";

const lock = vi.fn(async (_: string) => {});
const fill = vi.hoisted(() => ({ isFullscreen: false }));
vi.mock("@spawnite/engine", async (load) => ({ ...(await load<object>()), useFullscreen: () => fill }));

beforeEach(() => {
    fill.isFullscreen = false;
    lock.mockClear();
    vi.stubGlobal("screen", { orientation: { lock } });
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("holds a phone's picture wide once the game fills the screen, and not before", () => {
    const { rerender } = render(<HoldWide isTouch />);
    expect(lock).not.toHaveBeenCalled();
    fill.isFullscreen = true;
    rerender(<HoldWide isTouch />);
    expect(lock).toHaveBeenCalledExactlyOnceWith("landscape");
});

it("plays on where the browser refuses the hold or has none", async () => {
    fill.isFullscreen = true;
    lock.mockRejectedValueOnce(new Error("refused"));
    render(<HoldWide isTouch />);
    await Promise.resolve();
    vi.stubGlobal("screen", { orientation: {} });
    render(<HoldWide isTouch />);
    vi.stubGlobal("screen", {});
    render(<HoldWide isTouch />);
});

it("asks nothing of a computer", () => {
    fill.isFullscreen = true;
    render(<HoldWide isTouch={false} />);
    expect(lock).not.toHaveBeenCalled();
});

it("holds the screen lit in a round, and again after the page was hidden", async () => {
    const locks: { released: boolean; release: () => Promise<void> }[] = [];
    const request = vi.fn(async () => {
        const lock = { released: false, release: async () => void (lock.released = true) };
        locks.push(lock);
        return lock;
    });
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
    const { rerender } = render(<KeepAwake isDriving={false} />);
    expect(request).not.toHaveBeenCalled();
    await act(async () => rerender(<KeepAwake isDriving />));
    expect(request).toHaveBeenCalledTimes(1);
    //  The browser lets go of it by itself when the page is hidden.
    if (locks[0]) locks[0].released = true;
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => rerender(<KeepAwake isDriving={false} />));
    expect(locks[1]?.released).toBe(true);
    Reflect.deleteProperty(navigator, "wakeLock");
});

it("goes on where the page may not hold the screen", async () => {
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => Promise.reject(new DOMException("no", "NotAllowedError")) } });
    await act(async () => void render(<KeepAwake isDriving />));
    Reflect.deleteProperty(navigator, "wakeLock");
});
