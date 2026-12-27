# Laser Maze

A browser puzzle for class. Students aim a laser, rotate mirrors, and later use portals so the beam reaches the target.

## Open it on a Chromebook

1. Open `index.html` in Chrome, or serve this folder and visit the page.
2. Start at level 1. Aim the laser, then use mirrors and obstacles from level 3.
3. A level is complete only when the beam hits the target.
4. Progress is saved in the browser, so a student can close the page and continue later.

No install is required.

## What students do

- Aim the laser with the gold handle or the aim slider
- Rotate a mirror with the blue handle or the rotate slider
- Place mirrors from the tray when a level gives them
- Use portals on later levels: the beam enters one ring and leaves the other
- Open **Levels** to replay any level they have unlocked

There are 100 levels. Levels 1 and 2 teach aiming. From level 3 the routes change: different starting sides, several walls, and mirrors. By level 30 the paths are longer. Portals start at level 45, and some entrance portals sit behind the laser. Later levels mix those pieces in different orders.

## Local preview

From the `laser-maze` folder:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
