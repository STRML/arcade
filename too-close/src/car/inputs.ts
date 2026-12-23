import {
    axisInput,
    buttonInput,
    definePlugin,
    GamepadAxis,
    GamepadButton,
    inputContext,
    pageAction,
} from "@spawnite/engine/core";

/** The driver's keys and buttons, and the context a car's wheel names. */
export const driving = definePlugin(() => ({
    name: "driving",
    inputs: {
        throttle: axisInput(-1, 1, {
            keys: {
                negative: ["KeyS", "ArrowDown"],
                positive: ["KeyW", "ArrowUp"],
            },
            gamepad: {
                negative: [GamepadButton.LeftTrigger],
                positive: [GamepadButton.RightTrigger],
            },
            displayName: "Drive and brake",
        }),
        steer: axisInput(-1, 1, {
            keys: {
                negative: ["KeyA", "ArrowLeft"],
                positive: ["KeyD", "ArrowRight"],
            },
            gamepad: GamepadAxis.LeftStickX,
            displayName: "Steer",
        }),
        boost: buttonInput({
            keys: ["ShiftLeft"],
            gamepad: [GamepadButton.South],
            touch: { label: "Boost" },
            displayName: "Boost",
        }),
        drift: buttonInput({
            keys: ["Space"],
            gamepad: [GamepadButton.West],
            touch: { label: "Slide" },
            displayName: "Drift",
        }),
        slamLeft: buttonInput({
            keys: ["KeyQ"],
            gamepad: [GamepadButton.LeftShoulder],
            displayName: "Slam left",
        }),
        slamRight: buttonInput({
            keys: ["KeyE"],
            gamepad: [GamepadButton.RightShoulder],
            displayName: "Slam right",
        }),
        horn: buttonInput({
            keys: ["KeyH"],
            gamepad: [GamepadButton.North],
            displayName: "Horn",
        }),
    },
    actions: {
        //  A thumb has one slam: the page presses the side a rival is on
        //  (hud/Thumbs.tsx).
        slam: pageAction({ keys: [], touch: { label: "Slam" } }),
        //  After the slam, so it stands at the arc's far end. Not named as the
        //  button it presses: one name is one hold.
        honk: pageAction({ keys: [], touch: { label: "Horn" } }),
    },
    contexts: {
        car: inputContext({
            priority: 10,
            inputs: [
                "throttle",
                "steer",
                "boost",
                "drift",
                "slamLeft",
                "slamRight",
                "horn",
            ],
        }),
    },
}));
