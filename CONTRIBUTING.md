# Contributing

Start with the README and run tests, typecheck and build before proposing a change.
Keep providers separate from slide rendering; never commit credentials or personal data.
Label fixtures clearly. New slides should work at 800 × 600, in grayscale, without
depending on animations, network-loaded fonts, or browser-only layout features.

Hardware changes must be opt-in, reversible and documented with the exact model,
firmware and recovery procedure. Do not assume commands tested on a Paperwhite work
on a Kindle Touch. Include screenshots and device test results when available.

Contributions are licensed under the project's MIT license.
All slides use landscape orientation: 800 × 600. Device framebuffer rotation must be
verified independently; do not assume image dimensions alone rotate the physical panel.
