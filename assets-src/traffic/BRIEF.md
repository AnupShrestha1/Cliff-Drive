# Traffic and animals for the Indian cliff-road tipper game

You already built the hero truck in `../truck` (read `../truck/build_truck.py` and `../truck/paint.py`; reuse its helpers and painting style, do not modify that folder).
Now build everything the player meets on the road. They are seen from 1-3 m away while squeezing past, so they must hold up close, in the same slightly worn, hand-painted, sunlit Indian highway look.
Write only inside this folder. No downloads, no internet. Blender: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe --background --factory-startup --python-exit-code 1 --python <script>`.

## Output
- `traffic.glb` (metres, +Y up glTF; model faces Blender -Y so glTF forward is +Z; origin on the ground at the centre of the footprint). At most 2.5 MB. One shared texture atlas, 2048x1024 or 2048x2048 JPEG, quality ~82.
- `build_traffic.py`, `paint_traffic.py`, `layout.json` (atlas regions in pixels: name -> [x,y,w,h]) and `renders/*.png` (one front three-quarter and one rear three-quarter per vehicle, one of the goat, 960x540).
- `codex-report.md`: short, with triangle counts and sizes.

## Objects (exact node names, each a direct child of the scene root, each one joined mesh unless noted)
Full outer size is width x height x length in metres. Stay within 4 cm of it, wheels included, except mirrors may stick out 12 cm.
1. `Bus`: 2.50 x 3.00 x 9.20. Old Indian hill bus: rounded front, split windscreen with a painted visor, open sliding windows with horizontal safety bars, roof luggage rack with tied bundles and tarpaulin, rear ladder, painted stripes along the side. Front board reads `HILL EXPRESS`, back reads `HORN PLEASE`. 7-10k triangles.
2. `Tanker`: 2.44 x 2.80 x 8.20. Water tanker: elliptical tank with ribs, walkway and hatch, old cab with visor and grille, 6 wheels. Tank side reads `WATER TANKER`, back reads `KEEP DISTANCE`. 6-9k triangles.
3. `Auto`: 1.36 x 1.70 x 2.70. Three-wheeled auto rickshaw, black-yellow, canvas hood, open sides, handlebar, seats. 4-6k triangles.
4. `Jeep`: 1.72 x 1.80 x 4.00. Old open-sided utility jeep with canvas top, spare wheel at the back, round headlights, generic grille (no brand grille pattern). 5-7k triangles.
5. `Goat`: about 1.05 m long, 0.85 m tall at the head, brown-white patches, small curved horns, beard, ears, short tail. Smooth-shaded, 1.2-2k triangles. Children: `Goat_Leg_FL`, `Goat_Leg_FR`, `Goat_Leg_BL`, `Goat_Leg_BR` with their origins at the hip/shoulder joint (they swing about local X), and `Goat_Head` with its origin at the base of the neck (nods about local X).
6. `Barrel`: dented 200 l oil drum painted red and white, 0.58 m wide, 0.88 tall. under 500 triangles.
7. `Excavator`: yellow tracked excavator seen at the quarry loading area, about 2.9 x 3.1 x 7.5 with the arm folded forward and down, dirty bucket. Generic, no brand. 5-8k triangles.
8. `Hut`: small roadside tea stall, 3.0 x 2.6 x 2.4: corrugated tin roof, plank walls, counter with kettle and glasses, a bench, a painted board reading `CHAI`. The open counter side faces +Z in glTF. 3-5k triangles.

## Materials (exact names; keep to these)
`Paint` (body colours that the game recolours: Bus, Tanker cab, Jeep; its atlas areas must be flat painted panels WITHOUT lettering), `Art` (lettering, stripes, everything else textured), `Dark` (rubber, underbody), `Metal`, `Glass` (blended alpha 0.35, dark blue-green), `Lamp`, `Fur`.
Every material uses the same atlas, except Glass which has no texture. In `layout.json` list all areas used by `Paint` under names starting with `paint_`.

## Rules
- No real brands, no real people, no religious or political imagery, no flags.
- Bake dirt, edge wear and panel shading into the atlas; add soft contact darkness under wheel arches and roof edges through the texture, not lights.
- No loose or z-fighting faces, no missing backs: the player can see every side and the roof.
- Look at your own renders and fix what looks wrong. Two or three review rounds, then stop. Aim to finish in about 20 minutes.
