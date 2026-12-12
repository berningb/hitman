# Stacked City — implementation handoff for Grok 4.7

Build a twelve-floor miniature city inside The Loom. Each level has four sides, a continuous outer promenade, and recognizable places to live, work, shop, and spend time. At the default camera angle, the two foreground promenades should be easy to see and visibly busy. People should have reasons to be on particular floors at particular times. The deliverable for this phase is the functioning city and crowd sandbox. Stable people, places, and schedules give a later fictional target-identification game something to build on.

## Approved visual direction

![Stacked city concept sheet with Lantern Terraces, Sky Street, and Garden Districts](CITY_SIM_CONCEPTS.png)

The user approved the concept sheet as a group. Build one tower using the following combination. The exact terrace floors and initial dimensions below are implementation starting points.

| Concept | How it carries into the tower |
| --- | --- |
| **A — Lantern Terraces** | Use its three-tier, beveled silhouette for the full tower. Make dark floor-edge bands, terracotta frontage, warm windows and awnings, and continuous exposed promenades the default exterior. The outside edge nearest the camera should read as an active sidewalk on every occupied floor. |
| **B — Sky Street** | Open the interior around a central atrium with an authored cutaway. Put four glazed elevator shafts around the atrium, one facing each city side. Frame the two foreground shafts so their moving cabs, doorways, and pedestrian approaches can be read from the default orbit. A few interior bridges connect districts while preserving circulation on the outer loop. |
| **C — Garden Districts** | Use the broad setback levels and rooftop for distinct leisure destinations. Give one setback a public garden and seating and the other a bar and café terrace. Use clustered trees, shaded tables, and warm evening lighting behind the through-route so the crowd remains visible at the rail. |

### First composition to build

- Use 12 levels in three four-floor tiers. Start with the main public terraces at UI levels 05 and 09, where the tier above pulls inward. Give the uppermost street a roof-garden feel. Keep footprint widths data-driven. Store promenade corners, width, and cutaway bounds per floor so the walk graph follows the tier changes.
- Keep the four elevator shafts aligned vertically through the tiers. Where a setback changes circulation, connect the landing to the plaza or promenade with a walkable approach. Atrium bridges are optional shortcuts. The outer promenade still makes a full circuit.
- Use a dark blue skyline of simple instanced buildings to frame the warm tower. Keep background windows low contrast. Use geometry and vertex colors for the promenade, beaded cornice lights, railings, awnings, and signs. Make the important day–night change readable through window color and venue activity before adding bloom or detailed materials.
- Model bars, cafés, gardens, work entrances, shops, and homes as actual destinations. Keep tall planting and opaque frontage behind the foreground walking lane. The overview should show individual clusters walking, waiting at doors, or dwelling at venues.
- For the first visual review, show the full tower at dusk and a close view of a terrace and its elevator landing. In the overview we should see all three tiers, continuous foreground sidewalks, an atrium opening, and a setback garden. In the close view we should be able to follow one person from the promenade to a doorway.

## How to run the current project

Run `npm start` from this folder, then open http://127.0.0.1:4173 in a WebGPU-enabled browser. There are no package dependencies or build steps. `server.mjs` serves an explicit list of URLs, so register any new browser modules there. Start with source inspection and a browser smoke test. The README describes some intended behaviors ahead of the live shader.

## What exists today

| File | Current responsibility |
| --- | --- |
| `index.html`, `style.css` | Canvas and control panel. The UI has population and speed sliders, pause and reset, floor isolation, zoom, and camera reset. |
| `app.js` | Browser entry point. Builds controls, orbits an orthographic camera, initializes WebGPU, and dispatches compute followed by rendering in one command encoder. Resizes MSAA and depth attachments with the canvas. |
| `world.js` | Geometry constants for 12 floors spaced 3.25 units apart, a rectangular walk centered at ±14.7 X and ±10.2 Z, four core shafts, and per-floor outer and inner door masks. Side IDs are south (−Z), east (+X), north (+Z), west (−X). Exports `doorWgsl()`, currently unused by the shader, and a six-part figure vertex count. |
| `geometry.js` | `towerGeometry()` emits static boxes. It already builds a perimeter deck and rails, four radial street arms, a plaza with shaft cutouts, procedural building blocks, facade details, and shaft openings from the masks. `placeQuadrant()` lays out lots. Buildings are decorative and have no venue records or entrance nodes. |
| `shaders.js` | Shared camera projection and cube mesh, architecture shading, and both crowd entry points. `update()` writes positions from agent ID, seed, and elapsed time. Most agents follow old rectangular quadrant loops, while IDs divisible by 31 move vertically along a legacy path around the core. Neither route uses the city geometry. |
| `README.md` | Launch instructions and project summary. Its description of promenade routing, rider transfers, and six-part figures is ahead of the implementation. Update it when the corresponding behavior ships. |

