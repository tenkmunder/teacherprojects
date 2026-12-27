# Mechanical Playground · Workshop

A browser workshop for a Grade 8 mechanical-systems unit. Students walk a student avatar to a station, then explore levers and pulleys.

This folder currently has levers and pulleys. Ramps, gears, and screws are not part of this workshop yet.

## Open it on a Chromebook

1. Open `index.html` in Chrome, or serve this folder and visit the page.
2. Walk with the arrow keys, WASD, the on-screen buttons, or by tapping the floor.
3. At the lever bench, choose **Operate lever**. Move the fulcrum, change the load, and press **Push to lift**.
4. At the pulley frame, choose **Operate pulleys**. Change the load and the number of supporting strands, then press **Pull the rope**.
5. Use **Back to workshop** to walk again.

No install is required.

## What students can explore

**Levers**
- Move the lever and its fulcrum
- Place the load and the effort
- Compare 10 N, 25 N, 50 N, and 100 N loads
- See effort force, load, effort arm, load arm, and mechanical advantage

**Pulleys**
- Choose 1, 2, 3, or 4 supporting strands
- Change the load
- See effort force, mechanical advantage, load rise, and rope pulled

The page uses ideal machines: no friction, and the beam or pulley weight is ignored.

## Local preview

From the `mechanical-playground` folder:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
