# RASTA

[Run RASTA](https://yash-bokade.github.io/incursion_tva/) · [Follow an ambulance](https://yash-bokade.github.io/incursion_tva/?emergency=1) · [Draw a map](https://yash-bokade.github.io/incursion_tva/#maps)

One road has 21 vehicles waiting. The next busiest has 8. Why make the first one wait for its turn?

I built RASTA to try that out. Pick a junction, throw some traffic at it and see how adaptive signals do against a fixed timer.

## Try this

- **Office rush** starts at 01:55. Open **Turn details** and jump to 03:43. A queue can get priority when it has more than 10 stopped vehicles and at least 1.75 times as many as the next busiest road.
- **Vehicle seed** controls arrivals. Try [42](https://yash-bokade.github.io/incursion_tva/?seed=42), hit **Shuffle**, then put 42 back. Keep the other settings the same to repeat the traffic. Click a reading under the map to compare both runs.
- **Emergency priority** lets you follow an ambulance. In the linked demo, click **04:49** for the fire engine. Switch to **Fixed-time** and see how long it waits.
- **Map Studio** lets you draw the crossing you actually get stuck at. Cross two roads for lights, join them end to end for a bend, or select a junction to make a roundabout. Hit **Run in 3D**. **Save** keeps it in this browser. **Export JSON** takes it with you.

Drag to orbit, scroll to zoom, press Space to pause. The moon on the map changes the street lighting. The half-shaded circle in the header changes the app theme.

## Run locally

[Download the ZIP](https://github.com/Yash-Bokade/incursion_tva/archive/refs/heads/main.zip) and extract the whole folder. Keep `TVA Demo.html` beside `index.html` for the recorded traffic.

| System | From the project folder |
| --- | --- |
| Windows | Double-click `start.cmd`. In PowerShell use `.\start.cmd`. |
| macOS | `python3 -m scripts.play` |
| Linux | `python3 -m scripts.play` |

With Python 3, the launcher opens [localhost:8028](http://127.0.0.1:8028/). If that port is busy, use the address printed in the terminal. Ctrl+C stops the server. On Windows, `.\start.cmd check` shows which mode will start.

No Python? Open `index.html` directly. Windows does this automatically when it can’t find Python. The browser simulates traffic locally.

**SUMO replay** uses recordings for supported settings with seed 27. Other seeds and custom maps use the **Browser model** on the website. It runs one approach at a time per junction. Fuel and CO₂ are estimates.

## Live SUMO

For fresh SUMO runs, use Python 3.11+, Node.js 22.12+ and a platform supported by [the SUMO package](https://pypi.org/project/eclipse-sumo/1.29.0/#files). Build the frontend once.

```sh
npm ci --prefix frontend
npm run build --prefix frontend
```

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.cmd live
```

**macOS and Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m backend.launch
```

**NixOS on WSL**

With the frontend built, run this from the mounted project folder and open [localhost:8027](http://localhost:8027/).

```sh
nix-shell --run tva
```

To try your own map in SUMO GUI, export it as `map.json` in the project folder. Leave at least two connected open ends. Run your environment’s Python with `-m scripts.custom map.json` and press Play. SUMO handles the junction rules for this run.

```sh
nix-shell --run 'python -m scripts.custom map.json'
```

## Updating GitHub Pages

Rebuild the frontend, run `python -m scripts.pages` and commit the generated `index.html`. If you changed the emergency demo, run `python -m scripts.emergency` before rebuilding the page.
