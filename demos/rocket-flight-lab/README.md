# Rocket Flight Lab

An interactive flight deck for **Meridian**, an independent 21-meter exhibit inspired by the public illustration of OmSpace’s Infinity One. Inspect the charcoal exterior and deployed legs, follow the booster back to its fictional Gujarat pad, and replay flight recordings in your browser.

**[Open the flight deck](https://anaypandit.github.io/demos/rocket-flight-lab/)** · **[Inspect the assembled vehicle](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&mode=hangar&detail=stack&explode=0&vehiclePose=0.45,0.015,1)** · **[Chase the upper stage above Earth](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=world&camera=upper&at=28)** · **[Project story](https://anaypandit.github.io/projects/rocket-flight-lab/)**

![Meridian flight deck with vehicle and whole-Earth cameras](preview.png)

## Workspaces

- **Orbital mission** synchronizes the director camera, an interactive 3D hangar, a whole-Earth view, and Earth-relative chase cameras. Scrub to stage separation or touchdown, follow either stage, or open the hangar to inspect the payload, stage joint, and landing gear. Share View saves the mission time, speed, focus, camera angles, and assembly configuration. [Inspect the payload in the exploded assembly](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&mode=hangar&detail=payload&explode=1)
- **Telemetry** opens a local CSV or a clearly labeled simulated example. The chart, sample table, and optional geographic view share a clock. The last import stays in the device’s browser database until replaced or cleared.
- **Vertical lab** runs the original single-stage RK4 model with adjustable vehicle inputs, playback, pinned comparisons, CSV export, and numerical checks.

## How geographic playback works

The Earth and both vehicle stages share an Earth-fixed coordinate frame. Surface geometry uses the WGS 84 ellipsoid. The chase cameras render the exterior in meters. Whole Earth enlarges vehicle symbols for visibility. Globe path positions retain their geographic scale.

Meridian retains the lab’s chosen 21 m display height. OmSpace’s public illustrations guide the rounded nose, flush shoulder, charcoal shell, vertical lettering, and landing stance. The replay starts and ends at the same fictional Gujarat pad. Ascent and return use authored positions on a compressed clock. The final upper-stage coast uses an analytic circular two-body solution with Earth rotation. The world camera renders geographic positions, and the director camera stages the same events in scenic sets. Real-flight validation would require measured vehicle data.

## Bring a recording

Use the required CSV headers `time_s`, `altitude_m`, and `vertical_velocity_m_s`. Source time must increase. The viewer also recognizes the additional channels exported by Vertical Lab. To place a recording on Earth, supply `latitude_deg`, `longitude_deg`, and `ellipsoid_height_m` for each sample. Ellipsoid height and the instrument altitude channel can use different datums. Position interpolates between observations. Recorded tracks use a vertical reference attitude. File processing stays local.

## Run locally

Serve the repository using a static HTTP server, for example `python3 -m http.server 8000`. Open `http://localhost:8000` in a browser. Three.js, fonts, imagery, and fallback stills are bundled. No API key or build step is required.

Run `node physics.test.cjs` and `node --test mission.test.mjs telemetry.test.mjs` with Node.js 22.7 or newer. The suites cover the vertical model, coordinate conversion, coast conservation, stage continuity, large recording imports, and chart peak preservation.

With the local server running on port 8000 and Playwright with Chromium installed in your test environment, run `node tests/browser-stress.cjs`. The suite exercises rapid seeks and camera changes, full mission replays, shared camera poses, WebGL context recovery, and high-density rendering. Set `RFL_BASE_URL` to test another deployment or `RFL_BROWSER` to use a specific Chromium executable.

## Research and credits

- **Vehicle and mission.** Infinity One is OmSpace’s small-satellite launcher in development. The product page advertises up to 500 kg to low Earth orbit and a 48-hour turnaround goal. The About page quotes 150 kg. The simulator treats these as published targets and retains its own exhibit dimensions. [OmSpace product overview and illustration](https://www.omspacerocket.com/infinityone) · [Company overview](https://www.omspacerocket.com/aboutus)
- **Visible outlets and engine count.** Three bell-shaped outlets appear in the first-stage illustration’s front view. The model depicts those visible shapes. OmSpace identifies bio-methane and liquid oxygen as propellants. The public sources reviewed give no verified engine count per stage. The exhibit’s upper-stage bell is illustrative. The review covered 49 English sitemap pages and posts plus seven distinct January–July 2026 newsletters (85 pages). Available official video descriptions were checked. Complete video narration was unavailable. [OmSpace stage and engine illustrations](https://www.omspacerocket.com/rocket) · [Company newsletters](https://www.omspacerocket.com/newsletter) · [Newsroom archive](https://www.omspacerocket.com/newsroom) · [Inspect Meridian’s booster outlets](https://anaypandit.github.io/demos/rocket-flight-lab/?focus=vehicle&mode=hangar&detail=aft&explode=0)
- **Recovery.** OmSpace describes an intended first-stage return to the pad and vertical landing on deployable legs. Its March 2026 AROM sounding rocket flew near Dholera and used dual-parachute recovery. [Infinity One recovery concept](https://www.omspacerocket.com/rocket) · [OmSpace’s AROM account](https://www.omspacerocket.com/post/omspace-s-sounding-rocket-success-a-proof-point-on-the-road-to-infinity-one) · [EDII’s Bavaliyari launch report](https://ediindia.org/edii-newsletter/edii-report-137/cradle-incubated-omspace-successfully-launches-first-sounding-rocket/)
- **Geography.** OmSpace lists its corporate office in Ahmedabad and its manufacturing hub in Sanand. The regional map marks towns. The partner agreement describes future spaceport integration. No operational Infinity One pad coordinates were identified. The regional satellite image is Terra MODIS corrected reflectance for 15 January 2024, retrieved through NASA GIBS. [Company locations](https://www.omspacerocket.com/aboutus) · [Astro Gate agreement](https://astrogate.jp/en/news/astro-gate-and-indias-reusable-rocket-developer-omspace-sign-mou/) · [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/access-basics/)
- Earth surface and cloud imagery comes from the archival Blue Marble collection, NASA Goddard Space Flight Center and NASA Earth Observatory. Imagery by Reto Stöckli with ocean color and compositing contributions by Robert Simmon. [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/)
- Earth dimensions, nominal rotation rate, and gravitational parameter follow NGA’s WGS 84 defining parameters. [NGA World Geodetic System 1984](https://earth-info.nga.mil/?dir=wgs84&action=wgs84)
- The 3D renderer uses Three.js r160 under its included MIT license. Barlow and IBM Plex Mono ship under their included SIL Open Font Licenses. [Three.js](https://threejs.org/)
- The director camera uses original AI-generated artwork for its fictional inland Gujarat range at launch and recovery. Vertical Lab uses a separate high-desert range, small research rocket, and stand. The Meridian exterior is original procedural 3D geometry. [Scenic artwork credits and prompts](assets/ARTWORK.md)

Created by Anay Pandit as an independent educational project with Codex assistance.
