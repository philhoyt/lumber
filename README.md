# Lumber

Build it from the stock you buy. A 3D planner for projects made of construction
lumber and sheet goods: drag a 2x4 or a sheet of plywood into the scene, cut it
to length and snap it against the other parts. The side panel keeps the cut
list, the sheet layouts and the cost current as you work.

Every part is a piece of stock, so there is no geometry kernel. The model is a
list of boxes. [ARCHITECTURE.md](ARCHITECTURE.md) explains how the pieces fit.

## Run it

The app runs at <https://philhoyt.github.io/lumber/>. GitHub Actions publishes
each push to `main` that passes the checks. To run it yourself, with Node 20 or
later:

    npm install
    npm run dev          # http://localhost:5173

`npm run build` writes a static site to `dist/` that runs from any file host.
It bundles three.js, so it works offline.

## Develop

    npm run check        # typecheck, lint, format check, unit tests, build, e2e
    npm run test:watch   # unit tests on save
    npm run test:e2e     # Playwright over the sample bench (starts the dev server)
    npm run test:coverage
    npm run format       # apply Prettier

Enable the pre-commit hook once per clone. It runs everything in `check` except
the end-to-end tests before each commit:

    git config core.hooksPath .githooks

## Shop drawings

The drawings button in the header opens printable shop drawings: front, right and top
views of the whole model with its overall dimensions, then a sheet per unique part with
its face and edge views, length, width, thickness, miter angles, joinery and fastener
marks, and a hardware list. The drawings use the model's exact sizes, so what is on the
page is what you cut. Print sends the drawings alone to the printer.

## Controls

The keys follow Blender, and the world is Z-up like Blender: X runs left to
right, −Y is the front, Z is up.

The tool strip on the left holds the same actions as buttons, with the key in
each tooltip; the views are on the navigation gizmo in the view's corner. T shows or hides the stock
palette, N the side panel with its Parts and Cut list tabs and the properties
sections. ? opens the full key reference. The sun/moon button switches the
theme.

| Keys                                | What                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------- |
| Right-click                         | Menu with the actions for the part, selection or scene                    |
| Right-click a row in the Parts list | Rename, frame, hide others, group and the rest for that part or group     |
| Click, Shift+click, drag on empty   | Select (a group as one), extend by the same rule, box select              |
| Ctrl+click                          | Toggle the one part under the pointer, even inside a group                |
| A, Alt+A                            | Select all, select none                                                   |
| G                                   | Grab: the selection follows the mouse on the floor plane                  |
| X / Y / Z during a grab             | Move along that axis only; Shift+X / Y / Z: in the plane without it       |
| Type a length during a grab, Enter  | Move that far (`16`, `3/4`, `2'6`)                                        |
| Enter / click, Esc / right-click    | Confirm or cancel a transform                                             |
| R then X / Y / Z                    | Quarter turn; Shift reverses; type an angle after the axis (R X 15 Enter) |
| Drag a ring while rotating          | Turn in 15° steps, Ctrl for 1°; the Part panel shows and sets angles      |
| P while rotating                    | Cycle the pivot: the centre, then each bottom corner (Shift+P goes back)  |
| S, move the mouse or type, Enter    | Scale the cut length with the mouse (grid steps) or set it by number      |
| Drag a handle at a part's end       | Pull that end to meet another part; the end snaps to faces                |
| Fit end A / B (Part panel)          | Cut the end to meet what it points at: miter, bevel and length            |
| Shift+A                             | Add stock at the pointer: recent first, then 1x, 2x, 4x, sheet, Assembly  |
| Shift+D                             | Duplicate and grab the copy; Ctrl+D duplicates with an offset             |
| Ctrl+C, Ctrl+V                      | Copy the selection; paste it into this or another project and grab it     |
| X / Y / Z twice while grabbing      | Move along the part's own axis, snapping to parts in the same plane       |
| Shift+R, then drag                  | Array: copies fill toward the pointer, 16" o.c. or the panel's spacing    |
| X / Y / Z while arraying            | Lock the axis; type a count, or a length to fill; Enter or click keeps it |
| Array (Part panel)                  | The live array's direction, count or span, spacing and mode; Apply bakes  |
| Ctrl+G, Ctrl+Shift+G                | Group the selection into an assembly, ungroup                             |
| Double-click a part                 | Select that one part inside its group                                     |
| Alt+G                               | Drop onto the floor or the parts beneath                                  |
| C, then click two parts             | Center the selection in the gap between them (view or Parts list); Esc    |
| Shift+C, then click two parts       | Space the selected pieces evenly between them; an array keeps its count   |
| B with two parallel parts selected  | A block between them: cut to the gap, flush with their faces, at the end  |
| Ctrl+M then X / Y / Z               | Mirror across that axis through the selection's centre                    |
| F                                   | Fastener markers: click a face to place one, a marker to remove it        |
| H, Alt+H                            | Hide the selection, show everything                                       |
| X or Delete                         | Delete                                                                    |
| Ctrl+Z, Ctrl+Shift+Z                | Undo, redo; in a field too, once Enter has applied what you typed         |
| Ctrl+S, Ctrl+O                      | Save, open                                                                |
| Middle-drag, Shift+middle, wheel    | Orbit, pan, zoom (right-drag pans too)                                    |
| Alt+drag                            | Orbit without a middle button; Shift+Alt pans, Ctrl+Alt zooms             |
| Trackpad switch (header)            | Two-finger drag orbits, pinch zooms, Shift+two-finger pans                |
| Corner gizmo                        | Click an axis to look along it, again for the other side; drag orbits     |
| Numpad 1 / 3 / 7, with Ctrl         | Front / right / top, back / left / bottom (top-row digits too)            |
| Numpad 9                            | Look from the opposite side                                               |
| Numpad 5                            | Perspective or orthographic; axis views are ortho, orbiting returns       |
| E                                   | Exploded view: pull the parts apart to look; slider sets how far          |
| Shift+E, [ / ]                      | Assembly steps: walk the build; the Part panel sets each part's step      |
| Numpad 2 / 4 / 6 / 8, with Ctrl     | Orbit in 15° steps, pan                                                   |
| Numpad + / -                        | Zoom in, out                                                              |
| Numpad . , Home                     | Frame the selection, fit the model                                        |
| D                                   | Dimension labels on each part and the selection's W × D × H               |
| M                                   | Measure: click two points (snaps to corners, edges, faces); Esc           |
| Alt + hover another part            | Distance from the selection to it: the gap, on centre, and straight line  |
| N, T, Tab                           | Toggle the side panel, the palette, both                                  |
| Drag the view's edges               | Resize the palette and side panel; double-click resets; remembered        |
| Up / Down in a length field         | Step by the grid; Shift 1", Ctrl 1/16"                                    |
| Drag a field's label                | Scrub the value with the same steps; Alt-drag the field itself            |
| Esc in a field                      | Put back the value it had and leave the field                             |
| Arithmetic in a length field        | 48 - 3/4, (96 - 2 * 1.5) / 3, 2 ft + 3 1/2; a spaced slash divides        |
| +1/2, -1/2, *2, /3 in a field       | Change what is there; with several parts selected, each one               |
| Arrows, PgUp / PgDn                 | Nudge by the grid step                                                    |

