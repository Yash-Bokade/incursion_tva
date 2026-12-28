# RASTA / Junction Lab

[Run the sim](https://yash-bokade.github.io/incursion_tva/) · [Follow the ambulance](https://yash-bokade.github.io/incursion_tva/?emergency=1) · [Make a map](https://yash-bokade.github.io/incursion_tva/#maps)

I wanted to see what happens when one road has 21 vehicles waiting and the next busiest has 8. Why make the first road wait for its turn?

And yeah, roads here in India don’t always meet at 90°. Draw the junction you actually get stuck at.

## Try it

- Set **Vehicle seed** or hit **Shuffle** for different arrivals. Same settings + same seed = same traffic. Try [seed 42](https://yash-bokade.github.io/incursion_tva/?seed=42). The default is 27.
- Click **Office rush** to switch scenarios. Use **− / +** to change lanes. Try dusk, then hit the sun icon for daylight. Space pauses the run. The arrow keys jump five seconds when the page has focus.
- **Simulation settings → Emergency priority**. It’s right below Adaptive / Fixed-time. Hit Play to follow the first ambulance. Pick **04:49** under the map for the fire engine. Same traffic, different signals. Hit **Emergency wait** under the map, then move across the chart to compare both plans at the same second.
- **Map Studio → New map**. Draw a road, then cross it with another. You’ll get traffic lights. Join two segments end to end and you get a bend. Select the joint to add a light, or pick a crossing to make a roundabout.
- Hit **Run in 3D**. Try **Skewed corridor**, pick junction 2 and hit **Focus**. Drag to orbit, scroll to zoom, hit **Top view** to look straight down. Save keeps a map in this browser. Export JSON to take it with you.
- Try **4-way / 3 lanes / Office rush**. Hover over a road in **Signal status** to see where it can turn. Check **Turn details** at 01:55, then jump to 03:43. The priority rule needs more than 10 stopped vehicles and at least 1.75× the second-largest queue.

## Run it on your machine

Download and extract the repo. Open a terminal in that folder. With Python 3 installed, pick your command.

| System | Command |
| --- | --- |
| Windows (PowerShell) | `py -3 -m scripts.play` |
| macOS | `python3 -m scripts.play` |
| Linux | `python3 -m scripts.play` |

Open [localhost:8028](http://127.0.0.1:8028/) if the browser doesn’t pop up. Ctrl+C stops it. Keep `TVA Demo.html` next to `index.html` for the replay data.

The engine name is at the top. **SUMO replay** covers the standard layouts and the 4-way, 3-lane Office rush emergency demo. Custom maps and settings without a recording use the **Browser model**, which serves one road per junction at a time. Fuel and CO₂ are estimates.

## Live SUMO

Want SUMO to calculate a fresh run with your own settings? Use Python 3.11+ and Node 22.12+ on a machine with a [SUMO 1.29 wheel](https://pypi.org/project/eclipse-sumo/1.29.0/#files). That includes x64 Windows, Apple silicon on macOS 15+ and glibc 2.28+ Linux on x64 or ARM64.

Build the frontend once with `npm ci --prefix frontend` and `npm run build --prefix frontend`.

**Windows**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.launch
```

**macOS and Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m backend.launch
```

For a custom SUMO run, save the exported file as `map.json` here. Use the same Python command with `-m scripts.custom map.json` in place of `-m backend.launch`. Give it two connected open ends for traffic. Press Play in SUMO GUI. This run uses SUMO’s own junction rules.

Updating Pages? Rebuild the frontend. If you changed the emergency scenario, refresh it with `python -m scripts.emergency`. Then run `python -m scripts.pages` and commit the generated `index.html`.
