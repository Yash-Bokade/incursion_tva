# RASTA — Responsive Adaptive Signal & Traffic Assistant

> **Team Name: TVA**  

> **INCURSION 2027 · Survival City [SC-2]** — Real-time adaptive traffic signal control, mixed-traffic microsimulation, emergency preemption, and 3D visualization for Indian junctions, built on **Eclipse SUMO**, **FastAPI**, **React**, and **Three.js**.

[Live Demo](https://yash-bokade.github.io/incursion_tva/) · [Follow an Ambulance](https://yash-bokade.github.io/incursion_tva/?emergency=1) · [Open Map Studio](https://yash-bokade.github.io/incursion_tva/#maps)

---

## Why RASTA?

Fixed-time traffic signals waste green time on empty approaches while queues spill back on busy roads—especially at Indian junctions where **two-wheelers, auto-rickshaws, cars, and buses** share road space without strict lane discipline.

**RASTA** runs **matched 10-minute (`600 s`) simulations** under identical synthetic arrival schedules—comparing **Adaptive** signal control against a **Fixed-time** baseline across wait time, queue length, pedestrian delay, throughput, emergency response delay, estimated fuel usage, and CO₂ emissions.

---

## Key Features

- **Indian Mixed-Traffic & Sublane Modeling:** Simulates left-hand traffic with lateral sublane movement across **two-wheelers**, **auto-rickshaws**, **cars**, **buses**, and emergency vehicles (**ambulances** & **fire engines**).
- **Protected Multi-Turn Adaptive Control:** Precomputes non-conflicting turn combinations across `4–8` way junctions (`1–4` lanes/direction) so compatible movements across multiple approaches proceed simultaneously without conflicts.
- **Queue Surge Priority Jumps:** Grants out-of-turn priority only when an approach has more than 10 stopped vehicles and at least 1.75× the runner-up queue, preventing consecutive jumps and resuming normal rotation afterward.
- **Emergency Vehicle Preemption:** Detects approaching ambulances and fire trucks, safely shortens non-serving greens after a brief safety minimum, completes amber, all-red, junction clearance, and active pedestrian phases, and unlocks a **3D follow camera** for each dispatch.
- **Corridor Green-Wave Coordination:** Models upstream arterial arrival platoons on a 60-second cycle and extends adaptive arterial green windows to reduce mid-corridor stops.
- **Pedestrian-Aware Safety Intervals:** Groups of 1–4 pedestrians trigger dedicated walk and road-width-scaled clearance phases while capping maximum pedestrian wait time.
- **Sensor Outage Fallback:** Simulates a two-minute north-sensor outage (`02:00–04:00`); adaptive logic detects missing or invalid readings and falls back cleanly to fixed preset timing without interrupting active clearance.
- **Map Studio & Browser Simulation Engine:** Interactive editor to draw custom multi-way roads, bends, signalized crossings, and roundabouts—runnable directly in 3D via the built-in browser model or exported to SUMO GUI.
- **Fuel, CO₂ & A/B Comparison:** Estimates second-by-second fuel usage (`L`) and CO₂ emissions (`kg`), 90-second trend sparklines, side-by-side comparison tables/charts, CSV export, and native SUMO ZIP export.

---

## System Architecture

```mermaid
flowchart LR
    UI["React 19 + Three.js Dashboard<br/>(3D/2D View, Comparison, Map Studio)"] -->|GET /api/run| API["FastAPI Server<br/>(backend/app.py)"]
    UI -->|Offline / Custom Maps| BrowserSim["In-Browser Traffic Model<br/>(network.js, dispatch.js, clearance.js)"]
    UI -->|Range Requests| Archive["Recorded SUMO Replays<br/>(index.html + TVA Demo.html)"]
    API --> Sim["Matched Run Orchestrator<br/>(backend/simulation.py)"]
    Sim -->|TraCI 1.29.0| SUMO["2× Eclipse SUMO 1.29.0<br/>(Adaptive vs. Fixed-time)"]
    Sim --> Ctrl["Adaptive Signal Controller<br/>(backend/controller.py, walkers.py)"]
    Ctrl -->|Protected Phase Masks| Movements["Conflict Graph<br/>(backend/movements.py)"]
    API -->|GET /api/sumo.zip<br/>POST /api/view| Viewer["SUMO GUI & ZIP Exporter<br/>(backend/viewer.py)"]
```

### Repository Structure

| Path | Purpose |
| --- | --- |
| `backend/` | FastAPI server (`app.py`, `launch.py`), adaptive signal controller (`controller.py`), demand & emissions (`demand.py`), conflict graph (`movements.py`), TraCI runner (`simulation.py`), pedestrian tracker (`walkers.py`), SUMO exporter/launcher (`viewer.py`). |
| `frontend/` | React + Three.js UI (`main.jsx`, `Map.jsx`, `scene.js`, `Settings.jsx`, `Queues.jsx`, `Fleet.jsx`, `Playback.jsx`, `Trends.jsx`, `TurnDetails.jsx`, `lighting.js`), Map Studio (`MapStudio.jsx`, `roads.js`, `customScene.js`, `CustomSignals.jsx`), and in-browser traffic simulator (`network.js`, `dispatch.js`, `clearance.js`, `motion.js`). |
| `network/` | Pre-generated radial left-hand SUMO networks (`4x1.net.xml` through `8x4.net.xml`). |
| `scripts/` | Local replay server (`play.py`), GitHub Pages bundler (`pages.py`), offline archive builder (`offline.py`), emergency replay generator (`emergency.py`), network builder (`network.py`), and Map Studio → SUMO runner (`custom.py`). |
| `tests/` | Python unit & live SUMO integration tests (`test_lab.py`, `test_movements.py`, `test_features.py`, `test_play.py`) and Node.js browser-model tests (`clearance.test.mjs`, `emergency.test.mjs`, `network.test.mjs`). |

---

## Adaptive Controller Logic

1. **Approach Demand Scoring:** Evaluates each approach by combining active vehicle count, stopped queue length, mixed-vehicle load weight (heavier vehicles like buses carry higher weight than two-wheelers), and longest vehicle wait time.
2. **Lane-Aware Multi-Turn Selection:** Inspects consecutive vehicles from the stop line backward in each lane and selects the highest-scoring conflict-free combination of turns, prioritizing front-of-queue vehicles, heavier loads, and longer waits.
3. **Timing Bounds & Safety:**
   - **Green durations:** `12–42 s` for Adaptive (`26 s` for Fixed-time).
   - **Emergency minimum green:** `6 s` safety floor before switching phases for an approaching ambulance or fire engine.
   - **Clearance:** `3 s` amber + `3 s` all-red (extended automatically if vehicles are still clearing the junction).
   - **Pedestrians:** `5 s` walk + `14–28 s` clearance depending on road width, with a `75 s` maximum wait guarantee.

---

## Execution Modes

RASTA automatically selects the best available engine based on environment and settings:

| Mode | When Used | Details |
| --- | --- | --- |
| **Live SUMO** | Backend running (`backend.launch`) | Runs two live TraCI-coupled SUMO `1.29.0` simulations for any parameter combination on standard `4–8`-way junctions. |
| **SUMO Replay** | Static / `scripts.play` / `TVA Demo.html` | Serves pre-recorded SUMO runs for standard `4–8`-way layouts (`seed=27`, `mix=balanced`, `intensity=100%`, `corridor=false`) and the default `office-0-4-3` emergency demo. |
| **Browser Model** | Custom maps, custom seeds, mixes, intensity, or `file://` | Runs the JavaScript kinematic/signal model (`frontend/network.js`) directly in the browser with zero backend required. |

---

## Quick Start

### 1. Instant Local Replay / Browser Mode (Zero Setup)

[Download the repository](https://github.com/Yash-Bokade/incursion_tva/archive/refs/heads/main.zip), keep `TVA Demo.html` beside `index.html`, and run:

| OS | Command |
| --- | --- |
| **Windows** | Double-click `start.cmd` (or `.\start.cmd` in PowerShell; `.\start.cmd check` inspects mode) |
| **macOS / Linux** | `python3 -m scripts.play` |

Opens [http://127.0.0.1:8028/](http://127.0.0.1:8028/). If Python is unavailable, open `index.html` directly in a desktop browser to run with the Browser Model.

### 2. Full Live SUMO Backend

**Prerequisites:** Python `3.11+`, Node.js `22.12+` (for building the UI), and [eclipse-sumo `1.29.0`](https://pypi.org/project/eclipse-sumo/1.29.0/).

Build the frontend once:

```sh
npm ci --prefix frontend
npm run build --prefix frontend
```

*(In Windows PowerShell, use `npm.cmd` if `npm.ps1` is blocked by execution policy.)*

**Windows (PowerShell):**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.cmd live
```

**macOS / Linux:**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m backend.launch
```

**NixOS / WSL:**

```sh
nix-shell --run tva
```

Open [http://127.0.0.1:8027/](http://127.0.0.1:8027/).

### 3. Run a Custom Map Studio Export in SUMO GUI

Export a map from **Map Studio** (`#maps`) as `map.json` (ensure at least two connected open endpoints) and run:

```sh
python -m scripts.custom map.json
# or in NixOS/WSL:
nix-shell --run 'python -m scripts.custom map.json'
```

---

## Backend API Reference

| Endpoint | Method | Parameters | Description |
| --- | --- | --- | --- |
| `/api/run` | `GET` | `profile` (`office`\|`school`\|`market`\|`weekend`), `intensity` (`50–150`), `seed` (`0–999999`), `outage` (`bool`), `ways` (`4–8`), `lanes` (`1–4`), `mix` (`balanced`\|`two_wheeler`\|`freight`), `emergency` (`bool`), `corridor` (`bool`) | Returns 601 `[adaptive, fixed]` simulation frames (queues, vehicle states, pedestrians, fleet counts, decisions, 7 metrics). |
| `/api/sumo.zip` | `GET` | Same settings + `mode` (`0` Adaptive, `1` Fixed-time) | Downloads a self-contained `TVA-SUMO.zip` replay (`junction.net.xml`, `traffic.rou.xml`, `view.xml`, `TVA.sumocfg`). |
| `/api/view` | `POST` | Same settings + `mode` (`0`\|`1`), header `X-TVA-View: open` | Launches native `sumo-gui` locally on the host desktop. |

---

## Try These Experiments

- **Queue Surge Priority (`Office rush`, `4-way`, `3 lanes`, `Adaptive`):** Playback starts at `01:55`. Open **Turn details** and jump to `03:43`—Road `A` (`21` stopped vs. `8` on the runner-up) jumps ahead of `D` without breaking the rotation afterward.
- **Emergency Preemption:** Enable **Emergency priority** (or open `?emergency=1`). Follow the ambulance/fire truck (`04:49`) in 3D with flashing lightbars, then toggle **Fixed-time** to compare the emergency wait time.
- **Repeatable Traffic Seeds:** Change **Vehicle seed** (e.g. `42` or click **Shuffle**), then restore `42` to replay identical arrivals across both controllers.
- **Indian Fleet Mixes & Corridor Wave:** Switch between **Balanced Indian mix**, **Two-wheeler surge** (`55%` 2W), and **Heavy & bus corridor** (`20%` bus), and toggle **Corridor green wave** (`60 s` platoon cycle).
- **Pedestrians & Sensor Outage:** In **School rush**, click **Watch crossing** to zoom to zebra crossings. Toggle **Sensor outage** (`02:00–04:00`) and inspect **Comparison** (`#comparison`) to verify safe fallback.
- **Map Studio (`#maps`):** Draw crossings, bends, or roundabouts, click **Run in 3D**, save locally, or export JSON for SUMO.
- **Controls:** Drag to orbit, scroll to zoom, `Space` to pause/play, arrow keys to seek `±5 s`, moon/sun button for street lighting, and header theme switch for light/dark mode.

---

## Testing & Rebuilding Pages

**Run Python unit & SUMO integration tests:**

```sh
python -m unittest discover -s tests -v
```

**Run Node.js browser-model tests:**

```sh
node --test tests/*.test.mjs
```

**Rebuild static GitHub Pages entry (`index.html`):**

```sh
npm run build --prefix frontend
python -m scripts.pages
```

If `scripts/emergency.json` changes, regenerate it first with `python -m scripts.emergency`.
