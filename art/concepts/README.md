# The Loom art concepts

The direction builds on the [approved tower studies](../../CITY_SIM_CONCEPTS.png). Keep the terracotta frontage, midnight-blue skyline, warm windows, and exposed promenades. At tower scale, people, elevator cabs, and entrances should be recognizable by their silhouettes and color.

| Study | What to carry into production |
| --- | --- |
| [Low-poly crowd](crowd-low-poly.png) | Use this as the gameplay mesh reference. Build faceless heads, wedge hair, tapered bodies, and hinged legs from a shared rigid rig. Aim for roughly 96 triangles per figure and check silhouettes at 12–24 pixels tall. The triangle count is a modeling target. |
| [Resident turnarounds](residents.png) | Use the close-up sheet for clothing colors, body proportions, and silhouette ideas. |
| Buildings | Build housing, office, shop, and café fronts around a shared bay size. Keep entrances aligned to the venue graph and put awnings, planters, and furniture behind the foreground walking lane. |
| Elevator | Use a slim dark steel shaft, clear glazing, and an amber-lit cabin. Model the two sliding leaves separately from the cab and frame. The current cab has nine standing positions. |
| Menu and HUD | Give the title screen a left-aligned entry point and a tower on the right. Keep population, city time, floor selection, and elevator activity easy to scan during play. |
| Skyline | Use cool, low-contrast buildings and sparse windows. Let the live tower carry the strong lighting, silhouette, and detail. |

The current prototype builds residents in `shaders.js` and buildings, elevators, and the skyline in `geometry.js`. The live interface uses `index.html` and `style.css`.
