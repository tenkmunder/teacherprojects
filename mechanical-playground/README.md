# Mechanical Playground · Station

A browser workshop game for a Grade 8 mechanical-systems unit. Students make a crew member, watch a short station intro, then walk a large space station. A setup moves the job forward only when the machine does what the job asks. The math stays on screen.

## Open it on a Chromebook

1. Open `index.html` in Chrome, or serve this folder and visit the page.
2. Make a character: male or female, hair colour, shirt colour, pant colour, and a name.
3. Watch the intro, or skip it.
4. Walk with the arrow keys, WASD, the walk pad, or by tapping the floor. The camera follows the crew member.
5. Finish the job in the open bay. The next door opens, and the station map shows where to go.
6. On a station, the controls sit on the machine picture. Change the setup, try the lift or the pull, and read why the job passed or what still needs to change.

No install is required. The character and job progress stay in the browser on that Chromebook. Use **Restart game** to begin again from the first bay. After a restart, keep the same character or remake the look.

## Jobs

**Class 1 levers** — fulcrum between the load and the effort. Three jobs: lower the effort force, raise the load far enough, and lift a heavier crate.

**Class 2 levers** — load between the fulcrum and the effort. Three jobs, including a wheelbarrow setup and a job where the hands must travel farther than the load.

**Class 3 levers** — effort between the fulcrum and the load. Three jobs where the load must travel farther or faster than the hands.

**Pulleys** — four jobs after the lever jobs. Students mount fixed pulleys on the beam and movable pulleys on the load, thread the rope from a tie to their hand, and choose how much rope to use. Each job limits the pulleys and rope available, and some require pulling down. The last job pulls the station hatch up. More than one pulley setup can finish that hatch job.

A job can be finished in more than one setup when several setups meet the goal.

The page uses ideal machines: no friction, and the beam or pulley weight is ignored.

## Local preview

From the `mechanical-playground` folder:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
