# Rocket Flight Lab

An interactive flight deck for **Meridian**, a fictional 21-meter, two-stage vehicle. Explore the full-scale exterior, follow stage separation and booster recovery, and inspect recorded telemetry in your browser.

**[Open the flight deck](https://anaypandit.github.io/demos/rocket-flight-lab/)** · **[Chase the upper stage above Earth](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=world&camera=upper&at=28)** · **[Project story](https://anaypandit.github.io/projects/rocket-flight-lab/)**

![Meridian flight deck with vehicle and whole-Earth cameras](preview.png)

## Workspaces

- **Orbital mission** synchronizes the director camera, an interactive 3D hangar, a whole-Earth view, and Earth-relative chase cameras. Scrub to stage separation or touchdown, follow either stage, or open the hangar to inspect the payload, stage joint, and landing gear. Share View saves the mission time, speed, focus, camera angles, and assembly configuration. [Inspect the payload in the exploded assembly](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&mode=hangar&detail=payload&explode=1)
- **Telemetry** opens a local CSV or a clearly labeled simulated example. The chart, sample table, and optional geographic view share a clock. The last import stays in the device’s browser database until replaced or cleared.
- **Vertical lab** runs the original single-stage RK4 model with adjustable vehicle inputs, playback, pinned comparisons, CSV export, and numerical checks.

## How geographic playback works

The Earth and both vehicle stages share an Earth-fixed coordinate frame. Surface geometry uses the WGS 84 ellipsoid. The chase cameras render the exterior in meters. Whole Earth enlarges vehicle symbols for visibility. Globe path positions retain their geographic scale.

Meridian uses the approximate Falcon 1 length and body diameters documented by NASA. Its exterior, recovery hardware, and mission are fictional. Ascent and recovery use authored geographic positions on a compressed clock. The final upper-stage coast uses an analytic circular two-body solution with Earth rotation. The director camera stages the same chapters in scenic sets. The world view displays the geographic frame. The project has no hardware connection or real-flight validation.

## Bring a recording

Use the required CSV headers `time_s`, `altitude_m`, and `vertical_velocity_m_s`. Source time must increase. The viewer also recognizes the additional channels exported by Vertical Lab. To place a recording on Earth, supply `latitude_deg`, `longitude_deg`, and `ellipsoid_height_m` for each sample. Ellipsoid height and the instrument altitude channel can use different datums. Position interpolates between observations. Recorded tracks use a vertical reference attitude. File processing stays local.

## Run locally

Serve the repository using a static HTTP server, for example `python3 -m http.server 8000`. Open `http://localhost:8000` in a browser. Three.js, fonts, imagery, and fallback stills are bundled. No API key or build step is required.

Run `node physics.test.cjs` and `node --test mission.test.mjs telemetry.test.mjs` with Node.js 22.7 or newer. The suites cover the vertical model, coordinate conversion, coast conservation, stage continuity, large recording imports, and chart peak preservation.

With the local server running on port 8000 and Playwright with Chromium installed in your test environment, run `node tests/browser-stress.cjs`. The suite exercises rapid seeks and camera changes, full mission replays, shared camera poses, WebGL context recovery, and high-density rendering. Set `RFL_BASE_URL` to test another deployment or `RFL_BROWSER` to use a specific Chromium executable.

## Research and credits

- Vehicle scale comes from NASA’s Wallops assessment, Appendix A. [NASA vehicle specifications](https://www.nasa.gov/wp-content/uploads/2025/04/expansion-wff-launch-range-final-ea-fonsi.pdf)
- Recovery and staging references describe Falcon 9 operations. [NASA spacecraft and vehicle guide](https://www.nasa.gov/wp-content/uploads/2021/07/spacex_spacecraft_and_vehicle_guide.pdf) · [NASA Crew-6 ocean landing](https://www.nasa.gov/blogs/commercialcrew/2023/03/02/stage-1-successfully-lands-on-spacex-drone-ship/)
- Earth surface and cloud imagery comes from the archival Blue Marble collection, NASA Goddard Space Flight Center and NASA Earth Observatory. Imagery by Reto Stöckli with ocean color and compositing contributions by Robert Simmon. [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/)
- Earth dimensions, nominal rotation rate, and gravitational parameter follow NGA’s WGS 84 defining parameters. [NGA World Geodetic System 1984](https://earth-info.nga.mil/?dir=wgs84&action=wgs84)
- The 3D renderer uses Three.js r160 under its included MIT license. Barlow and IBM Plex Mono ship under their included SIL Open Font Licenses. [Three.js](https://threejs.org/)
- The director camera uses original AI-generated artwork for its coastal launch range and open-ocean recovery scenes. Vertical Lab uses a separate high-desert range, small research rocket, and stand. The Meridian exterior is original procedural 3D geometry. [Scenic artwork credits and prompts](assets/ARTWORK.md)

Created by Anay Pandit as an independent educational project with Codex assistance.
