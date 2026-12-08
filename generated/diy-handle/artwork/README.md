# DIY handle artwork inlays

Two-colour artwork for `generated/diy-handle/topshell.3mf` and `bottomshell.3mf`, made by
`build/generate_handle_artwork.py`. Contact sheets: `handle-art-contact-sheet.png` (1-7) and `handle-art-contact-sheet-2.png` (8-14); one preview per design in `previews/`.

Each `handle-art-NN-<design>.3mf` holds both shells, already face-down on the bed. Each shell is one
object with two parts: the shell (filament 1, black) and the artwork (filament 2, white). The art is
0.6 mm deep in the bed face, so it shows on the smooth outer face. Lines and gaps are at least 0.5 mm.

Print (Bambu P2S + AMS): open the 3MF, set your printer and plate, put black in slot 1 and white in
slot 2, slice. A textured plate gives the art a textured finish; the smooth PEI plate gives it a gloss finish.

| File | Top shell / bottom shell |
|---|---|
| `handle-art-01-tuxedo.3mf` | Shirt front, studs and bow tie / pinstripes with a tail vent |
| `handle-art-02-damascus.3mf` | Random-pattern Damascus / ladder Damascus |
| `handle-art-03-topo.3mf` | Topographic map with a summit / valley contours |
| `handle-art-04-pin-tumbler.3mf` | Pin-tumbler cutaway with springs and shear line / cut key |
| `handle-art-05-circuit.3mf` | Circuit traces round a chip / traces and vias |
| `handle-art-06-waves.3mf` | Seigaiha waves / Greek key |
| `handle-art-07-morse-hex.3mf` | "OPEN SESAME" in Morse / honeycomb fading in |
| `handle-art-08-damascus-raindrop-feather.3mf` | Raindrop Damascus / feather Damascus |
| `handle-art-09-damascus-twist-mokume.3mf` | Twist Damascus / mokume-gane |
| `handle-art-10-pick-set.3mf` | Hook, half-diamond, snake and city rake / two L wrenches, twist-flex wrench and padlock |
| `handle-art-11-disc-dimple.3mf` | Disc-detainer discs with gates / dimple key |
| `handle-art-12-schematic-binary.3mf` | Circuit schematic (battery, resistor, LED, capacitor, switch) / "OPEN" in binary |
| `handle-art-13-smd-bga.3mf` | SMD parts, traces and vias / BGA pad field fading in |
| `handle-art-14-circuit-lock.3mf` | Key whose blade is traces / pin stacks with vias |
| `handle-art-combo-02-04-05.3mf` | Designs 02, 04 and 05 on one plate (`--combine 02 04 05`) |