Groups are assemblies: clicking any part in the view selects the whole
group, double-click picks the single part, groups nest, and duplicating a
whole group makes a new group. The Parts list shows groups as expandable
nodes, then loose parts grouped by
stock: click to select, Ctrl+click to toggle one, Shift+click to select the run of
rows from the last click, double-click (or F2) to rename,
drag a row onto a group to move the part into it, onto another loose part to group
the two, or onto the list's background to take it out of its group (a group dragged
onto another nests inside it); stock dragged from the palette onto the list is added,
into the group it lands on,
and the eye to hide or show. Hovering a row highlights the part.

You can drag a part's body to slide it on the floor, or drag the gizmo's
arrows and squares. Drag stock in from the left, or click it to add at the
center. A pinned row at the top of the properties panel names the selection and holds its
actions: drop, duplicate, group, hide, delete. With several parts selected, the Align
buttons make them flush or centred on any axis. With several parts selected the Transform section shows the selection's overall
size along X, Y and Z, and typing a new one stretches the parts to it: a plane cuts
the selection across the middle of that axis, parts across the plane grow longer (the
legs when a bench gets taller, the plates when a wall gets longer), parts beyond it
move with the change (the top rising with its legs), parts before it stay, an
array fitted along that axis refills, so the studs keep their spacing, and an array
with a count spreads, so the shelves stay even. Only lengths,
sheet widths and positions change, so every part is still a piece of stock and the cut
list follows. Angled braces and round stand-ins move whole rather than stretch.

The Assembly submenu at the end of the add menu (Shift+A or right-click) starts a
build from a template: a wall frame (length, height, stud spacing; flat 2x4 plates, end
studs and a stud array fitted to the length), a sheet box (width, depth, height, sheet;
bottom, sides, back and top butt-jointed, the sides over the bottom and top, open at the
front) or a shelf unit (width, depth, height, shelf count; two sides and evenly spaced
shelves). A small dialog asks for the sizes with sensible defaults filled in, and OK
adds the whole thing as a named group standing on the floor at the pointer. Select it
and type a new size in the Transform section to stretch it: the plates grow and the
studs refill, the shelves spread.
Length fields take fractions, feet and inches, millimetres
and arithmetic: `48 - 3/4`, `(96 - 2 * 1.5) / 3`, `2 ft + 3 1/2`. A slash with no spaces
is a fraction (`3/4`, `1-1/2`); with spaces around it, it divides (`48 / 3`). Start
with an operator to change what is there: `+1/2` adds half an inch, `*2` doubles. With
several parts selected the Part section shows their stock and size, says Mixed where
they differ, and applies what you type to each of them, so `-3/4` shortens every stud.

