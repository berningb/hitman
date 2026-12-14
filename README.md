# Social Fabric — The Loom

A WebGPU crowd study of a 12-floor miniature city with six glass elevators spread across all four sides of the outer promenade. Two cabs serve floors 01–05, two serve 05–09, and two serve 09–12. Longer trips transfer on floors 05 and 09. Residents walk to the landing, wait for a cab traveling toward their destination, board through its doors, and move with the cab. They get off when the cab stops, walk from the landing onto the promenade, and continue toward their appointment. Click Latest arrival to inspect the last destination floor. Each cab has nine standing positions. The live panel shows reserved passenger positions and completed rides.

Open [the live storyboard](http://127.0.0.1:4173/storyboard) on the default server to browse resident schedules, workplaces, animation cycles and the building catalog. Use a WebGPU-capable browser.

Run with Node.js from this folder:

```sh
npm start
```

Open http://127.0.0.1:4173 in a WebGPU-enabled browser. The project has no external dependencies or assets.

Right-drag the canvas or use the arrow keys to orbit. Scroll, press + or −, or use the viewport buttons to zoom. Choose a floor to isolate it. Adjust the time scale from 0.25× to 3×.

Build or upgrade housing to add residents. Each resident has a home, a lifestyle, and a job when a reachable position is available. Residents commute on their own floor until elevators open access to other floors. Use the Hand tool to click a resident for their lifestyle, job, home, and usual outing, or click a building to inspect occupancy and open the build menu.

The Gun tool uses the optional Scope magnifier. Shots kick the view slightly and use varied synthesized audio. Solid walls and elevator glass show different impact marks, which clear on reset. Nearby residents react to an impact or collapse by running home, sheltering inside a building, or leaving the floor by elevator.

The repeating facade, colored bands, and woven patterns take inspiration from [Richard Nadler’s ArchiTextures](https://superrare.com/curation/exhibitions/richard-nadler-architextures). The stacked-city brief is in `CITY_SIM_HANDOFF.md`.

