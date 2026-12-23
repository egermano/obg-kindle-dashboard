# BlockFrame / e-ink adaptation

The user-supplied `FRAME.md` is the visual reference, not a runtime dependency.
This project adapts its video-frame composition to the Kindle Touch's landscape
800 × 600 image rather than scaling a 1920 × 1080 frame down indiscriminately.

## Atoms

- Primary frames: 4px black borders and 8px hard black offset shadows.
- Small framed event rows and label badges: 3px borders, 4px shadows.
- Square corners, no blurred depth, no transitions inside generated images.
- Inter Black (900), uppercase and negative tracking for display.
- Space Grotesk SemiBold (600), uppercase and tracked for labels.
- Noto Sans Bold for mixed-case supporting copy.
- Stripe decoration in every slide's masthead; rotated badges and subtle card tilts.
- White, black and pale grayscale grounds replace candy pastels on monochrome hardware.

## Composition

- Weather: dominant clock plate, inverted weather plate, three forecast blocks.
- Agenda: compact date/status header and six chronological rows per page, with
  source calendar names, inverted all-day labels and per-event overlap counts.
  Long blocks do not consume proportional height; pagination retains all events.
  Emoji decorations are omitted to keep PNG rendering local-font-only.
- Homelab: one host per overview with CPU sparkline, numerical memory and network.
- Storage: four-by-two disk grid, usage rings, paths, capacities and inverted warnings;
  additional pages are generated for hosts with more than eight volumes.
- Usage: adapts to provider count — two wide frames, three compact narrow
  frames, or four compact frames in a 2×2 grid — each with five-hour and weekly
  windows.
- Fixed image size, dedicated header/body/footer heights, no viewport-relative units.
- Keep shadows inside the image and give content enough room independently of decorations.
- All fixture values are explicit demo data, not real provider claims.

## Validation

Inspect the actual `/api/slides/{id}` PNGs, not only the browser frame.
Check long labels, rightmost shadows, the last item and the footer for collisions.
Recheck all four slides after changing typefaces: equal font sizes do not imply equal widths.
Font licenses are stored in `apps/web/public/fonts/`.
