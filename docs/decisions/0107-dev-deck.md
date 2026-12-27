# ADR 0107: The deck, one place under the game for everything `sausage dev` shows

- **Date:** 2026-12-26
- **Status:** Proposed
- **Builds on:** [ADR 0008](0008-build-run-dev.md), [ADR 0010](0010-record-and-loop.md), [ADR 0013](0013-pictures-of-play.md), [ADR 0029](0029-window-and-cursor.md), [ADR 0037](0037-typography-precision-font-cooking-and-studio-harness.md), [ADR 0042](0042-game-dev-commands-and-domain-tape-records.md), [ADR 0057](0057-dev-request-and-reply.md), [ADR 0074](0074-core-and-optional-modules.md), [ADR 0087](0087-decision-trace.md), [ADR 0093](0093-visual-editor.md)
- **Would amend, once accepted:** [ADR 0011](0011-ask-the-player.md) (the card), [ADR 0020](0020-live-timeline-and-rolling-dvr.md) (the F8 strip), [ADR 0030](0030-dev-perf-hud-and-flight-recorder.md) (the F9 HUD), [ADR 0085](0085-state-inspector.md) (the F10 panel)

## Open questions (all three answered by the user on 2026-12-26, as recommended)

1. **What happens to the state tree of F10?** It lies over the right side of the game. It could stay there, or become a third part of the open deck beside the tape and the console. **Answered: a part of the deck.** Otherwise one panel still covers the game.
2. **May the collapsed line cover the game in fullscreen?** Either the game loses 6 pixels of height, or the line lies over its lowest 6. **Answered: over them,** only while collapsed. The game then has the size of the whole window, which is what one collapses the deck to see. As the window never grows (below), this now holds in a window too.

