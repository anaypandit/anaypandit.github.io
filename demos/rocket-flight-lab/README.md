# Rocket Flight Lab

Explore **Meridian**, a 21 m two-stage rocket with one engine on each stage, in one continuous view of Earth. Follow the default recovery replay from Cape Canaveral. Meridian clears the tower, bends east, separates, and returns its booster to the circular pad beside the launch tower.

**[Watch the recovery replay](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&focus=world&camera=booster&at=0&range=75&play=1)** · **[Jump to the recovery boostback burn](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&focus=world&camera=booster&at=26.25&range=58&rate=0.5&play=1)** · **[See both pads at illustrated touchdown](https://anaypandit.github.io/demos/rocket-flight-lab/?flight=illustrated&camera=site&at=47&range=400)** · **[Inspect the booster engine](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&detail=aft)**

![Meridian flight deck showing Earth, the Cape Canaveral locator and mission controls](preview.png)

## Explore the mission

- A fresh visit opens on Earth with Cape Canaveral marked. Play approaches the vehicle in the same view. Drag to orbit, or scroll, pinch, and use the distance slider to frame the vehicle, both pads, the coast, or the planet. Choosing a camera distance keeps that framing during playback.
- Select the booster or upper stage to follow it through the replay. Select the launch site to hold the camera between the pads. Both modes separate at 00:17. The timeline and stage readout identify the active burn.
- Open the vehicle inspector for a neutral studio view of the exterior, split fairing and landing gear. Use *Copy view link* to share the mission time, camera pose, or inspection setup.

## Scale and geography

The Earth and the vehicle share an Earth-fixed frame measured in meters. Earth is a WGS 84 ellipsoid with an equatorial radius of 6,378,137 m. The 21 m assembled rocket keeps its modeled dimensions at every viewing distance. At planetary distances it projects to a fraction of a pixel. A screen-space locator identifies its position.

The rectangular launch hardstand and circular landing apron share a paved service lane on a fictional Cape Canaveral exhibit site. The landing pad lies about 190 m east-southeast of the launch stand.

**Unguided physics** is an optional experiment. It advances the stages in a local vertical plane under uniform gravity. At release each stage inherits the motion of the stack. The booster rotates after a separation impulse, and each engine applies idealized thrust along its stage’s current axis. Positions and attitudes come from the integration. Contact with the surface ends each stage’s flight. The inputs are assumptions for an educational exhibit. They do not represent measured vehicle performance.

**Recovery replay** is the default illustrated flight. The airframe follows the tangent of the curved ascent after tower clearance, and both stages carry their momentum through release. After the flip, the booster lights its engine at 00:26 for boostback, cuts it off at 00:30, and relights at 00:40 for landing. It touches down at 00:47. The powered return and insertion use animated paths. Once in orbit, the upper stage coasts under two-body gravity with Earth rotation. NASA’s launch milestones distinguish the flip, boostback, and final landing burn. [NASA Crew-12 launch milestones](https://www.nasa.gov/blogs/commercialcrew/2026/02/13/nasas-spacex-crew-12-launch-milestones/)

The flight clock counts model seconds. The replay slows to real time at separation and compresses longer stretches. Position and attitude depend only on the mission clock, so scrubbing reproduces the same frame as uninterrupted playback. Powered flight and vehicle attitude are approximations for this exhibit. [NASA Glenn's free-flight explanation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/free-falling-objects/)


## Research and credits

- Historical photos of the Cape’s early paved complexes and work shelters informed the fictional launch apron, offset tower and service lane. [Cape Canaveral Space Force Museum](https://ccspacemuseum.org/facilities/launch-complexes-3-4/)

- The regional map uses NASA HLS Sentinel-2 imagery from 28 November 2024. The close view uses aerial imagery from USDA NAIP and USGS The National Map. A Blue Marble Next Generation composite covers Florida and the western Atlantic before the view reaches the global Blue Marble surface and cloud layers. Dates, coverage and original sources are listed in the [imagery credits](assets/ARTWORK.md).
- Earth dimensions, nominal rotation rate and gravitational parameter follow NGA’s WGS 84 defining parameters. [NGA World Geodetic System 1984](https://earth-info.nga.mil/?dir=wgs84&action=wgs84)
- The original procedural 3D vehicle uses Three.js r160 under its included MIT license. The interface uses Instrument Sans and IBM Plex Mono under their included SIL Open Font Licenses. [Three.js](https://threejs.org/)

## Run locally

Serve the repository with `python3 -m http.server 8000`, then open `http://localhost:8000`. The renderer, imagery and fonts are bundled. Run `node --test mission.test.mjs tests/free-flight.test.mjs` for geographic and flight-model checks.

With the site running, use `node tests/browser-stress.cjs` with Playwright and Chromium installed to exercise camera controls, replay, sharing, graphics-context recovery and high-density rendering. Set `RFL_BASE_URL` for another deployment or `RFL_BROWSER` for a specific Chromium executable.

Created by Anay Pandit as an independent educational project with Codex assistance.
