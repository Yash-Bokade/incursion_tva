# TVA Junction Lab

[Open the simulator](https://yash-bokade.github.io/incursion_tva/) · [Map Studio](https://yash-bokade.github.io/incursion_tva/#maps)

**Map Studio** starts with a diagonal five-way, a roundabout and three skewed crossings. Pick a layout or **New map**. Draw between two points, drag points to adjust angles, or select a segment to add a bend or change lanes. Select a junction to change its type. **Save** stores a named copy in this browser. **Preview traffic** illustrates routes only.

## Run locally

From NixOS WSL with the built frontend, open [localhost:8027](http://localhost:8027).

```bash
cd "/mnt/d/Yash bokade/incursion_tva" && nix-shell --run tva
```

For a custom SUMO run, **Export JSON** to Downloads. From the project directory, replace the filename below as needed. Leave at least two connected open ends for arrivals and exits. Press Play in SUMO GUI.

```bash
nix-shell --run 'python -m scripts.custom "/mnt/c/Users/Yash/Downloads/Diagonal five-way.json"'
```

Custom runs use synthetic trips and SUMO's built-in junction rules. The dashboard and offline **TVA Demo.html** replay the standard adaptive and fixed-time scenarios.

## Try these experiments

- Choose **4-way**, **3 lanes**, **Office rush** and **Adaptive**. At 01:55, D can use every exit, B can turn to C and C can turn to D.
- Open **Turn details → Next priority**. At 03:43, A has 21 stopped vehicles and the runner-up has 8. A goes before D. Priority requires more than 10 stopped vehicles and at least 1.75× the next-largest queue. The regular order resumes after one jump.
- Choose **School rush**. Select a solo walker, pair, trio or family and click **Watch crossing** to zoom to their zebra crossing. A pedestrian phase holds all vehicles on red.
- Enable **Sensor outage**, scrub to 02:00 and compare adaptive and fixed timing in **Comparison**. Both plans use the same scheduled traffic.

**View in SUMO** opens the selected run on the server desktop with WSLg. Alternatively, download and extract the ZIP, then open **TVA.sumocfg** in SUMO GUI. The native replay includes vehicles and recorded signals. Pedestrians are modeled in Python and shown in the dashboard.

## Rebuild

From the repository root with Node and Python installed, run `npm ci --prefix frontend && npm run build --prefix frontend && python -m scripts.pages`. Commit the generated root `index.html` with the source. Keep `.nojekyll` and `TVA Demo.html` beside it. Rebuild the index whenever the offline archive changes.
