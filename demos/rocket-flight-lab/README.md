# Rocket Flight Lab

Explore **Meridian**, a 21 m two-stage rocket, in one continuous view of Earth. Launch from Cape Canaveral, follow either stage over the Atlantic, and watch the booster land on the pad beside its launch tower.

**[Open the flight deck](https://anaypandit.github.io/demos/rocket-flight-lab/)** · **[Watch separation and return](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=world&camera=booster&at=15&range=75&rate=1&play=1)** · **[See both pads at touchdown](https://anaypandit.github.io/demos/rocket-flight-lab/?camera=site&at=47&range=400)** · **[See Earth at full scale](https://anaypandit.github.io/demos/rocket-flight-lab/?camera=booster&range=24000000)** · **[Inspect the vehicle](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&detail=stack)**

![Meridian at Cape Canaveral in the mission camera](preview.png)

## Explore the mission

- Drag to orbit. Scroll, pinch, or drag the camera-distance slider to move continuously from the vehicle to the whole Earth. The distance presets frame the vehicle, both pads, the coast, or the entire planet.
- Select the booster or upper stage to follow it through the replay. Select the launch site to hold the camera between the pads. Stage separation is at 00:17 and booster touchdown is at 00:47.
- Open the vehicle inspector for a neutral studio view of the exterior, split fairing and landing gear. Use *Copy view link* to share the mission time, camera pose, or inspection setup.

## Scale and geography

The Earth and the vehicle share an Earth-fixed frame measured in meters. Earth is a WGS 84 ellipsoid with an equatorial radius of 6,378,137 m. The 21 m assembled rocket keeps its modeled dimensions at every viewing distance. At planetary distances it projects to a fraction of a pixel. A screen-space locator identifies its position.

The rectangular launch hardstand and circular landing apron share a paved service lane on a fictional Cape Canaveral exhibit site. The landing pad lies about 190 m east-southeast of the launch stand.

The stack accelerates from rest under illustrative constant net acceleration. Each stage inherits the stack’s velocity at release, with a small relative separation impulse. Its initial free flight follows constant-gravity kinematics. The booster turns about its middle while it continues to coast. During the powered return and upper-stage orbit insertion, the display blends from the physical coast into an illustrated recovery or orbit. Touchdown leaves the booster stationary. The upper stage’s final unpowered orbit uses two-body gravity with Earth rotation.

The flight clock counts model seconds. The replay slows to real time at separation and compresses longer stretches. Position and attitude depend only on the mission clock, so scrubbing reproduces the same frame as uninterrupted playback. Powered flight and vehicle attitude are approximations for this exhibit. [NASA Glenn's free-flight explanation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/free-falling-objects/)


## Research and credits

- Historical photos of the Cape’s early paved complexes and work shelters informed the fictional launch apron, offset tower and service lane. [Cape Canaveral Space Force Museum](https://ccspacemuseum.org/facilities/launch-complexes-3-4/)

- The regional map uses NASA HLS Sentinel-2 imagery from 28 November 2024. The close view uses aerial imagery from USDA NAIP and USGS The National Map. A Blue Marble Next Generation composite covers Florida and the western Atlantic before the view reaches the global Blue Marble surface and cloud layers. Dates, coverage and original sources are listed in the [imagery credits](assets/ARTWORK.md).
- Earth dimensions, nominal rotation rate and gravitational parameter follow NGA’s WGS 84 defining parameters. [NGA World Geodetic System 1984](https://earth-info.nga.mil/?dir=wgs84&action=wgs84)
- The original procedural 3D vehicle uses Three.js r160 under its included MIT license. Barlow and IBM Plex Mono ship under their included SIL Open Font Licenses. [Three.js](https://threejs.org/)

## Run locally

Serve the repository with `python3 -m http.server 8000`, then open `http://localhost:8000`. The renderer, imagery and fonts are bundled. Run `node --test mission.test.mjs` for geographic and replay checks.

With the site running, use `node tests/browser-stress.cjs` with Playwright and Chromium installed to exercise camera controls, replay, sharing, graphics-context recovery and high-density rendering. Set `RFL_BASE_URL` for another deployment or `RFL_BROWSER` for a specific Chromium executable.

Created by Anay Pandit as an independent educational project with Codex assistance.
