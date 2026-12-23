# TVA Junction Lab

Run this from NixOS WSL and open [localhost:8027](http://localhost:8027).

```bash
cd "/mnt/d/Yash bokade/incursion_tva" && nix-shell --run tva
```

For instant offline playback, open **TVA Demo.html** in a desktop browser.

## Try these experiments

- Choose **4-way**, **3 lanes**, **Office rush** and **Adaptive**. At 01:55, D can use every exit, B can turn to C and C can turn to D.
- Open **Turn details → Next priority**. At 03:43, A has 21 stopped vehicles and the runner-up has 8. A goes before D. Priority requires more than 10 stopped vehicles and at least 1.75× the next-largest queue. The regular order resumes after one jump.
- Pick **5-way** and **3 lanes**. Drag to orbit, scroll to zoom and click **3D view** for a plan. Letters run clockwise from north. The numbers below them count queued vehicles.
- Switch to **8-way** and **4 lanes**. Watch left and right turns. Even layouts also have straight routes. Adaptive control scores compatible turns by lane order, intended exit, vehicle load and waiting time. Fixed timing serves one road at a time.
- Choose **School rush**. Select a solo walker, pair, trio or family and click **Watch crossing** to zoom to their zebra crossing. A pedestrian phase holds all vehicles on red.
- Enable **Sensor outage**, scrub to 02:00 and compare adaptive and fixed timing in **Comparison**. Both plans use the same scheduled traffic.

**View in SUMO** opens the selected run on the server desktop with WSLg. Alternatively, download and extract the ZIP, then open **TVA.sumocfg** in SUMO GUI. The native replay includes vehicles and recorded signals. Pedestrians are modeled in Python and shown in the dashboard.

Synthetic traffic only. Lane counts are per direction. Playback starts at 01:55. Reset returns to 00:00.

