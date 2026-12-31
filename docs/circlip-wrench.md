# Circlip wrench

A flat multitool for taking apart locks you own: it removes and refits the clip that holds the plug, then holds the plug upright while you change pins. 127 × 22 × 0.8 mm, one piece, no bends. Files are in `generated/lock-tools/`, written by `build/generate_circlip_wrench.py`.

The layout follows the Sparrows Gut Wrench, designed by Lock Noob ([video](https://www.youtube.com/watch?v=lyZrK4E7qDU)). The maker's logo is left out; a Ø5 lanyard hole takes its place. This is not a Sparrows product.

## Sizes

No maker's drawing was found. The outline was measured from the video's title photo and scaled to a length of 127 mm (5 in), which is an assumption. The openings follow someone's pencil traces of the real tool, each marked with an approximate (~) size: large hook 15.6, medium hook 10.8, small hook 9.5, scoop 17.5, small stand 10.8 and large stand 13 mm. The photo-scaled openings were within 0.5 mm of those, except the medium hook (11.6), so the 127 mm length looks right. The large stand stays at 13.5 mm so that a 13 mm plug drops in. **Test a copy in card or 1 mm plastic on your own locks before cutting steel**.

| Feature | Size, mm | Option | For |
|---|---|---|---|
| Large hook, claw and serrated heel | 15.6 opening | `--hook-large` | Clips on euro and rim cylinders |
| Medium hook | 10.8 opening | `--hook-medium` | Smaller clips |
| Small hook | 9.5 opening | `--hook-small` | Padlock clips |
| Serrated scoop | Ø17.5 (body 17.3 + 0.2) | `--body` | Pushing a clip back on |
| Large plug stand | Ø13.5 (plug 13 + 0.5) | `--plug-large`, `--clearance` | Euro, Yale, Schlage and Kwikset plugs |
| Small plug stand | Ø10.8 (plug 10.3 + 0.5) | `--plug-small`, `--clearance` | Padlock plugs |
| Keyway tab in each stand | 1.5 × 1.5 | `--tab` | Stops the plug rolling |
| Serrations | 0.7 pitch, 0.25 deep | `--serration` | Grip on the clip |

Measure your plugs with calipers and pass the real diameters. The script stops if a size leaves less than 1.2 mm of steel round a hole.

## Steel

- **Thickness: 0.8 mm.** The video gives about 0.8 mm (the captions are garbled) and says anything thicker will not go between the cam and the body of a euro cylinder.
- **Hard spring steel:** full-hard 301 stainless (1.4310), or hardened and tempered carbon spring steel (CS95 / 1.1274).
- **Not 304.** The designer's 304 prototypes bent.
- It is too wide for a hacksaw blade.

## Cutting and finishing

1. Cut on a fibre laser, or send the DXF to a laser-cutting service. A CO2 laser only makes the card or plastic test copy.
2. The file has no kerf offset. Cut on the line and holes grow by about one kerf width (roughly 0.1 mm on a fibre laser); with outside/inside compensation they come out at the sizes above.
3. Cut the holes before the outline. If the serrations burn, use `--serration 0`.
4. Deburr both faces, and round the long edges you hold. Keep the step and claw corners sharp: they catch the clip end.
5. Do not heat hard steel until it changes colour when grinding; it goes soft there.

## Use

Wear eye protection: clips fly off. Work inside a clear bag or cup a hand over the clip.

- **Remove:** slide the hook that fits between the cam and body, catch one end of the clip on the claw or step, and push or lever it off.
- **Refit:** start the open ends of the clip in the groove, then push its back with the serrated scoop.
- **Hold a plug:** stand it in the hole with its keyway over the tab.

Untested prototype: not yet cut in steel or tried on a lock.
