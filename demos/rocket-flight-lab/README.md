# Rocket Flight Lab

Explore **Meridian**, a fictional 21 m two-stage rocket with one engine on each stage. The site opens in the 3D vehicle inspector. Open the flight deck to follow the stages from Cape Canaveral in one true-scale Earth view.

**[Watch the recovery replay](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&focus=world&camera=booster&at=0&range=75&play=1)** · **[Jump to the recovery boostback burn](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&focus=world&camera=booster&at=26.25&range=58&rate=0.5&play=1)** · **[See both pads at illustrated touchdown](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&camera=site&at=47&range=400)** · **[Inspect the booster engine](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&detail=aft)**

![Meridian in the 3D vehicle inspector, alongside its dimensions and engine count](preview.png)

## Explore the mission

- A fresh visit opens on the assembled vehicle. Drag to rotate it, choose a detail such as the stage joint or landing gear, or separate the parts with *Exploded view*. The expand button opens the inspector full screen.
- Choose *Open flight deck* to see Earth with Cape Canaveral marked. Play approaches the vehicle in the same view. Drag to orbit, or scroll, pinch, and use the distance slider to frame the vehicle, both pads, the coast, or the planet. Choosing a camera distance keeps that framing during playback.
- Select the booster or upper stage to follow it through the replay. Select the launch site to hold the camera between the pads. Both modes separate at 00:17. The timeline and stage readout identify the active burn.
- Use *Copy view link* to share the mission time, camera pose, or inspection setup.

## Scale and geography

The Earth and the vehicle share an Earth-fixed frame measured in meters. Earth is a WGS 84 ellipsoid with an equatorial radius of 6,378,137 m. The 21 m assembled rocket keeps its modeled dimensions at every viewing distance. At planetary distances it projects to a fraction of a pixel. A screen-space locator identifies its position.

The rectangular launch hardstand and circular landing apron share a paved service lane on a fictional Cape Canaveral exhibit site. The landing pad lies about 190 m east-southeast of the launch stand.

**Unguided physics** is an optional experiment. It advances the stages in a local vertical plane under uniform gravity. At release each stage inherits the motion of the stack. The booster rotates after a separation impulse, and each engine applies idealized thrust along its stage’s current axis. Positions and attitudes come from the integration. Contact with the surface ends each stage’s flight. The inputs are assumptions for an educational exhibit. They do not represent measured vehicle performance.

**Recovery replay** illustrates a return to land. After the flip, the engine lights for boostback at 00:26, entry at 00:36 and landing at 00:40 on the replay clock. The plume goes dark between burns. The booster touches down at 00:47 while the upper stage continues toward orbit. The powered return and orbital insertion follow authored paths. The subsequent orbital coast uses two-body gravity and accounts for Earth's rotation.

The flight clock counts model seconds. The replay slows to real time at separation and compresses longer stretches. Position and attitude depend only on the mission clock, so scrubbing reproduces the same frame as uninterrupted playback. Powered flight and vehicle attitude are approximations for this exhibit. [NASA Glenn's free-flight explanation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/free-falling-objects/)


## Research and credits

- NASA's Crew-9 and Crew-12 timelines distinguish three burns during a return to land. Boostback brings the first stage back toward the Cape. An engine-first entry burn reduces its speed as it descends into denser air. After another unpowered interval, the landing burn slows the final descent. NASA's postflight photograph shows the Crew-12 booster on a separate landing pad inside its launch complex. [Crew-9 milestones](https://www.nasa.gov/blogs/spacestation/2024/09/28/nasas-spacex-crew-9-launch-day-milestones/) · [Crew-12 milestones](https://www.nasa.gov/blogs/commercialcrew/2026/02/13/nasas-spacex-crew-12-launch-milestones/) · [Crew-12 landing report](https://www.nasa.gov/blogs/spacestation/2026/02/13/crew-12-falcon-9-first-stage-returns/)
- Recovery depends on the mission. SpaceX's sample Falcon 9 offshore profile shows a flip, entry burn, grid-fin steering and a landing on a ship downrange. A return all the way to the Cape calls for a different flight profile. Falcon 9 has nine first-stage engines and one upper-stage engine. Meridian's one-per-stage configuration, pad positions and flight timing are exhibit choices. [SpaceX Falcon User's Guide, §10.7](https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf#page=95) · [SpaceX Falcon 9](https://www.spacex.com/vehicles/falcon-9/)

- Historical photos of the Cape’s early paved complexes and work shelters informed the fictional launch apron, offset tower and service lane. [Cape Canaveral Space Force Museum](https://ccspacemuseum.org/facilities/launch-complexes-3-4/)

- The regional map uses NASA HLS Sentinel-2 imagery from 28 November 2024. The close view uses aerial imagery from USDA NAIP and USGS The National Map. A Blue Marble Next Generation composite covers Florida and the western Atlantic before the view reaches the global Blue Marble surface and cloud layers. Dates, coverage and original sources are listed in the [imagery credits](assets/ARTWORK.md).
- Earth dimensions, nominal rotation rate and gravitational parameter follow NGA’s WGS 84 defining parameters. [NGA World Geodetic System 1984](https://earth-info.nga.mil/?dir=wgs84&action=wgs84)
- The original procedural 3D vehicle uses Three.js r160 under its included MIT license. The interface uses Instrument Sans and IBM Plex Mono under their included SIL Open Font Licenses. [Three.js](https://threejs.org/)

## Run locally

Serve the repository with `python3 -m http.server 8000`, then open `http://localhost:8000`. The renderer, imagery and fonts are bundled. Run `node --test mission.test.mjs tests/free-flight.test.mjs` for geographic and flight-model checks.

With the site running, use `node tests/browser-stress.cjs` with Playwright and Chromium installed to exercise camera controls, replay, sharing, graphics-context recovery and high-density rendering. Set `RFL_BASE_URL` for another deployment or `RFL_BROWSER` for a specific Chromium executable.

Created by Anay Pandit as an independent educational project with Codex assistance.