The buy list shows board feet: each board stock lists the board feet in its parts
and in what you buy, using the nominal size (2x4 is 2 × 4; the stock table has
a Nominal column for anything the name does not say), and the total sums lumber
in board feet and sheet goods in square feet. You can price a stock per board
foot instead of per piece, for hardwood. The purchase length defaults to Auto,
which buys the least total length.

Sheet nesting is guillotine: each cut runs edge to edge across the piece it
splits, as on a table saw, and each sheet diagram numbers the cuts in order.
The nester tries three part orders and keeps the one that uses the fewest sheets.

You can tell a sheet part which way its length runs relative to the grain
(Either way, Along the length, Across the length). The nester turns a part
the ways you allow and no other, the cut list marks the direction, and the
diagrams draw grain lines the long way of the sheet. MDF and OSB have no grain,
which the stock table's Grain tick controls.

A reference box is a stand-in for something you are building around: a stereo,
a window, a water heater. Add one from the palette's Reference section or the add
menu, set its length, width and height in the Part section, and design to it. A
reference cylinder is the round kind, a bucket, a pipe or a post: it stands on end,
and you set its diameter and height. Both move, snap and stack like any part and
show up translucent, but are never cut or bought: the cut list, buy list, nesting,
drawings and the overall size ignore them, and the status bar counts them separately.

Boards can carry joinery: Add cut in the Part section adds a dado (across the
width), groove (along the length), rabbet (along an end or edge), notch
(through the thickness into an edge) or chamfer (the corner taken off where a
face meets an end or edge, with a width across the face and a depth down the
edge, equal for 45°), each with its face or edge, position, width and depth.
The 3D view subtracts them and the cut list prints them under the cut.

Boards can have a miter and a bevel at each end: the End cuts rows in the Part
section, one per end, with M for the miter and B for the bevel in degrees from
square. A miter is cut across the width, positive for a short point on the back
edge; a bevel across the thickness, positive for a short point on the top face;
an end with both is a compound cut. The length stays long
point to long point; the cut list prints the angles, the short-point length and
the saw's compound settings, and the 3D view and drawings show the angled ends.
Fit end A or B cuts that end to lie flat on the part or the floor it points at,
an angled kicker meeting the slab say, and brings its long point to touch.

A long edge can be beveled too: the Edge bevels row in the Part section, Fr for
the front edge and Bk for the back, in degrees from square, ripped through the
thickness the whole length. Positive puts the short point on the top face. A 45°
bevel on the back edge of a board makes a French cleat. The width stays long
point to long point; the cut list prints the angle and the width at the short
point, and the 3D view and drawings show the sloped edge. Sheet parts take edge
bevels too, so a plywood cleat works the same way.

Parts that run into each other show red in the view, the status bar counts them
(click the count to select them), and the Part section names what a part runs
into. The check is on the real solids, so a leaning brace or a mitered end is
judged by its cut shape, parts that only touch do not count, and a part sitting
in another's dado, groove, rabbet or notch is where it belongs. Reference
stand-ins are left out, since one placed through the frame is a choice.

The stock table is yours to edit: the gear button in the palette opens it. Change
sizes, purchase lengths, prices and colors, add custom boards or sheets, delete
unused ones, or reset to the defaults. Type metric sizes as `38mm`. The model
file carries the table.

Parts move between projects on the clipboard: Ctrl+C copies the selection, with
the groups it fills and the stock it uses, and Ctrl+V in any project pastes it where
it was and grabs it, so it follows the mouse into place. Stock the other project did
not have is added to its table. Right-click a selection and Save as assembly to keep
it under a name: saved assemblies sit at the bottom of the palette and in the add
menus of every project in the browser, a click adds one at the center, the add menu
puts it at the pointer, and the × in the palette forgets it.

Projects live in the browser: each change saves to the current project a
moment later, and the status bar says Saved. Click the project name in the
header to rename it. Ctrl+O opens the Projects dialog to open, create, duplicate,
rename, delete or import a JSON file; Ctrl+S exports the current project as
JSON. The link button in the header copies a share link: the whole project
compressed into the address, and nothing leaves your browser. Whoever opens it
gets a copy as a new project. In Chrome or Edge the Projects dialog can link a
folder on disk: the app then writes each project there as its own .json file
whenever it saves, moves the file when you rename, and on Import from folder
brings in JSON files it finds there as projects and refreshes a project whose
file changed on disk. Opening a file from the earlier Y-up version
converts it. The cut list exports to CSV and prints.
