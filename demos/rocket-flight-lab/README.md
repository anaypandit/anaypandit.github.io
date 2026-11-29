# Rocket Flight Lab

Explore **Meridian**, a fictional 21 m two-stage rocket with one engine on each stage. The Flight deck opens 55 m from the rocket. Press Play to watch the illustrated booster return to its Cape Canaveral pad at 1×. The optional unguided experiment calculates where each stage hits the surface.

**[Watch the recovery replay](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&focus=world&camera=booster&met=0&range=75&play=1)** · **[Jump to the recovery boostback burn](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&focus=world&camera=booster&met=156&range=58&rate=1&play=1)** · **[See both pads at illustrated touchdown](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&camera=site&met=452&range=400)** · **[Inspect the booster engine](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&detail=aft)**

![The Flight deck showing Meridian at its launch tower with the Vehicle camera preset selected](preview.png)

## Explore the mission

- The Flight deck starts with the *Vehicle* distance preset and follows the booster after separation. Drag to orbit or use the distance controls to frame both pads, the coast, or the whole Earth. Playback keeps your chosen distance.
- Choose the *Vehicle* tab for the studio inspector. Drag to rotate the rocket, choose a detail such as the stage joint or landing gear, or separate the parts with *Exploded view*.
- Select the booster or upper stage to follow it through the replay. Select the launch site to hold the camera between the pads. The flight event menu jumps to a milestone. The flight status panel shows what each stage is doing.
- Use *Copy view link* to share the mission time, camera pose, or inspection setup.

## Scale and geography

The Earth and the vehicle share an Earth-fixed frame measured in meters. Earth is a WGS 84 ellipsoid with an equatorial radius of 6,378,137 m. The 21 m assembled rocket keeps its modeled dimensions at every viewing distance. At planetary distances it projects to a fraction of a pixel. A screen-space locator identifies its position.

Meridian’s launch stand is anchored to the public, whole-arcsecond reference for historic Launch Complex 5 at **28.43944° N, 80.57333° W**. Alan Shepard launched from this pad in 1961. The museum now displays a Mercury-Redstone replica there. Meridian’s tower, service lane and circular recovery apron are exhibit geometry. The recovery apron lies about 190 m northeast of the launch stand. [Cape Canaveral launch-site list](https://en.wikipedia.org/wiki/List_of_Cape_Canaveral_and_Merritt_Island_launch_sites#Repurposed_sites) · [Cape Canaveral Space Force Museum](https://ccspacemuseum.org/artifacts/launch-complex-5-6-launch-pads/)

**Unguided physics** is a separate experiment. It advances the stages in a local vertical plane under uniform gravity. At release each stage inherits the motion of the stack. The booster rotates after a separation impulse, and each engine applies idealized thrust along its stage’s current axis. At engine cutoff the model solves the coast under constant gravity, steady wind and linear drag. The model uses fixed engine inputs and omits fuel depletion and atmospheric-density changes. Surface impact ends each stage’s flight. A stage can hit the ocean. Wind and engine inputs are exhibit assumptions.

**Illustrated recovery** is the default flight. It uses NASA’s published, approximate event times for the PACE launch on 8 February 2024. Liftoff is T+00:00, stage separation T+02:23, boostback T+02:36–03:16, entry burn T+05:46–06:11, and landing burn T+06:58. The booster touches down at T+07:32. First upper-stage cutoff is T+10:20. The exhibit adds 72 seconds of orbital coast after cutoff. NASA confirmed the real booster landed at Landing Zone 1. Meridian’s recovery apron, trajectory and timing between published events are illustrative. [NASA’s PACE launch timeline](https://science.nasa.gov/blogs/pace/2024/02/08/key-milestones-for-launch-of-tonights-pace-mission-from-florida/) · [NASA’s landing report](https://science.nasa.gov/blogs/pace/2024/02/08/the-falcon-9-sticks-its-landing/) · [NASA Kennedy footage of the actual landing](https://www.youtube.com/watch?v=40hAso0Jfno)

Every ordinary visit starts at 1×. One wall-clock second advances the flight by one mission second. Faster playback requires selecting a speed or opening a link that explicitly requests one. The scrubber, event picker, status clock and shared links all use time relative to liftoff. Unguided physics uses its own simulated elapsed time. After illustrated upper-stage cutoff, the unpowered orbital coast uses two-body gravity and accounts for Earth rotation.

## Research and credits

The [Simulation guide](https://anaypandit.github.io/demos/rocket-flight-lab/#references) explains how the Cape imagery was processed, which inputs are assumed and how the recovery schedule relates to the illustrated flight.

- NASA's Crew-9 and Crew-12 timelines distinguish three burns during a return to land. Boostback brings the first stage back toward the Cape. An engine-first entry burn reduces its speed as it descends into denser air. After another unpowered interval, the landing burn slows the final descent. NASA's postflight photograph shows the Crew-12 booster on a separate landing pad inside its launch complex. [Crew-9 milestones](https://www.nasa.gov/blogs/spacestation/2024/09/28/nasas-spacex-crew-9-launch-day-milestones/) · [Crew-12 milestones](https://www.nasa.gov/blogs/commercialcrew/2026/02/13/nasas-spacex-crew-12-launch-milestones/) · [Crew-12 landing report](https://www.nasa.gov/blogs/spacestation/2026/02/13/crew-12-falcon-9-first-stage-returns/)
- Recovery depends on the mission. SpaceX's sample Falcon 9 offshore profile shows a flip, entry burn, grid-fin steering and a landing on a ship downrange. A return all the way to the Cape calls for a different flight profile. Falcon 9 has nine first-stage engines and one upper-stage engine. Meridian’s one-per-stage configuration and recovery apron are exhibit choices. [SpaceX Falcon User's Guide, §10.7](https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf#page=95) · [SpaceX Falcon 9](https://www.spacex.com/vehicles/falcon-9/)

- Historical photos of the Cape’s early paved complexes and work shelters informed the modeled apron, offset tower and service lane. [Cape Canaveral Space Force Museum](https://ccspacemuseum.org/facilities/launch-complexes-3-4/)

- Open *Explore Cape imagery* on the Simulation guide for an overhead view of the coast. The detailed coastal layer uses true-color Sentinel-2 satellite imagery from 28 November 2024 at 10 m per pixel. At historic LC-5 the closest layer uses USDA NAIP aerial photographs from 30 July 2025 at 30 cm per pixel. A wider NASA HLS image also supplies the locator map. [Imagery credits and coverage](assets/ARTWORK.md)
- Earth dimensions, nominal rotation rate and gravitational parameter follow NGA’s WGS 84 defining parameters. [NGA World Geodetic System 1984](https://earth-info.nga.mil/?dir=wgs84&action=wgs84)
- The original procedural 3D vehicle uses Three.js r160 under its included MIT license. The interface uses Instrument Sans and IBM Plex Mono under their included SIL Open Font Licenses. [Three.js](https://threejs.org/)

## Run locally

Serve the repository with `python3 -m http.server 8000`, then open `http://localhost:8000`. The renderer, imagery and fonts are bundled. Run `node --test mission.test.mjs tests/free-flight.test.mjs` for geographic and flight-model checks.

With the site running, use `node tests/browser-stress.cjs` with Playwright and Chromium installed to exercise camera controls, replay, sharing, graphics-context recovery and high-density rendering. Set `RFL_BASE_URL` for another deployment or `RFL_BROWSER` for a specific Chromium executable.

Created by Anay Pandit as an independent educational project with Codex assistance.
