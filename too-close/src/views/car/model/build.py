"""blender -b --factory-startup -P src/views/car/model/build.py -- [wagon wagon-map wheel grime ...]
Shapes the cars and writes each to src/views/car/model/<name>.bin."""
import os, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import importlib
import kit
from kit import shade, write
from parts import plain_wheel, tyre, steelie
from maps import draw_skin, draw_grime
names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["wagon", "wheel", "grime"]
for name in names:
    t = time.time(); print(name)
    if name == "wheel": t0, r0 = tyre(), steelie(); far = plain_wheel(); shade([t0, r0], .2); shade([far], .2); write(f"{here}/wheel.bin", {"wheel": t0.extend(r0), "far": far}, {})
    elif name == "grime":
        #  Kept as a webp that loses nothing: an eighth less to fetch than the PNG.
        draw_grime(f"{here}/grime.png"); subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{here}/grime.png", "-c:v", "libwebp", "-lossless", "1", f"{here}/grime.webp"], check=True); os.remove(f"{here}/grime.png")
    elif name.endswith("-map"): draw_skin(f"{here}/{name[:-4]}.png", importlib.import_module(name[:-4]))
    else:
        made = importlib.import_module(name); meshes, extra = made.build(); kit.detail[0] = .5; meshes["far"] = made.build()[0]["parts"]; kit.detail[0] = 1.0; print("  shaped", round(time.time() - t, 1)); shade([meshes["skin"], meshes["parts"], meshes["inner"]]); shade([meshes["skin"], meshes["far"]], rays=16); write(f"{here}/{name}.bin", meshes, extra)
    print(name, round(time.time() - t, 1), "s")
