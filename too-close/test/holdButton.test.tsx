import { Button } from "@spawnite/engine";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useHoldButton } from "../src/hud/byFinger";

const said: string[] = [];
vi.mock("@spawnite/engine", async (original) => ({ ...(await original<object>()), setInput: (_: unknown, isDown: boolean) => void said.push(isDown ? "down" : "up") }));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function Horn() {
    const { around, onPress } = useHoldButton({} as never);
    return (
        <span {...around}>
            <Button onPress={onPress}>Horn</Button>
        </span>
    );
}

it("hears a mouse that lifts beside the button, and the next press after it", () => {
    //  What a browser does with a pointer that is captured: its lift goes to who holds it.
    let holder: Element | undefined;
    HTMLElement.prototype.setPointerCapture = function () {
        holder = this;
    };
    const { getByRole } = render(<Horn />);
    const button = getByRole("button");
    const pass = (milliseconds: number) => act(() => void vi.advanceTimersByTime(milliseconds));
    fireEvent.pointerDown(button, { pointerId: 1 });
    pass(400);
    expect(said).toEqual(["down"]);
    fireEvent.pointerUp(holder ?? document.body, { pointerId: 1 });
    pass(400);
    expect(said).toEqual(["down", "up"]);
    fireEvent.pointerDown(button, { pointerId: 1 });
    expect(said).toEqual(["down", "up", "down"]);
});
