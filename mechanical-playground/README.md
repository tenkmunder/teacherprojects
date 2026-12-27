# Mechanical Playground · Levers

A browser station for a Grade 8 mechanical-systems unit. Students place a first-class lever, move the fulcrum, change the load, and read the force, distance, and speed tradeoff.

This folder is levers only. Ramps, gears, pulleys, and screws are not part of this station.

## Open it on a Chromebook

1. Open `index.html` in Chrome, or serve this folder and visit the page.
2. Drag the plank to move the lever on the bench.
3. Drag the fulcrum, load, or effort handle, or use the sliders.
4. Choose a heavier or lighter crate, then press **Push to lift**.

No install is required.

## What students can explore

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
