# Social Fabric — The Loom

A WebGPU crowd study of a 12-floor miniature city with six glass elevators spread across all four sides of the outer promenade. Two cabs serve floors 01–05, two serve 05–09, and two serve 09–12. Longer trips transfer on floors 05 and 09. Residents walk to the landing, wait for a cab traveling toward their destination, board through its doors, and move with the cab. They get off when the cab stops, walk from the landing onto the promenade, and continue toward their appointment. Click Latest arrival to inspect the last destination floor. Each cab has nine standing positions. The live panel shows reserved passenger positions and completed rides.

Run with Node.js from this folder:

```sh
npm start
```

Open http://127.0.0.1:4173 in a WebGPU-enabled browser. The project has no external dependencies or assets.

Right-drag the canvas or use the arrow keys to orbit. Hover over the scene to use the magnifying scope. Toggle it with the Scope button. Click a pedestrian on the floor to trigger the collapse animation. Shots kick the view slightly and use varied synthesized audio. Solid walls and elevator glass show different impact marks, which clear on reset. Glass lets shots reach residents behind it. Nearby residents react to an impact or collapse by running home, sheltering inside a building, or leaving the floor by elevator. Scroll, press + or −, or use the viewport buttons to zoom. Choose a floor to isolate it. Adjust the population from 1,024 to 65,536 agents and the time scale from 0.25× to 3×.

The repeating facade, colored bands, and woven patterns take inspiration from [Richard Nadler’s ArchiTextures](https://superrare.com/curation/exhibitions/richard-nadler-architextures). The stacked-city brief is in `CITY_SIM_HANDOFF.md`.