### GPU contracts to preserve or migrate together

- The static tower vertex buffer has a 48-byte instance stride. Each record is three `vec4f` values: center with floor tag in W, dimensions, and color. Architecture treats a negative floor tag as common geometry. Coordinates are X/Z on the deck and Y up. Internally floors are 0–11, while UI labels read 01–12.
- `Scene` is a 48-byte uniform with camera, viewport, and simulation vectors. The viewport holds projection scales, camera center Y, and selected floor. The simulation vector holds elapsed time, a spare component, active count, and seed. Update both JS packing and WGSL layout if you expand it.
- The crowd buffer currently takes 32 bytes per agent, two `vec4f` values. Compute binds it as writable at binding 1, and rendering binds the same allocation as read-only at binding 2. The app dispatches `ceil(count / 128)` workgroups and the shader guards the tail. It skips compute if time and count have not changed.
- The vertex shader only builds a torso and head (72 vertices), while `app.js` requests `figureVertices` (216). This draws the head-shaped mesh repeatedly. First make the requested count match the shader, then add limbs and gait in the close view when there is a performance budget for them.
- Pause freezes simulation time while rendering continues. Reset restores the initial seed, settings, overview, and camera. Floor isolation is currently a render filter. Preserve those semantics when the crowd gains persistent state. Floor selection must never stop activity elsewhere.
- Existing bounds are 1,024–65,536 agents with a 32,768 default. Previous Chromium checks covered the earlier prototype. Treat performance and correctness of the city source as new work to verify.

## 1. Make the district model the source of truth

Keep `world.js` as the place for layout rules. Extend it or add a small data-only module with a seeded layout generator. Generate authoritative floor, lot, venue, pedestrian node, and elevator landing records. Use the same data for mesh generation, routing, and inspection. Preserve stable IDs for a given layout seed. Geometry can embellish a facade, but it should never independently move a wall or entrance that the route graph also needs.

- Lay out four recognizable areas per floor around the plaza. Start with housing, offices, retail, and leisure as dominant uses, and rotate or mix uses from floor to floor. Give each area a handful of actual destinations. Apartments get entries and stoops, offices get taller slabs and repeated windows, shops get glazed fronts and awnings, and bars or parks get warm signage or open seating. Preserve the woven patterns and colored bands in the existing architecture.
- Put entrances on walkable streets, courtyards, or promenade spurs. Keep every promenade continuous and walkable around all four corners regardless of camera angle. Leave a low foreground rail and enough clear width or setback for people to read against the deck. Use lower frontage or a selective cutaway where foreground massing hides movement.
- Make an explicit pedestrian graph from the same plan as the visible walkable surfaces. Nodes cover corners, side junctions, street branches, entrances, the central plaza, and elevator queues. Edges store travel distance and corridor width. A few lanes and small offsets can make opposing flows legible without requiring pairwise collision checks.
- Add a debug overlay or debug mode showing nodes, links, and venue entrances on the selected floor. Reject edges that cut through building footprints or shaft voids and venues whose entrances are unreachable.
- **Checkpoint** — Build a three-tier massing pass for all 12 floors and detail one regular floor and one setback. Walk a test agent all the way around both floors and from the foreground promenade to every venue type. Verify the atrium openings, bridges, and tier changes agree with the walk graph before detailing the remaining floors.

## 2. Give people places to be

Replace the analytic loops with stable agent identities and a stateful routine. Build and validate route tables on the CPU at startup, then upload packed paths or next-hop tables for GPU traversal. The CPU owns authored data and initialization. The GPU owns per-agent movement and activity state. Avoid per-frame graph search, shipping all agent positions to JS, or passing unbounded paths in each agent record.

