import { DeviceClass, Game, QualityLevel, Scene } from "@spawnite/engine";
import { game } from "../game";
import { Play } from "../scenes/Play";
import { isFilm } from "../views/film";
import { leastShare, pickStart, readDots, readHeld, readRatio, rungs } from "../views/level";

const query = new URLSearchParams(location.search);
const wantsTools = query.has("tools");
//  A recording holds its size, whatever it costs.
const isSteady = query.has("steady");
const isTouch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
/** A computer draws every dot of its screen at every level, and the levels save
 *  elsewhere. A phone's screen has far more dots than its card can fill. */
const most = (phone: number) => (isTouch ? phone : 4);

/** A phone's picture is sized by its lines: its page's pixels are few and its dots many. */
const short = Math.min(window.innerWidth, window.innerHeight);

export const app = (
    <Game
        game={game}
        defaultVolumes={isFilm ? undefined : { voiceVolume: 150 }}
        quality={{
            levels: {
                [QualityLevel.Minimum]: { pixelRatio: most(readRatio(QualityLevel.Minimum, short)), multisampling: 0 },
                [QualityLevel.Low]: { pixelRatio: most(readRatio(QualityLevel.Low, short)) },
                [QualityLevel.Medium]: { pixelRatio: most(readRatio(QualityLevel.Medium, short)) },
                //  A film is High to the engine, with twice its samples.
                [QualityLevel.High]: { pixelRatio: most(2), ...(isFilm ? { multisampling: 4 } : {}) },
            },
            //  Automatic begins where this machine was last found to keep up, else
            //  by how many dots its screen has. A phone begins on the plainest.
            start: ({ deviceClass }) => {
                if (isFilm) return QualityLevel.High;
                const hasCard = deviceClass === DeviceClass.GraphicsCard || deviceClass === DeviceClass.GraphicsCardLargeScreen;
                return rungs[readHeld() ?? -1] ?? (deviceClass === DeviceClass.Touch ? QualityLevel.Minimum : hasCard || deviceClass === DeviceClass.Computer ? rungs[pickStart(readDots(), hasCard)] : undefined);
            },
            //  The levels above already say how many dots are drawn.
            startPixelRatio: { [DeviceClass.Computer]: Infinity, [DeviceClass.Touch]: Infinity },
            dynamicResolution: { enabled: isTouch && !isSteady && !isFilm, minimumScale: leastShare },
        }}
        devtools={wantsTools ? () => import("./devtools") : undefined}
    >
        <Scene name="play" component={Play} />
    </Game>
);
