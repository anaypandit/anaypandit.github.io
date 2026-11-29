# Earth imagery

The mission camera uses georeferenced imagery at six scales. The tower, landing pad and rocket are 3D models. The photographs show the retired Mercury-Redstone Launch Complex 5 site as it appeared on their acquisition dates.

| View | Source |
| --- | --- |
| Historic LC-5 pad | Public-domain USDA National Agriculture Imagery Program aerial orthophotos acquired 30 July 2025. The close view covers 614 × 461 m at 0.30 m per pixel using the visible red, green and blue bands. [USDA NAIP](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery) · [LC-5 source tile](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_2808036_nw_17_030_20250730) |
| LC-5 surroundings | A 3.07 × 2.30 km mosaic sampled at 1.5 m per pixel from two adjoining 30 cm NAIP tiles photographed on 30 July 2025. [NAIP collection](https://planetarycomputer.microsoft.com/dataset/naip) · [North tile](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_2808036_nw_17_030_20250730) · [South tile](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_2808036_sw_17_030_20250730) |
| Cape peninsula | Contains modified Copernicus Sentinel data (2024). A 20.48 × 15.36 km true-color crop from the 28 November 2024 Sentinel-2A Level-2A acquisition at 10 m per pixel. The original RGB GeoTIFF uses the visible bands B04, B03 and B02. [Source scene](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_17RNM_20241128_0_L2A) · [Copernicus Sentinel-2 band specifications](https://documentation.dataspace.copernicus.eu/Data/SentinelMissions/Sentinel2.html) |
| Florida coast | NASA Harmonized Landsat and Sentinel-2, S30 true color, 28 November 2024. Source granule `HLS.S30.T17RNM.2024333T160621.v2.0`. The north-up regional image covers 81.140° W to 80.205° W and 28.263° N to 28.693° N. [NASA Worldview](https://worldview.earthdata.nasa.gov/?v=-81.14,28.263,-80.205,28.693&t=2024-11-28&l=HLS_S30_Nadir_BRDF_Adjusted_Reflectance) · [NASA HLS](https://hls.gsfc.nasa.gov/) |
| Florida and the western Atlantic | NASA Blue Marble Next Generation satellite composite at 500 m source resolution, cropped to 89°–69° W and 21°–37° N. [NASA Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) |
| Whole Earth | NASA’s 2002 Blue Marble collection. The surface combines observations from 2001 with ocean color, and the cloud layer is archival. Imagery by Reto Stöckli, with ocean color and compositing contributions by Robert Simmon. [NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) |

The chapter stills and project preview are rendered from the mission camera. The Simulation guide’s separation image is a crop of the unguided flight at T+01:31.6, with both stages coasting above the Cape. The recovery image shows the illustrated landing burn.

The three most detailed textures were reprojected from the source GeoTIFFs to north-up WGS 84 geographic rasters. Their pixel-edge bounds are used directly by the globe mesh. Resolution figures describe sampling at the centre of each view. The imagery is stored with the demo for offline playback.

The vehicle study and side profile are studio renders of the same procedural Meridian model used by the flight deck and 3D inspector.