- Assign each agent a stable home and a primary work or activity venue. Seed schedules from cohorts with individual variation in shift, departure window, speed, preferred shops and leisure, and dwell time. Shared workplaces and shifts are expected. Include evening workers and residents with no scheduled shift. Each appointment has an earliest time, a departure window, and a venue.
- Start with home → commute → work → optional shop, bar, or park → home. Include short promenade breaks or idle time for some cohorts. Closed venues need a fallback, such as an alternate open place or returning home. On arrival, an agent stays until the activity ends rather than immediately selecting another destination. Represent people dwelling inside a venue without stacking every agent on its entrance.
- Use an integer simulation tick and a clock derived from it for days and time of day. Apply the time-scale control to the tick budget and use bounded catch-up after a suspended tab. Keep arrival and schedule decisions independent of render FPS. If multiple ticks are encoded in one command buffer, supply each tick via independent parameter offsets or derive substeps in WGSL. Rewriting the same uniform for every encoded tick before one submission can give all ticks the final value.
- Suggested state fields are current floor and node, edge progress, destination, next appointment, activity phase, and ride assignment. Start with walking and dwelling. Add queue, board, ride, and exit states in the next milestone. Define buffer strides with constants shared by allocation and packing. Use stable IDs as deterministic tie-breakers.
- Add an HH:MM display, day number, daylight tint, and night window lighting. Let the same clock drive both routine changes and lighting. Check a daily cycle at normal speed and with a development time advance.
- **Checkpoint** — With elevators temporarily disabled in a same-floor fixture, follow a named agent from home to work and later to a shop or bar. Show other agents sharing some activities but leaving at different times. Pause and reset must work at any point, including midnight.

## 3. Implement four shared elevators

Give each side a marked landing near the central plaza. Treat the current door masks as a static geometry prototype. Start with four shafts, one cab per shaft, and a landing for each cab on every floor. All four serve every floor. To go from one side to another, an agent can ride its chosen cab and walk from the destination landing, or transfer at a shared lobby when a route calls for it. Cabs keep their physical shafts. If a later layout uses staggered service, encode it in an explicit served-floor table, generate geometry from that table, and test that all floors and sides stay connected.

- Use one authoritative cab state per shaft: continuous height, current stop, next stop, direction, door phase, dwell timer, and occupancy. Begin with a predictable sweep that responds to demand, then tune service based on queue metrics. Express door phases as closed, opening, open, and closing. Render shaft shells statically, and draw moving cabs and landing panels as dynamic instances derived from cab state.
- Use a bounded queue at each landing and a separate waiting area when a queue is full. Initial implementation can use GPU demand bins by shaft, floor, and direction plus compact per-cab rider slots. Split demand collection, cab advancement, and boarding/exit into ordered passes. Use deterministic FIFO or a documented fairness rule. A full cab leaves the remaining people queued. Limit boarding to the open phase after disembarking, and extend dwell while granted agents cross the threshold.
- A world position on a ride derives from the cab transform and the rider slot. A floor change commits at exit. Doors open only at the cab's stopped landing, and the cab moves only once doors close. Navigation should prefer nearby appropriate landings and let the route continue from the actual exit, including a transfer walk if needed.
- Define capacity and dwell as design parameters in city time. Test demand at 1,024, 32,768, and 65,536. Stagger shifts, use same-floor jobs for part of the population, and tune capacity or cycle duration so peak queues eventually clear. Surface queue sizes, longest waits, utilization, and stuck riders in debug mode.
- **Checkpoint** — Trace one commuter from a home entrance on one floor to a work entrance on another. Watch queue, door open, board, travel, door open, exit, and resume walking. Repeat with a full car, simultaneous calls, two sides and two floors, a lobby transfer, and reset mid-ride. Verify occupancy, queues, and riders reset together.

## 4. Scale, verify, and land the phase

Start with a 1,024-agent development preset and a two-floor test fixture. Grow to 12 floors before benchmarking the default and maximum populations. Use cheap silhouettes in the overview and richer figures on an isolated floor if vertex cost warrants it. Measure before adding spatial bins, indirect draws, or compaction. Separate walking traffic from parked or indoor populations in debug counts so a fall in street density is explainable.

- Run deterministic checks for graph connectivity, edge clearance, all elevator landing pairs, and a complete seeded day. Verify the same seed and tick produce the same logical state after reset, with camera changes and floor isolation interleaved.
- Test density changes while running and paused. Riders removed by decreasing density must release seats and queue slots. Increasing density should initialize newly active IDs predictably and keep IDs stable. Test throttling or tab suspension and resume.
- In Chromium, verify WebGPU startup, orbit and zoom, all floor controls, pause, speed, reset, city time, visible door/cab state, and a narrow viewport. Record adapter, resolution, population, and measured frame timing. A displayed FPS counter alone does not establish rendering throughput.
- Capture daylight and nighttime overviews and a close terrace view showing a foreground promenade, a garden or bar, and a working elevator entrance. Compare the dusk silhouette to the concept sheet. Update the README and explain the simulation limits. Keep the prototype runnable at each checkpoint.
- Leave a small development inspector for a stable agent ID showing activity, destination, current floor, and expected next appointment. This is the useful seam for a later fictional investigation scenario. Treat mission rules and player interactions as a separate phase after the city works.