The user also decided on 2026-12-26: **the deck never changes the size of the window.**
3. **May the deck take the key left of 1 (`` ` `` or `~`) from the game?** F1 to F12 are the runner's already. This is the first ordinary key. **Answered: yes,** except while the game takes text. F2 opens the console too, for a game that needs the key and says `console_key = false`.

## Context

### What there is

`sausage dev` can do a lot, and little of it can be seen or guessed. Each tool came with a key and a look of its own:

| Today | Where | What is wrong |
| --- | --- | --- |
| A yellow or red bar over the top 1/40 of the picture, a red dot, a blue line | `present` in [kept.blood](../../packages/runner/src/kept.blood) | Covers the game, says nothing in words |
| The card of `ask` | [ask.blood](../../packages/runner/src/ask.blood) | Covers the lower middle of the game |
| The strip, F8 | [timeline_hud.blood](../../packages/runner/src/timeline_hud.blood) | Covers the lower part of the very picture one stopped to look at |
| The perf HUD, F9 | [perf_hud.blood](../../packages/runner/src/perf_hud.blood) | A second view of the same ticks |
| The state tree, F10 | [state_panel.blood](../../packages/runner/src/state_panel.blood) | Covers the right side |

Nothing in the window names F8, F9 or F10, so whoever has not read `sausage guide dvr` does not find them. An agent can ask for a recording and nothing else: it cannot say one sentence to the person who plays, or point at a place. A person can only answer by playing. There is no console.

What the design can rest on, all checked in the code:

- **The parts exist.** The runner keeps 30 seconds with a checkpoint every 60 ticks ([dvr.blood](../../packages/runner/src/dvr.blood)), and the spans, counters and log lines of the same ticks. It reads any path of the state at any kept tick ([ADR 0085](0085-state-inspector.md)).
- **Everything is placed in window pixels from the top left.** The size a game is told is `view_w` and `view_h` of the polled input, which `sausage_sdl_poll_input_after` ([sdl3_shim.c](../../packages/sdl3/csrc/sdl3_shim.c)) fills from the size of the screen image. The runner passes them to the game's `draw` ([frame.blood](../../packages/runner/src/frame.blood)), and pictures and videos take theirs from there too ([pictures.blood](../../packages/runner/src/pictures.blood), [video.blood](../../packages/runner/src/video.blood)). `render.add_overlay` ([session.blood](../../packages/render/src/session.blood)) draws over all that the game drew, wherever it is. It takes only upright rectangles and glyphs, so it cannot draw a slash, a stroke or a clipped list. The ordered list of [ADR 0036](0036-ui-stage-transforms-canvas-and-fx.md) (`ui.DrawList`) can.
- **The size is input.** A tape keeps `view_w` and `view_h` for each run of ticks ([tape.blood](../../packages/runner/src/tape.blood)), so a tick that runs again has the size it had.
- **The panels are written in OpenMono already,** cooked by [make_dev_font.ts](../../tools/make_dev_font.ts).

### What others do

- **Godot** puts the running game inside the editor, with pause (F9) and frame advance (F10) in a bar over it, and by default at the project's fixed resolution. [Its manual](https://docs.godotengine.org/en/4.7/tutorials/editor/game_embedding.html) says that window mode changes do not work while embedded. Two reports show what this costs: [`set_size` that does nothing any more](https://forum.godotengine.org/t/window-size-no-longer-modifiable-since-4-4/104705), which the writer traced to embedding, and [keys of the game that end up in the open script](https://github.com/godotengine/godot/issues/106285). *Adopted: a bar with names on its buttons beside the game. Rejected: a game in somebody else's window. Learned: the calls that size the window, and who has the keyboard, need rules and tests.*
- **Unreal's Rewind Debugger** scrubs what was recorded, and [records only after a click on Record, or by itself while its window is open](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-rewind-debugger-in-unreal-engine). *Adopted: the playhead over tracks. Rejected: having to know beforehand. Our DVR always runs.*
- **Unreal's console** completes only what was registered, and shows a variable's help [when one types `?` after its name](https://dev.epicgames.com/documentation/unreal-engine/console-variables-cplusplus-in-unreal-engine?lang=en-US). *Adopted: every command is declared with its help. Rejected: help that one has to ask for. It is in the list of suggestions.*
- **Unity** shows its [statistics as an overlay in the top right of the Game view](https://docs.unity3d.com/6000.4/Documentation/Manual/RenderingStatistics.html). *Rejected: over the game.*
- **Tomorrow Corporation's** tools rewind a game by copies of its heap. Their author [answers under the post](https://tomorrowcorporation.com/posts/how-we-make-games-at-tomorrow-corp-our-custom-tools-tech-demo) that going on another way from an earlier moment was never worth building for them. *We have that already (F5 while held) and keep it, as one button.*

The evidence is thin. These are manuals and single reports, and none says how often people use such tools. The layout comes from a clickable mockup that the user went through and changed over several rounds, with real footage and values of Ragball. That is one person's judgement of a mockup, not of a tool in daily use.

## Decision

![Stills of the mockup: drawing while held, the console, a crash, and a question over the collapsed line](../images/0107-dev-deck.jpg)

*Stills of the mockup. The game, its events and values are real, the agent's words and the error are made up. Where a still and the text differ, the text counts.*

Everything that `sausage dev` shows goes into **the deck**, a strip along the bottom of the window. The game has the rest, and nothing covers it, with three exceptions: the one line of an `ask`, drawings that somebody asked to see, and the collapsed line (question 2).

| Placement | |
| --- | --- |
| `packages/deck` *(new)* | Ring 1, Dev tier, `caps: []`, zero FFI, no services. Layout, hit areas, the table of commands, marks. A value goes in, and a `ui.DrawList` and actions come out. It joins the list in `dev_in_ship` ([build.blood](../../packages/cli/src/build.blood)) and Ring 1 in `AGENTS.md` |
| `packages/sdl3` | Ring 2, Core. How many rows at the bottom are the host's, and where clicks are. None in a game that ships |
| `packages/render` | Ring 1, Optional. An overlay may be a `UiDraws` list too, and the scene can have a part of the screen (section 2) |
| `packages/runner` | Ring 2, Dev. Sets that number, fills in the deck's value, carries out its actions. `timeline_hud`, `perf_hud`, `state_panel` and the card go away as the deck takes over what they did |
| `packages/cli` | Ring 1, Dev. `sausage say`, `sausage notes`, `sausage console` |
| Reload tier | Outside the ladder. The deck belongs to the runner and outlives every build. A change to it needs a new `sausage dev` |

No game API, `HOT_ABI` or take format changes. What `sdl3` and `render` gain does nothing until a host asks for it.

### 1. Three sizes

Lengths are at an ordinary density. They are multiplied by the display's scale and rounded to whole pixels.

| Size | Height | Shows |
| --- | --- | --- |
| Collapsed | 6 | A line of slashes across the window |
| Bar | 32 | State, transport, the last seconds, the agent's message, tools |
| Open | 32 and its parts | The bar, and under it the tape, the console or the state, or the tape above one of the two. And a row for messages while there is one: an error, a note one writes, or words that do not fit the bar |

F1, a click on the slashes, or the arrow at the right end goes between collapsed and the size before. The first `sausage dev` in a project starts with the bar. After that it starts as it was left (`.sausage/dev/deck.json`). `sausage dev --deck line|bar|open|off` says otherwise. Headless it is `off`, unless asked for.

### 2. The game's part of the window

**The window keeps its size, whatever the deck does.** Nothing here asks the desktop for another size. When the deck gets taller, the game gets that much less height, as in any resize, and gets it back when the deck gets smaller. The deck leaves the game at least 240 units, and shows less of itself when there is no room for that. Collapsed, the game has the whole window, and the line lies over its lowest 6 units.

The deck is at the bottom, so the game's corner stays at (0, 0) and **no coordinate has to be moved**.

**The split is made in the shim of `sdl3`, not after the poll.** `sausage_sdl_reserve(ctx, rows, areas)` says how many rows at the bottom the game loses, and in which rectangles clicks are the host's: the deck, the collapsed line and the row of an `ask`, of which the last two cost the game no rows. The runner sets it before the first build is loaded, and after that only between two frames. All that tells a game about its window is there already, so all of it follows one number:

- **Size.** The poll makes the split, from the image last acquired, as `view_h` is made today. `view_h`, the height in `window_state`, `Resized` and what `Host.facts` derives from it are that less the reserved rows. The whole frame keeps this split. Should the image acquired for it have another size, the frame is drawn at the size of the poll from the top left, with ground on what is left, and the next poll has the new size. `Resized` comes with the first poll in which the game's size is another, also when only the deck changed. A minimized window keeps the last split. In one too low for the bar and 240 units, the deck is as when collapsed.
- **Pointer.** The shim keeps button edges in order, each with its place (`SgPointerEdge`, one batch a poll), and tests them against the rectangles last shown. The pointer has one owner. The first button that goes down decides, and all buttons, motion and the wheel are the owner's until every button is up. With none down, it is whoever it is over. While the game owns it, a place on the deck is told as the nearest one in the game's part. While the deck does, the game is told (-1000, -1000), as when there is no mouse. A press that no tick has seen yet keeps the place where it went down, however many polls pass. Losing the focus ends every press.
- **Capture.** A click on the deck does not give a waiting game its cursor mode back. A cursor confined to the window is confined to the game's part, and again whenever that changes. `hold_cursor` lifts every mode: locked, confined and hidden.
- **Keys and text.** Who has the keyboard is told to the shim before it works out the game's bindings, not taken away after. Keys, letters and pasted text that still wait carry whose they are, and those of the one who lost the keyboard are dropped. The runner keeps what the game last asked of text input. While the deck has the keyboard, a game that calls `set_text_input` each tick, as `ui` tells it to, changes only that note.
- **The first load and builds that take over** get a whole input frame from the shim, with size and owners as above. Today the first load comes before any poll, and [seats.blood](../../packages/runner/src/seats.blood) makes a new frame only when the seating changed.

`set_rect` and `set_mode` pass through as they are. They are about the window, and a game that asks for 1280 x 720 gets a window of that size, of which the open deck has its part. So exclusive modes, maximized and fixed windows need no rule.

**Three sizes that are not the same.** A tick has the size that was recorded with it. The picture on the screen has the size there is now, also while an older tick is shown or loops, as today. Pictures have the size of what they are of. A video has a size of its own for the picture, and its ticks keep theirs. Today `Tape.show_at` writes the video's size over all of them, which slice 1 mends, as Ragball for one reads it in a tick. Whether the deck is open is never input, but the height it leaves is, as `view_h` always was. `Window` and `Host` tell of now and are not on a tape, so a rule that reads them does not repeat, with or without a deck.

**The scene has the size of the game's part, not of the screen.** Today the renderer sizes its targets by the whole image. With a deck in it, a render scale below 100% would round the game's edges another way, and bloom and blur would take in what is under the deck. So `render` gets the same number of rows: scene and effects are made at the game's size, and only the last pass puts them on the screen, in the game's part of it. The picture is then the one of a window of that size, at every render scale. That holds for all that has a path of its own to the screen: scene, effects, both kinds of UI, glyphs, masks (whose stencil stays as large as the screen) and a frame without a viewport. The deck is drawn after it, opaque, with a viewport of the whole screen.

`look`, pictures and videos draw again without the deck, and are of the game alone. `sausage look --window` is new, for tests and for agents who help with it. The image of a window cannot be read back, so the next frame is composed into a target instead, by the same passes, at the screen's size and render scale, then read and copied to the window.

### 3. The state, in a word and in slashes

The deck stays neutral grey. The first row begins with construction slashes, 8 wide, that carry the colour. The word beside them always says the same, so nothing depends on seeing the colour.

| Slashes | State |
| --- | --- |
| Grey | `Playing`. `Recording 3.2 s` has a red dot before the word |
| Yellow, still | `Held`, at a tick of the past or the newest |
| Yellow, moving | `Looping`, or replaying while held |
| Blue | An agent asks, or shows something. Collapsed: a message is unread |
| Grey, still, with the word `Editing` | The editor is open |
| Red | `Crashed`, or `Build failed` while the build before goes on |

The first that holds, in this order: `Crashed`, `Build failed` (also for assets that were refused), editing, held or looping, recording, the agent, playing. So the agent never hides what the game is doing, and an open `ask` has blue of its own in its row. The collapsed line has the colour alone. F1 shows the word.

**A crash** opens the tape, with the error in the message row. The game stays stopped, and its last picture is shown at its own shape in the space there is (section 6). Without any, there is ground and the error. Nothing runs again by itself, so a fixed build goes on from the last good tick as today. F8, `Look 1 s before` or a click on the tape goes back into the past, which starts the game anew there. A trap says no file and line today, only words. When a diagnostic has a place, a click copies `file:line`. A failed build changes the word and the slashes and opens nothing, as it happens all the time while somebody edits.

The colours are in one table in `packages/deck`: ground `#2b2c2a`, wells `#212220`, raised `#3a3b38`, lines `#454642`, ink `#eeede6`, dim ink `#a5a59b`, yellow `#f0b429`, red `#e2402b`, blue `#58a6f2`. Names, values, ticks and what one types are in OpenMono. Buttons, labels and messages are in Barlow Semi Condensed (500, 600, 700). Both are under the SIL Open Font License 1.1 and are cooked by `make_dev_font.ts`, with their license texts beside them. The runner gets the folder of fonts in place of one file, and `ui` gets a public way to write one line in a proportional face without allocating, as `ui.Mono` does for its cells. Corners are square.

### 4. The bar

From left to right: slashes, state and its button, frames per second (while held: how long ago, and the tick), the last seconds as a small tape that one can click, the agent's message with `Show me`, then `Draw`, `Tape`, `State`, `Console` and the arrow. Each button shows its key. In a narrow window it drops, in this order, the words of keys, the small tape and the frame rate. State, message and arrow stay.

| Key | While playing | While held |
| --- | --- | --- |
| F1 | Collapse, or back | the same |
| F2, `` ` `` | Console | the same |
| F3 | `Show me`, while a message has something to show | the same |
| F4 | Editor ([ADR 0093](0093-visual-editor.md)). Its card goes into the message row | the same |
| F5 | Record, loop, stop ([ADR 0010](0010-record-and-loop.md)) | Play from here |
| F7 | Draw (holds first) | Draw |
| F8 | Hold | Go live |
| F9, F10 | Tape, state | the same |
| Left, Right, Home, End | the game's | One tick, 60 with Shift, first, last |
| Space, L, T | the game's | Replay up to the newest tick, and again to stop where it is; loop the marked part; trail |
| `[`, `]`, -, =, Enter | the game's | Mark a part, zoom, save it as a take |

**An open `ask` has F5, F6 and F7** until it is answered, as today. `Record`, `Play from here` and `Draw` are grey for that time, also for the mouse.

**Who has the keyboard.** The game, until somebody clicks into a field of the deck or opens the console. Then the deck has all of it, the field shows a caret, and the game gets the release of every key it held. Escape, or a click on the game, gives it back. So does all that hides the field: F1, closing its part, or the editor. While held, the keys above are the deck's, and the game sees none, as today. The deck's use of text input ends with putting back what the game had asked for.

**Who gets a key** is one function, asked once a frame. The first that wants it has it, until it is up:

1. a field of the deck that has the caret, all but F1 to F12,
2. F1, always,
3. F4 and the editor, while it is open: then F3 and F5 to F10 do nothing and say so,
4. an open `ask`: F5 to F7, and SELECT with A, B, Y,
5. drawing, then the deck while held: the table above. Escape or F7 ends drawing and keeps what was not sent,
6. the deck while playing: F2, F3, F5, F7 to F10, and `` ` `` unless the game takes text or says `console_key = false`,
7. the game.

A key that somebody above the game took does not reach the game's bindings either. Today a game that binds F5 gets both, and `dev.key_taken` warns of it. The warning stays, and now says that the key is missing. Raw pads go the same way: today a game that seats its own pads still sees the buttons of an answer, as they come after `Ask.key`.

When the deck needs the mouse and the game has it locked, all that opens or holds lets the cursor go (`hold_cursor`). A click on the game gives it back while the game plays, also with the tape still open. Escape does so only from a field, as otherwise it is the game's. Pads stay the game's while somebody types. Commands of the console join the runner's queue and keep the order of [ADR 0057](0057-dev-request-and-reply.md), section 3: one `request` a frame, and what follows it waits.

### 5. The tape

One set of lanes over one playhead takes the place of the F8 strip and the F9 HUD:

- **Events:** marks, cues, windows, areas and decisions, with pins where somebody drew (blue `A` for the agent, yellow `Y` for you).
- **Frame cost:** each tick against 16.7 ms. What is said of drawing is processor time, and the game's and the deck's share of handing over the frame cannot be told apart. It is labelled so. `This frame` lists the parts of the shown tick with what is usual for each, and has the switches for channels. It stands at the right of the console, or opens with a click on this lane.
- **Game speed:** the clocks.
- **Watched values:** `watch players[0].boost` adds a lane, and its × removes it.

**Lanes of watched values do not pretend.** The state of every tick is not kept ([ADR 0085](0085-state-inspector.md) says why). While the game plays, watched paths are read together, as often as the F10 panel looks now: ten times a second at most, and a twentieth of the time at most. For the past before that there are the checkpoints, whose state is there as text, one a second unless the project says otherwise. A lane draws a dot for each value it has and a step between them, never a slope. The value at the playhead is always the true one, as the game is at that tick.

**Filling in** runs one stretch between two checkpoints again, and only while held. It is a function beside `state_after` ([state_read.blood](../../packages/runner/src/state_read.blood)) with the same refusals: another build, loads since, an open connection, bytes that were not kept, a stopped game. It puts the game back as `state_after` does, without running `on_reload`. The one exception is a tick that traps on the way, which ends that instance: then the game goes back as after any trap, with `on_reload`, and the lane says so. A tick that played well once does this only when it does not repeat. It never starts by itself: a click on `Fill in` runs the stretch in sight, one a frame, and any key stops it. What was filled in belongs to its build and past (`Past { build, turns }`) and goes with them. Where a tick cannot run again, the lane has a gap that says why. A game that wants every tick live has `Telemetry.counter`.

**Trail** draws where a watched position was in the ticks around the playhead. It works for a value with numbers `x`, `y` and `z`, through the camera of each viewport, and only while held.

**What the old panels could do has a place:**

| Was | Is |
| --- | --- |
| F8: decisions in force at the shown tick | While held, a list at the right of the tape, whoever decided last first |
| F8: `[`, `]`, zoom, Enter, F5 | The same keys |
| F8: windows that overlap, events for each tick, what is under the mouse | The Events lane, which grows to as many rows as it needs, up to six |
| F9: spans within spans, gauges, the warning of allocations | `This frame` |
| F9: channels, log level, text size | `This frame`; `perf` and `log` in the console; `sausage dev --text` |
| F9: log lines | `This frame`, until the console has them |
| F10: tree, folding, search, the star, what changed, compare with this | The state part, with the same functions of `observe`. The star adds a lane, before there is a console |
| `--timeline`, `perf hud`, `[dev.panels]` | Still read. They open the part that took over. `state.json` keeps `perf` and `state_panel` for one release beside `deck` |

### 6. `say`: an agent's words and drawings

```sh
sausage say "It clips the wall here" --at 23410 --arrow 0.61,0.40,0.55,0.48 --label 0.61,0.38,"inside the wall"
sausage say "Is the jump better now?" --wait
sausage say --wait 7f3a-12
sausage say --clear 7f3a-12
```

- **It never stops or covers the game.** The words appear in the bar. `Show me` holds the game, goes to the tick and shows the drawing. Without `--at` or marks there is nothing to show, only `Reply`. Collapsed, the line turns blue.
- **The newest message is in the bar.** The last 50 are in the console, and their pins on the tape for as long as their ticks are kept. `--at` a tick that is not kept is `dvr.out_of_range`, before anything is shown.
- **Each message has an id,** the session and a number, which `say` prints. `--wait` with words waits for the reply to that message, and `--wait ID` goes on waiting for it. It ends with the reply, or after 100 seconds with exit code 4, as `ask` does, and a reply that comes later is kept for the next `--wait ID`. `--wait` alone works while one message is open, and else is `say.which` with their ids. `say` posts first and prints the id at once, also with `--wait`, so a wait that is cut off can go on. Replies are on the disk, so `--wait ID` finds one after `sausage dev` started again too. Without one, an id of an earlier session is `say.gone`. `--clear` takes an id or `--all`, and whoever waits for that message gets `say.cleared`.
- **A pin knows its past:** session, build, `turns` and tick. When that moment was played over or is no longer kept, `Show me` is grey and says so, and never shows the drawing on another past. Marks without `--at` belong to the tick shown when the message comes in, and the answer names it.
- **It is only text.** No part of it is ever run as a command or opened as a link. A message has 400 characters at most, and what a font does not have is shown as a box.

**Marks** are one Blood type, `deck.Mark`, for both sides: `Pen { points }`, `Arrow { from, to }`, `Ring { at, radius }`, `Box { rect }`, `Label { at, text }`. A radius is a part of the height, and a ring is round. A box is x, y, width, height, and `--bbox` takes left, top, right, bottom as `sausage frame` prints them. The flags above are the short form of it, `--marks FILE` takes a JSON list, and `sausage guide say` has both. Places are parts of the game's picture, from 0 to 1. `--in 1280x720` takes pixels of a picture that size instead, such as those of `sausage look` or the boxes of `sausage frame` ([ADR 0105](0105-frame-projection.md)). A number above 1 without `--in` is refused with that as the fix, and one that is not finite always. A message has 64 marks and 2,048 points at most. They go to the runner as a file, not in a line of its input.

**A drawing keeps its shape of picture.** When the deck opens, the game's part gets flatter, a camera shows other things in it, and marks would point beside what they mean. So while a drawing is shown or made, the game's picture has the size the drawing was made on. The game draws for that size, and the runner shows what it submitted smaller, as large as fits, from the top left, with plain ground beside it. This is what `shoot` ([pictures.blood](../../packages/runner/src/pictures.blood)) does for `look`: all of it is scaled alike, also UI in fixed pixels, and it is drawn at the smaller size, not resampled. For this, `Frame` in [kept.blood](../../packages/runner/src/kept.blood) also notes the size, the tick and the past it was drawn for, so that a crash and a picture never take them from the input of now. The marks are then where they were. A drawing shows at its tick. When the game goes on from there, it goes after a second, and the picture fills its part again.

### 7. Notes: a person's drawings and words

F7 holds the game and shows `Pen`, `Arrow`, `Label`, `Undo`, `Clear`. Ink is yellow, the agent's is blue. `Undo` and `Clear` touch only what was not sent. `Send` writes `.sausage/dev/notes/<id>/`:

- `note.json`: id, tick, text, the marks, the message it replies to, build, size of the picture,
- `picture.png` as the game was, and `marked.png` with the marks, as an agent sees pictures better than coordinates. The runner writes raw pixels and `sausage dev` makes the PNG, as for `look`,
- `take/`: the last five seconds before that tick, as `dvr export` saves them. Where that is refused, the note is sent without it and says why.

The folder is written under another name and renamed when it is whole, so nobody reads half a note. `sausage notes` prints those nobody has read, `sausage notes --wait` does the same and waits only when there is none, and both take `--json`. Whoever prints a note has claimed it, by renaming it to `read/<id>`, so of two agents one gets it. A claimed note is still there under `--all` and by its id, should the reader have died. `--keep` looks without claiming. **A reply is not a note.** It goes to `.sausage/dev/replies/<message id>/`, which only `say --wait ID` reads, now or later. `sausage notes` names a reply that nobody took, with the command to get it, and does not claim it. Notes are files, so they outlive `sausage dev`. Only the `sausage dev` that takes the project's requests ([ADR 0057](0057-dev-request-and-reply.md)) has messages and notes, and in another the buttons say so. **An agent is not told by itself**: nothing can wake one that has ended its turn. So `ask`, `say`, `look`, `loop wait` and `request` say `notes: 1` in their answers while some are unread, and the bar says `Sent, not read yet` until one is. The 20 newest are kept, and unread ones always.

### 8. `ask` in one line

The card becomes one row, as wide as its words, that sits at the left on top of the bar, or of the collapsed line. It is the only thing that comes up by itself.

| | F5 | F6 | F7 |
| --- | --- | --- | --- |
| Asked | Record | Send the last 10 s | Skip |
| Recording | Stop | Start over | |
| Repeating | Send | Again | Skip |

F5 always goes on, F6 does it again, F7 skips, as in [ADR 0011](0011-ask-the-player.md). New is F6 in the first row: often the thing has just happened. It takes the 600 ticks up to now, or what is kept if that is at least 60. First it looks whether they can run again, saves them as a take, and starts the loop with them. From there all is as after `Stop` and `Send`: the first pass makes the pictures, and then the answer goes out. Until the loop starts, a step that fails leaves the game where it was and the question open, with the reason in the row. After that it is a repeating take like any other, and a trap or a picture that cannot be written ends as it does today after `Send`. It is not offered without a DVR, after a crash, or when the ticks cannot run again. On a pad it is SELECT + B. Words that do not fit in the row end in `…`, and the whole text is in the message row, which F1 shows.

The row is 34 high and covers that much of the picture's lower left while it is there. `[dev.deck] ask = "top"` in `sausage.toml` puts it at the upper edge, for a game with its own things at the bottom.

### 9. The console

A log, and a line to type in. Suggestions stand right over the prompt with their help, Tab completes, and paths of the state complete with their values. A click on a line of the log goes to its tick, and lines after the playhead are dimmed. The log has the game's `Telemetry.log`, builds, diagnostics and messages.

**One table describes every command**: name, arguments with their kinds, help, key, button. The bar, the suggestions, `sausage guide console` and the CLI are made from it, so a command cannot exist without its help, and a test compares the table with what the runner carries out. A slice adds the rows of what it builds. It has `hold`, `resume`, `back`, `step`, `goto`, `watch`, `unwatch`, `trail`, `loop`, `take`, `draw`, `hide`, `perf`, `log`, and `request`, which passes the rest of the line to the game's own `on_request` ([ADR 0057](0057-dev-request-and-reply.md)). There is no shell, and no command that sets a value: a state is changed by the game's own words, as before.

`sausage console "goto 412"` does the same from outside and answers when it is done. `sausage console --list` prints the table. Both people and agents write what is meant: `goto 412`, `goto -2s`, `back 2s` and `step 60` are read, an unknown word is `console.unknown_command` with `did_you_mean`, and a time or tick that is not kept names the nearest that is.

### 10. The commands, in one table

| | `say` | `notes` | `console` |
| --- | --- | --- | --- |
| Flags | `--at`, `--pen`, `--arrow`, `--ring`, `--box`, `--bbox`, `--label X,Y,TEXT` (all after the second comma is text), `--marks FILE`, `--in WxH`, `--wait [ID]`, `--clear ID` or `--all`, `--timeout` | `[ID]`, `--all` (read ones too), `--keep`, `--wait`, `--timeout` | `"COMMAND"`, `--list`, `--outcome ID`, `--timeout` |
| `--json` | `ok`, `id`, `tick`, `shown` (`bar`, `line` or `off`), `reply` | `ok`, `notes: [note]`, each with its folder, `read` and `claimed_at` | `ok`, `id`, `command`, `tick`, `held`, `result` |
| 0 | Taken, or the reply came | Printed, also none | Done |
| 1 | Refused, with the diagnostic | the same | the same |
| 2 | Wrong words | the same | the same |
| 4 | No reply in time, with the command to go on waiting | the same | the same, and whether it may still happen. `--outcome ID` asks again without doing it again, as in [ADR 0057](0057-dev-request-and-reply.md) |

`--timeout` is 100 seconds for a person and 10 for the runner. The three are new words in `VERBS`, and `sausage new` tells of them in the `AGENTS.md` it writes. `notes` in the answers of other commands is there only when it is not 0. `[dev.deck]` in `sausage.toml` has `ask` and `console_key`.

### 11. How it meets the invariants

- **Game-agnostic:** the deck knows ticks, paths, records and pictures. Fields of a game appear only as paths that somebody typed.
- **Rings:** `packages/deck` needs nothing. All windows, files and clocks are the runner's.
- **Postel's Law:** sections 6 and 9. Every refusal is a `core.Diagnostic`.
- **Zero allocations:** layers, lanes and rows are kept and cleared. A frame of the bar in which only numbers change, and the split of the input, allocate nothing (`@budget(max_heap_allocs: 0)`).
- **Dual parity:** `deck.Mark` and a note are Blood types with `std.Json`. Flags and files make the same values.
- **Observability:** `deck` in `.sausage/dev/state.json` has its size, word, colour, both rectangles, who has the keyboard, the open parts, messages, unread notes, and what the last frame of it cost. `sausage look --window` shows it.
- **Ship and dev:** `check.ship_imports_dev` refuses `packages/deck` in a game.

### 12. When something is missing

| | |
| --- | --- |
| No window | No deck. `say` is refused with `say.no_window`, as `ask` is. `console` works, but for what needs somebody to look |
| `--deck off` | Nothing of the deck is drawn but the row of an `ask`. F1 brings the bar. Messages wait and are told of in the terminal |
| `--dvr 0` | No tape of the past. Hold works at the newest tick; `goto`, `back` and pins are `dvr.empty` |
| Crashed | Reading and the tape work. What needs ticks to run is `dvr.game_stopped`, until somebody goes back into the past |
| Editor open | The bar says `Editing`. The tape and drawing wait, as they do today |

## Rollout

Each slice is complete and leaves `sausage dev` usable. A slice takes out what it replaces.

| Slice | Scope / files | Needs | Acceptance proof | State |
| --- | --- | --- | --- | --- |
| 1 | `packages/deck` with bar, slashes, collapsing and the table of commands; the reserved rows and pointer edges in `sdl3`; the scene's part and draw lists as overlays in `render`; who gets a key; pointer and keys for tests outside the editor; fonts; `look --window`; removes banner, dot and loop line | — | Tests with a made-up window: a press that crosses the edge within a poll, two buttons, lost focus, locked and confined mouse, a build that takes over with the mouse on the deck, a game that sets text input each tick while somebody types in the deck, a long paste while the keyboard changes hands, a resize between poll and draw, two polls without a tick, each at densities 1, 1.5 and 2. `Resized` once for each change of the game's size. **The window has the same size after every action of the deck.** A tape in which the deck opened and closed repeats tick for tick with it collapsed, and as a video. `dev_proof --deck` compares the image as shown with one of a window of the game's size: the same pixels at 100% and at 67%, with bloom and blur, masks, glyphs, and once without a viewport. Allocation budget. By hand on X11, Wayland and Windows | planned |
| 2a | Tape with events, frame cost, clocks, decisions and `This frame`; removes the F8 strip and the F9 HUD | 1 | What `hud_tests.blood` and `dev_proof` say of F8 and F9 holds of the tape, row for row of the table in section 5. 30 s with 32 events a tick are all there; with 96 the tape says how many were lost. The cost is no more than the strip and the HUD now, measured before and after | planned |
| 2b | Watched values from looks and checkpoints; the state tree as a part; removes the F10 panel | 2a | Each dot is the value in `states.jsonl` of the same ticks. What `dev_proof --state` says of F10 holds of the part | planned |
| 2c | Filling in, trail | 2b, takes repeat | A gap for each refusal of `state_after`. State, physics, mixer, loads and checkpoints are the same after filling in as before. A tick that traps on the way leaves a game that plays. A key stops it within one stretch. The trail lies on the watched thing in each viewport | planned |
| 3a | `say` with words, F3, `Reply` in a line of its own, marks, `--wait` | 1 | A test for each refusal; two agents that wait at once each get their own reply; a late reply; a pin whose past was played over; control characters and 400 letters; `dev_proof --deck`: `Show me`, and the mark lies on the same thing of the picture with the deck collapsed and open; the editor's card in the row | planned |
| 3b | `ask` as a row, and the last 10 s | 1, takes repeat | The checks of ADR 0011 on the row; the last 10 s end in a take that loops, with pictures; each failure before the loop leaves the question open; at the upper edge; pads, also in a game that seats its own | planned |
| 4 | Drawing and notes; `sausage notes` | 2a, 3a, takes repeat | `dev_proof --deck` draws, undoes, sends; two `sausage notes --wait` at once and one gets it; neither gets a reply; a note cut off while it is written is never seen; `note.json` read back gives the same marks; a note without a take says why | planned |
| 5 | Console, `sausage console` | 2b, 4 | Every row there is by then runs, from the console and the CLI, with the same answer; two requests typed at once keep their order; completion of paths; the game sees no key typed there and no key stuck | planned |

“Takes repeat” is not a slice of this. A bug by which takes of Ragball go another way than their recording is being looked at apart from this (`fix/deterministic-take-replay`). It has to be on `main` before the slices that name it.

## Alternatives considered

- **A window that grows with the deck:** the game would keep its size. The first draft had it. The user refused it: a window that changes its size by itself is bad to use, and each desktop would do it another way.
- **Panels over the game, better drawn:** less work, and no split of the window. But the picture is what one stops to look at, and the lower edge is where many games have their own things.
- **A second window:** covers nothing either, and could stand on another display. But it hides behind the game, needs a second swapchain in `sdl3`, takes the focus from the game with every click, and Wayland does not let us place it. The deck's layout would allow one later.
- **The game drawn into a target and shown smaller:** the game would keep its size in fullscreen too. But every pixel would be resampled, which is wrong for judging a picture, and every mouse position would need moving.
- **The deck at the side or on top:** moves the game's corner, so mouse, cursor, text area and viewports all need an offset. A strip on the side also changes the shape of the picture more on wide displays.
- **A tool in the browser or terminal:** more room and easier text. But one has to look away from the game, and it cannot draw on the picture. All that the deck knows is in the CLI as JSON for whoever wants to build one.
- **The whole bar in the colour of the state:** tried in the mockup. The user found it garish, and the slashes tell the same.
- **Letting `say` pop up:** an agent that says much would then cover the game. Only a question may.
- **Showing one mono font everywhere, or a bitmap font:** both tried. Labels got too wide, and bitmap letters looked dated and do not scale.

## Limits & risks

- **Pre-mortem, sizes:** one path still tells the game the window's full height, and a HUD sits half under the deck. *The split is made in one place, the shim, and `state.json` shows both rectangles.*
- **Pre-mortem, keys:** the console keeps the keyboard, and the player thinks the game hangs. *A caret and a coloured field show who has it, a click on the game gives it back, and a test looks for stuck keys.*
- **Pre-mortem, nobody reads the notes:** a person draws, sends, and the agent has long ended its turn. *The bar says that it was not read. More than that we cannot do from here.*
- **Pre-mortem, the deck costs frames:** the tape changes what it measures. *What it takes to prepare is a span of its own (`ui_overlay` in `render`). Its share of the handing over and of the GPU is not, and slices 1 and 2a measure it with the deck open and off.*
- **With the deck open the game is not as high as when it ships.** At 1280 x 720 the bar leaves 688, and the tape about 520. Collapse it to judge a layout. That is the price of a window that keeps its size and a game that nothing covers.
- **A game that reads `view_h` in its rules** gets another height when the deck opens. That is a resize, which such a game has to bear anyway.
- **Text for people is English,** as in the rest of the tools, and there is no screen reader support.
- **Not measured yet:** all costs of the deck.

## As built
