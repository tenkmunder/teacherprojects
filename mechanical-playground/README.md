# Mechanical Playground · Levers

A browser workshop for a Grade 8 mechanical-systems unit. Students walk a student avatar to a lever bench, then place a first-class lever, move the fulcrum, change the load, and read the force, distance, and speed tradeoff.

This folder is levers only. Ramps, gears, pulleys, and screws are not part of this station.

## Open it on a Chromebook

1. Open `index.html` in Chrome, or serve this folder and visit the page.
2. Walk with the arrow keys, WASD, the on-screen buttons, or by tapping the floor.
3. At the lever bench, choose **Operate lever**.
4. Drag the plank, fulcrum, load, or effort handle, or use the sliders.
5. Choose a heavier or lighter crate, then press **Push to lift**.
6. Use **Back to workshop** to walk again.

No install is required.

## What students can explore

- Walk to the lever station
- Move the lever and its fulcrum
- Place the load and the effort
- Compare 10 N, 25 N, 50 N, and 100 N loads
- See effort force, load, effort arm, load arm, and mechanical advantage
- See how far the effort and the load travel for the same lift

The page uses an ideal lever: no friction, and the beam’s own weight is ignored.

## Local preview

From the `mechanical-playground` folder:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
