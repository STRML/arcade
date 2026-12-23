# Too Close

Everyone chases the same tornado. The closer you are, the faster you score, and the closest car scores most. Get too close and the storm throws you. So does a rival who slams you in.

Quick play puts you straight into a storm that is already running, if one has a minute or more left. Computer drivers fill a storm to eight cars and give up their places as people join, up to twelve people.

Friends share one room, and a private match can start without computer drivers. It plays on computers, tablets and phones.

## Run it

You need Node 24 or later, and a desktop browser with a graphics card.

```sh
npm install
npm run dev
```

Open the address it prints. A second browser tab is a second car in the same storm.

## Publish your own

Delete the `"game"` line under `"spawnite"` in `package.json`, since it names this game, and give yours its own name under `"store"`. Then:

```sh
npx spawnite login
npx spawnite publish
```

It prints a link your friends can open. The game is unlisted until you put it on the store.

## Play

- **W A S D:** drive
- **Q** and **E:** slam left and right
- **Space:** slide
- **Shift:** boost, and break free of the storm
- **H:** horn

On a touch screen the car drives by itself: steer with your left thumb and press the buttons on the right.

## How the tornado is drawn

The sky, the cloud ceiling and the funnel are drawn together by one ray-marching shader, written in TSL for WebGPU. Its picture is smaller than the screen: on Medium, 0.36 of the screen's width and height, with up to 40 steps through the funnel and 15 through the cloud.

- **Shape:** the funnel is an axis that leans and a radius that changes with height. Its density is two shells of streaks that climb as they turn, with a collar of torn earth and a skirt of dust at the foot.
- **Noise:** every cloud and streak reads one tiling 64 x 64 x 64 noise texture, made in code when the game loads.
- **Light:** the side toward the low sun is warm and the far side falls into shade. The closest car's paint colors the funnel too.
- **History:** each frame keeps part of the last one, found where the funnel's own turn and movement had put it. That hides the small number of steps.
- **Depth:** the funnel has its own depth in the scene, so a barn in front hides it and a barn inside it fades. Fine streaks are added at full resolution on its face.
- **Debris:** boards, tin, posts, straw and clods are instanced meshes. The vertex shader carries each piece from where it stood, along its throw, and then down to the ground or up around the funnel.
- **Ground ring:** the ring has no mesh. The shaders of the ground and the grass draw its strokes, in the paint of the closest car.

To read the code, start with these files:

| What | File |
| --- | --- |
| The funnel and the clouds | [`src/views/storm/atmosphere.ts`](src/views/storm/atmosphere.ts) |
| The noise | [`src/views/storm/noise.ts`](src/views/storm/noise.ts) |
| The funnel in the scene, its depth and fine streaks | [`src/views/storm/stormView.ts`](src/views/storm/stormView.ts) |
| The debris | [`src/views/land/debris.ts`](src/views/land/debris.ts) and [`src/views/land/flight.ts`](src/views/land/flight.ts) |
| The ground ring | [`src/views/storm/ring.ts`](src/views/storm/ring.ts), read by [`src/views/land/landView.ts`](src/views/land/landView.ts) |
| The steps and sizes for each graphics level | [`src/views/level.ts`](src/views/level.ts) |

## Performance

A full round with eight cars runs at about 58 FPS on Medium at 1920 x 1080 on a GeForce RTX 2070, measured on version 6 with WebGL 2 in headless Chromium. The whole game is about a 14 MB download, and a round starts in under a tenth of a second once you press Start.

## Where things are

- `src/car/`: how a car drives, slams and is thrown
- `src/storm/`: the storm's path
- `src/round/`: who is closest and what each second pays
- `src/bots/`: the computer drivers
- `src/world/`: the land, its fields and what stands on it
- `src/views/`: everything you see, with the storm in `src/views/storm/`
- `test/`: `npm run test` runs them all

The car models are shaped by the Python scripts in `src/views/car/model/`, which need Python with NumPy.

## What is open and what is not

- **The game's code** is open, under the MIT No Attribution License in [LICENSE](LICENSE). Take any part of it, the tornado included.
- **The engine is not open source.** The game runs on Spawnite's engine, `@spawnite/engine`, a published npm package with [its own license](https://spawnite.com/license/1.0). It is free to use, and it draws with three.js.
- **A public copy goes through Spawnite.** You can run and change your copy on your own machine. To make it a public game, you publish it on Spawnite, as [Publish your own](#publish-your-own) says.
- **The art and the sounds** keep their own licenses. The nearest `catalog.json` has a row for each: made for this game, free on Spawnite, or CC0 from Poly Haven and Freesound.
