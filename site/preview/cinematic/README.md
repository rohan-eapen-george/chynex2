# Cinematic integration preview

Open `/preview/cinematic/` with the existing site server. Scroll normally or select **Watch the sequence** for a 52-second guided pass. The five scene buttons allow direct navigation. Wheel, touch, keyboard, or Pause interrupts playback. Reduced-motion preferences use static chapter poses instead of continuous movement.

This is a separate local presentation preview; the homepage, research page, original tendon inspector, print STLs, and fitted geometry are unchanged.

Anime.js 4.3.6 (local MIT-licensed bundle) coordinates a reversible timeline of camera movement, shell visibility, exploded offsets, and muscle input. The model adapter reuses the existing Three.js library, exported geometry, TSA mechanism, ghost skin, routes, and corrected curl planes. Exploded offsets are visual presentation offsets and are not assembly instructions.

Scenes: ghost hand, internal reveal, separated hand/rail/motor hub with one lifted index joint cap, isolated index FDP actuator followed by its tendon, and a complete assembly view at rest followed by simultaneous coordinated curl and camera approach. The final scene has a **See it move** control that replays this ending.

Verification: `node assembly-review/verify_cinematic.mjs` from the project root checks the actual timeline/model at forward and reverse sample positions, including finite cable vertices and part transforms, 11 drives, retained ghost restoration, and numerical slider motion. Visual review covers the narrow in-app viewport and desktop framing. The existing full-resolution display meshes are retained for this local preview; production integration should ship optimized display derivatives.

Public-facing copy intentionally does not name or explain the actuator technology. The complete assembly contains the original hand, rail, motor hub and drive mechanisms only.

The original blue-grey bones, warm gold caps, colored tendons and translucent ghost envelope are restored, using the original full-resolution assembly and ghost assets. The experimental metallic finish and reduced-detail display assets are no longer loaded. On-demand rendering, reusable tendon buffers and skipping hidden tendon updates remain in place. Original print files and articulation are unchanged.
