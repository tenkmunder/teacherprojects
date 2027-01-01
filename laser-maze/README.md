# Laser Maze

A browser puzzle for class. Students aim a laser, rotate mirrors, and later use portals so the beam reaches the target.

## Open it on a Chromebook

1. Open `index.html` in Chrome, or serve this folder and visit the page.
2. Start at level 1. Aim the laser, then use mirrors and obstacles from level 3.
3. A level is complete only when the beam hits the target and every mirror, portal, and lens has been used.
4. Progress is saved in the browser, so a student can close the page and continue later.

No install is required.

## What students do

- Use the controls under the board to aim the laser, rotate a selected piece, or place a tray mirror
- Click the laser or a piece to select it. An overlay names what you are controlling and how to move it, and the label sits in empty space so the beam, target, and pieces stay visible
- Aim the laser with the gold handle or the aim slider
- Rotate a mirror or lens with the blue handle or the rotate slider
- Place mirrors from the tray when a level gives them
- Use portals on later levels: the beam enters one ring and leaves the other
- Use convex lenses from level 60 and concave lenses from level 80, where all three beams must reach the target
- Open **Levels** to replay any level they have unlocked

There are 100 levels. Levels 1 and 2 teach aiming. From level 3 the routes change: different starting sides, several walls, and mirrors. By level 30 the paths are longer. Portals start at level 45, and some entrance portals sit behind the laser. Convex lenses start at level 60 and bend the beams together. Concave lenses start at level 80 and spread the beams apart, so a convex lens is needed to gather them again.

## Local preview

From the `laser-maze` folder:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
