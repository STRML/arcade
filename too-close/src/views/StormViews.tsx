import { useFrame, useThree } from "@react-three/fiber";
import { useLoading, useWorld } from "@spawnite/engine";
import { useEffect, useMemo, useRef } from "react";
import {
    DirectionalLight,
    Group,
    HemisphereLight,
    Object3D,
    PCFSoftShadowMap,
    type PerspectiveCamera,
    type WebGPURenderer,
} from "three/webgpu";
import { setAir } from "./air";
import { stepChase } from "./camera/chase";
import { sight } from "./sight";
import { softShadow } from "./car/softShadow";
import { forFilm } from "./film";
import { filmShadow } from "./filmShadow";
import { createCars } from "./car/carsView";
import { setMirror } from "./car/mirror";
import { createLand } from "./land/landView";
import { stepCarEffects } from "./effects/carEffects";
import { puffs, setPuffShare, sparks } from "./effects/particles";
import { createDebris } from "./land/debris";
import { createProps } from "./land/propsView";
import { createClods } from "./land/dirt";
import { createGrass } from "./land/grassView";
import { paintScar } from "./land/scar";
import { paintTracks } from "./land/tracks";
import { stepRing } from "./storm/ring";
import { stepScan } from "./storm/scan";
import "./devPilot";
import { shown, stepShown } from "./scene";
import { atmosphere } from "./sky";
import { arc, stepLightning } from "./storm/lightning";
import { createChaseSound } from "./sound/chaseSound";
import { setStormDetail, stormUniforms } from "./storm/atmosphere";
import { drawing } from "./level";
import { useLevel } from "./useLevel";
import { stepWarm } from "./warm";
import { createStorm, setSoftness } from "./storm/stormView";
import { stepFootTear } from "./effects/footTear";

function buildScene(isBare: boolean) {
    const root = new Group();
    const land = createLand(isBare);
    const cars = createCars(isBare);
    const grass = createGrass(isBare);
    const clods = isBare ? undefined : createClods();
    const debris = createDebris();
    const props = createProps(debris, isBare);
    const storm = createStorm(isBare);
    const sun = new DirectionalLight("#ffcb90", 4.6);
    sun.castShadow = !isBare;
    sun.shadow.mapSize.set(2048, 2048);
    const { camera } = sun.shadow;
    //  Metres from my car to which things throw a shadow.
    const reach = forFilm(140, 62);
    camera.left = camera.bottom = -reach;
    camera.right = camera.top = reach;
    camera.near = 1;
    camera.far = 420;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    //  A low sun's shadow has no hard rim.
    sun.shadow.radius = 4;
    (sun.shadow as unknown as { filterNode: unknown }).filterNode = forFilm(filmShadow, softShadow);
    sun.target = new Object3D();
    const sky = new HemisphereLight("#8a9ed0", "#3b3836", 2.9);
    root.add(props.object, ...debris.objects, puffs.mesh, sparks.mesh);
    if (import.meta.env?.DEV)
        Object.assign(window, { costDev: { props: [props.object], debris: debris.objects, puffs: [puffs.mesh], sparks: [sparks.mesh], land: [land.object], grass: grass.objects, clods: clods ? [clods.object] : [], cars: [cars.object], storm: [storm.object], sun, skips: { sky: false } } });
    root.add(land.object, ...grass.objects, ...(clods ? [clods.object] : []), cars.object, storm.object, sun, sun.target, sky, arc);
    return { debris, sky, root, land, grass, clods, props, cars, storm, sun };
}

/** Everything the page draws of the chase, stepped once a frame in one
 *  order: the cars and the storm at one clock, the camera on them, then the
 *  sky's picture for that camera. */
export function StormViews() {
    const world = useWorld();
    const { gl, camera, size } = useThree();
    const drawn = useLevel();
    const { isBare } = drawn;
    const scene = useMemo(() => buildScene(isBare), [isBare]);
    useEffect(() => {
        setStormDetail(drawn.storm);
        drawing.isBare = drawn.isBare;
        atmosphere.setBare(drawn.isBare);
        setMirror(drawn.isBare);
        setAir(drawn.view);
        setPuffShare(drawn.isBare ? 0.4 : 1);
        scene.grass.setShare(drawn.plants);
        scene.cars.setLevel(drawn.cars);
        scene.props.setLevel(drawn.whole, drawn.bits, drawn.view);
        scene.debris.setShare(drawn.bits);
        scene.land.setFine(drawn.hasFineGround);
        scene.clods?.setShare(drawn.clods);
        const { shadow } = scene.sun;
        if (shadow.mapSize.x === drawn.sunMap) return;
        shadow.mapSize.set(drawn.sunMap, drawn.sunMap);
        //  Three makes the map again at its new size.
        shadow.map?.setSize(drawn.sunMap, drawn.sunMap);
    }, [drawn, scene]);
    const soundRef = useRef<ReturnType<typeof createChaseSound>>(undefined);
    useEffect(() => {
        void PCFSoftShadowMap;
        soundRef.current = createChaseSound();
        return () => {
            soundRef.current?.dispose();
            soundRef.current = undefined;
            scene.land.dispose();
            scene.cars.dispose();
        };
    }, [scene]);
    useFrame((_, delta) => {
        const view = camera as PerspectiveCamera;
        sight.camera = view;
        stepShown(world, delta);
        stepWarm(useLoading.getState().shadersCompiled);
        stepChase(view, shown.delta);
        paintScar(shown.seed, Math.max(0, shown.stormClock));
        scene.cars.update();
        scene.props.update();
        stepFootTear(scene.debris);
        stepCarEffects();
        soundRef.current?.step();
        scene.storm.update(view);
        scene.land.update(view);
        scene.grass.update(view);
        scene.clods?.update(view);
        paintTracks();
        stepRing();
        stepScan();
        stepLightning(scene.sky, 3.5);
        const { sun } = scene;
        const middle = shown.mine?.position ?? view.position;
        sun.target.position.copy(middle);
        sun.position.copy(middle).addScaledVector(stormUniforms.sun.value, 200);
        const ratio = Math.min(gl.getPixelRatio(), drawn.skyRatio);
        atmosphere.setSize(size.width * ratio * drawn.sky, size.height * ratio * drawn.sky);
        setSoftness((ratio / gl.getPixelRatio()) * drawn.sky, drawn.isCoarse);
        if (!(window as unknown as { costDev?: { skips: { sky: boolean } } }).costDev?.skips.sky) atmosphere.draw(gl as unknown as WebGPURenderer, view);
    });
    return <primitive object={scene.root} />;
}
