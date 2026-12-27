# TVA / Junction Lab

[Run the sim](https://yash-bokade.github.io/incursion_tva/) · [Make a map](https://yash-bokade.github.io/incursion_tva/#maps)

I wanted to see what happens when one road has 21 vehicles waiting and the next busiest has 8. Why make the first road wait for its turn?

And yeah, roads here in India don’t always meet at 90°. Draw the junction you actually get stuck at.

## Try it

- **Map Studio → New map**. Draw a road, then cross it with another. You’ll get traffic lights. Join two segments end to end and you get a bend. Select the joint to add a light, or pick a crossing to make a roundabout.
- Hit **Run in 3D**. Try **Skewed corridor**, pick junction 2 and hit **Focus**. Drag to orbit, scroll to zoom, click **3D view** to look straight down. Save keeps a map in this browser. Export JSON to take it with you.
- Try **4-way / 3 lanes / Office rush**. Check **Turn details** at 01:55, then jump to 03:43. The priority rule needs more than 10 stopped vehicles and at least 1.75× the second-largest queue.

## Run it on your machine

Download and extract the repo. Open a terminal in that folder. With Python 3 installed, pick your command.

| System | Command |
| --- | --- |
| Windows (PowerShell) | `py -3 -m scripts.play` |
| macOS | `python3 -m scripts.play` |
| Linux | `python3 -m scripts.play` |

Open [localhost:8028](http://127.0.0.1:8028/) if the browser doesn’t pop up. Ctrl+C stops it. Keep `TVA Demo.html` next to `index.html` for the replay data.

Custom maps run a browser traffic model with independent signals. Standard layouts replay recorded SUMO runs with walking groups. Fuel and CO₂ are estimates.

## Live SUMO

Want to change the vehicle mix, send an ambulance through or test the green wave? Use Python 3.11+ and Node 22.12+ on a machine with a [SUMO 1.29 wheel](https://pypi.org/project/eclipse-sumo/1.29.0/#files). That includes x64 Windows, Apple silicon on macOS 15+ and glibc 2.28+ Linux on x64 or ARM64.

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

Updating Pages? Rebuild the frontend, then run `python -m scripts.pages` and commit the generated `index.html`.
