# Too Close

Everyone chases the same tornado. The closer you are, the faster you score, and the closest car scores most. Get too close and the storm throws you. So does a rival who slams you in.

Up to 12 people share a room. Computer drivers fill it to eight cars and leave as people join. A private match can start without them.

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

## Where things are

- `src/car/`: how a car drives, slams and is thrown
- `src/storm/`: the storm's path
- `src/round/`: who is closest and what each second pays
- `src/bots/`: the computer drivers
- `src/world/`: the land, its fields and what stands on it
- `src/views/`: everything you see, with the storm in `src/views/storm/`
- `test/`: `npm run test` runs them all

The car models are shaped by the Python scripts in `src/views/car/model/`, which need Python with NumPy.

## License

The code is under the MIT No Attribution License, as [LICENSE](LICENSE) says. Each asset keeps the license its row in the nearest `catalog.json` names: made for this game, free on Spawnite, or CC0 from Poly Haven and Freesound. The car models and the store picture were made for this game.
