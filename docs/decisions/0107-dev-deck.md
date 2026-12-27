# ADR 0107: The deck, one place under the game for everything `sausage dev` shows

- **Date:** 2026-12-26
- **Status:** Proposed
- **Builds on:** [ADR 0008](0008-build-run-dev.md), [ADR 0010](0010-record-and-loop.md), [ADR 0013](0013-pictures-of-play.md), [ADR 0029](0029-window-and-cursor.md), [ADR 0037](0037-typography-precision-font-cooking-and-studio-harness.md), [ADR 0042](0042-game-dev-commands-and-domain-tape-records.md), [ADR 0057](0057-dev-request-and-reply.md), [ADR 0074](0074-core-and-optional-modules.md), [ADR 0087](0087-decision-trace.md), [ADR 0093](0093-visual-editor.md)
- **Would amend, once accepted:** [ADR 0011](0011-ask-the-player.md) (the card), [ADR 0020](0020-live-timeline-and-rolling-dvr.md) (the F8 strip), [ADR 0030](0030-dev-perf-hud-and-flight-recorder.md) (the F9 HUD), [ADR 0085](0085-state-inspector.md) (the F10 panel)

## Open questions (all three answered by the user on 2026-12-26, as recommended)

1. **What happens to the state tree of F10?** It lies over the right side of the game. It could stay there, or become a third part of the open deck beside the tape and the console. **Answered: a part of the deck.** Otherwise one panel still covers the game.
2. **May the collapsed line cover the game in fullscreen?** In a window the deck gets pixels of its own. In fullscreen there are none to add, so either the game loses 6 pixels of height, or the line lies over its lowest 6. **Answered: over them,** only while collapsed and only when the window cannot grow. The game then has its true fullscreen size, which is what one collapses the deck to see.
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
- **Everything is placed in window pixels from the top left.** The size a game is told is `view_w` and `view_h` of the polled input, which `sausage_sdl_poll_input_after` ([sdl3_shim.c](../../packages/sdl3/csrc/sdl3_shim.c)) fills from the size of the screen image. The runner passes them to the game's `draw` ([frame.blood](../../packages/runner/src/frame.blood)), and pictures and videos take theirs from there too ([pictures.blood](../../packages/runner/src/pictures.blood), [video.blood](../../packages/runner/src/video.blood)). `render.add_overlay` ([session.blood](../../packages/render/src/session.blood)) draws over all that the game drew, wherever it is.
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

Everything that `sausage dev` shows goes into **the deck**, a strip along the bottom of the window. The game has the rest, and nothing covers it, with three exceptions: the one line of an `ask`, drawings that somebody asked to see, and the collapsed line in fullscreen (question 2).

| Placement | |
| --- | --- |
| `packages/deck` *(new)* | Ring 1, Dev tier, `caps: []`, zero FFI, no services. Layout, hit areas, the table of commands, marks. A value goes in, and quads, glyphs and actions come out. It joins the list in `dev_in_ship` ([build.blood](../../packages/cli/src/build.blood)) and Ring 1 in `AGENTS.md` |
| `packages/runner` | Ring 2, Dev. Splits the window, fills in the deck's value, carries out its actions. `timeline_hud`, `perf_hud`, `state_panel` and the card go away as the deck takes over what they did |
| `packages/cli` | Ring 1, Dev. `sausage say`, `sausage notes`, `sausage console` |
| Reload tier | Outside the ladder. The deck belongs to the runner and outlives every build. A change to it needs a new `sausage dev` |

No game API, `HOT_ABI`, take format or shipped package changes.

### 1. Three sizes

Lengths are at an ordinary density. They are multiplied by the display's scale and rounded to whole pixels.

| Size | Height | Shows |
| --- | --- | --- |
| Collapsed | 6 | A line of slashes across the window |
| Bar | 32 | State, transport, the last seconds, the agent's message, tools |
| Open | 32 and its parts | The bar, and under it the tape, the console, or the tape above the console. While held, also a row for messages |

F1, a click on the slashes, or the arrow at the right end goes between collapsed and the size before. The first `sausage dev` in a project starts with the bar. After that it starts as it was left (`.sausage/dev/deck.json`). `sausage dev --deck line|bar|open|off` says otherwise. Headless it is `off`, unless asked for.

### 2. The game's part of the window

The deck is at the bottom, so the game's corner stays at (0, 0) and **no coordinate has to be moved**. Only the height the game hears of is smaller. The renderer does not change: the deck is opaque and is drawn last, over whatever a game draws below its edge.

One value, `Split { game, deck }` in whole pixels, is made once a frame, right after the poll. All that tells a game about its window goes through it:

- **Input.** `view_h` is the game's height. A mouse in the deck is told as SDL tells of none, at (-1000, -1000), with no buttons, wheel or motion. A button that went down in the game stays the game's until it is up, also over the deck, and the other way round.
- **The window service** ([window_exports.blood](../../packages/runner/src/window_exports.blood)). `window_state` and `Resized` have the game's size. `set_rect` and `set_mode` add the deck's height, so a game that asks for 1280 x 720 gets a 1280 x 720 picture. A cursor confined to the window is confined to the game's part.
- **`platform.Host.facts`.** `view_h`, and the safe insets that follow from it.

**The window grows, and the game keeps its size.** `--width` and `--height` are the game's. When the deck gets taller, the runner asks the desktop for that much more height, where the display has room and the window is not maximized, tiled or fullscreen. The deck then opens into the height that arrives. What has not come after 250 ms it takes from the game instead. So a desktop that answers late causes no flicker of sizes, and one that refuses (tiling, Wayland) still works. The deck leaves the game at least 240 units of height, and shows less of itself when there is no room for that.

When the game's height does change, it is an ordinary resize, and it is on the tape as such. A loop runs its ticks with the recorded size. Whether the deck is open is never input. Two runs with the same `view_h` go the same way, whatever the deck shows.

`look`, pictures, videos and `sausage frame` stay of the game alone. `sausage look --window` is new and shows the deck too, for tests and for agents who help with it.

### 3. The state, in a word and in slashes

The deck stays neutral grey. The first row begins with construction slashes, 8 wide, that carry the colour. The word beside them always says the same, so nothing depends on seeing the colour.

| Slashes | State |
| --- | --- |
| Grey | `Playing`. `Recording 3.2 s` has a red dot before the word |
| Yellow, still | `Held`, at a tick of the past or the newest |
| Yellow, moving | `Looping`, or replaying while held |
| Blue | An agent asks, or shows something. Collapsed: a message is unread |
| Red | `Crashed`, or `Build failed` while the build before goes on |

When several hold, the lower row wins. A crash opens the tape at the last good tick, with the error, a link to file and line, and `Look 1 s before` in the message row. A failed build changes the word and the slashes and opens nothing, as it happens all the time while somebody edits.

The colours are in one table in `packages/deck`: ground `#2b2c2a`, wells `#212220`, raised `#3a3b38`, lines `#454642`, ink `#eeede6`, dim ink `#a5a59b`, yellow `#f0b429`, red `#e2402b`, blue `#58a6f2`. Names, values, ticks and what one types are in OpenMono. Buttons, labels and messages are in Barlow Semi Condensed (500, 600, 700). Both are under the SIL Open Font License 1.1 and are cooked by `make_dev_font.ts`, with their license texts beside them. Corners are square.

### 4. The bar

From left to right: slashes, state and its button, frames per second (while held: how long ago, and the tick), the last seconds as a small tape that one can click, the agent's message with `Show me`, then `Draw`, `Tape`, `Console` and the arrow. Each button shows its key. In a narrow window it drops, in this order, the words of keys, the small tape and the frame rate. State, message and arrow stay.

| Key | While playing | While held |
| --- | --- | --- |
| F1 | Collapse, or back | the same |
| F4 | Editor ([ADR 0093](0093-visual-editor.md)) | the same |
| F5 | Record, loop, stop ([ADR 0010](0010-record-and-loop.md)) | Play from here |
| F7 | Draw (holds first) | Draw |
| F8 | Hold | Go live |
| F9 / F10 / `` ` `` | Tape / state / console | the same |
| Left, Right, Home, End | the game's | One tick, 60 with Shift, first, last |
| Space, L, T | the game's | Replay up to now, loop the marked part, trail |
| `[`, `]`, -, =, Enter | the game's | Mark a part, zoom, save it as a take |

**An open `ask` has F5, F6 and F7** until it is answered, as today. The buttons that lose their key then show none, and still work with the mouse.

**Who has the keyboard.** The game, until somebody clicks into a field of the deck or opens the console. Then the deck has all of it, the field shows a caret, and the game gets the release of every key it held. Escape, or a click on the game, gives it back. While held, the keys above are the deck's, and the game sees none, as today. The deck's use of text input ends with putting back what the game had asked for. When the deck needs the mouse and the game has it locked, F8, F9, F10 and the console let the cursor go (`hold_cursor`), and playing on gives it back.

### 5. The tape

One set of lanes over one playhead takes the place of the F8 strip and the F9 HUD:

- **Events:** marks, cues, windows, areas and decisions, with pins where somebody drew (blue `A` for the agent, yellow `Y` for you).
- **Frame cost:** each tick against 16.7 ms. `This frame` lists the parts of the shown tick with what is usual for each, and has the switches for channels. It stands at the right of the console, or opens with a click on this lane.
- **Game speed:** the clocks.
- **Watched values:** `watch players[0].boost` adds a lane, and its × removes it.

**Lanes of watched values do not pretend.** The state of every tick is not kept ([ADR 0085](0085-state-inspector.md) says why). While the game plays, watched paths are read together, as often as the F10 panel looks now: ten times a second at most, and a twentieth of the time at most. For the past before that there are the checkpoints, one a second. A lane draws a dot for each value it has and a step between them, never a slope. While the game is held and nobody has touched it for 250 ms, the runner runs one kept second again at a time and fills in its ticks, those in sight first. Where a tick cannot run again (`dvr.not_repeatable`), the lane has a gap that says so. The value at the playhead is always the true one, as the game is at that tick. A game that wants every tick live has `Telemetry.counter`.

**Trail** draws where a watched position was in the ticks around the playhead. It works for a value with numbers `x`, `y` and `z`, through the camera of each viewport, and only while held.

### 6. `say`: an agent's words and drawings

```sh
sausage say "It clips the wall here" --at 23410 --arrow 0.61,0.40,0.55,0.48 --label 0.61,0.38,"inside the wall"
sausage say "Is the jump better now?" --wait
sausage say --clear
```

- **It never stops or covers the game.** The words appear in the bar. `Show me` holds the game, goes to the tick and shows the drawing. Without `--at` or marks there is nothing to show, only `Reply`. Collapsed, the line turns blue.
- **The newest message is in the bar.** The last 50 are in the console, and their pins on the tape for as long as their ticks are kept. `--at` a tick that is not kept is `dvr.out_of_range`, before anything is shown.
- **`--wait`** ends with the person's reply, or after 100 seconds with exit code 4, as `ask` does. `sausage say --wait` alone waits on.
- **It is only text.** No part of it is ever run as a command or opened as a link. A message has 400 characters at most, and what a font does not have is shown as a box.

**Marks** are one Blood type, `deck.Mark`, for both sides: `Pen { points }`, `Arrow { from, to }`, `Ring { at, radius }`, `Box { rect }`, `Label { at, text }`. The flags above are the short form of it, `--marks FILE` takes a JSON list, and `sausage guide say` has both. Places are parts of the game's picture, from 0 to 1. `--in 1280x720` takes pixels of a picture that size instead, such as those of `sausage look` or the boxes of `sausage frame` ([ADR 0105](0105-frame-projection.md)). A number above 1 without `--in` is refused with that as the fix. A message has 64 marks at most, and a line 512 points.

A drawing belongs to a tick and a shape of picture. It shows at its tick and for a second after it, and when the picture has another shape than it was drawn on, the deck says so.

### 7. Notes: a person's drawings and words

F7 holds the game and shows `Pen`, `Arrow`, `Label`, `Undo`, `Clear`. Ink is yellow, the agent's is blue. `Undo` and `Clear` touch only what was not sent. `Send` writes `.sausage/dev/notes/<id>/`:

- `note.json`: id, tick, text, the marks, the message it replies to, build, size of the picture,
- `picture.png` as the game was, and `marked.png` with the marks, as an agent sees pictures better than coordinates,
- `take/`: the last five seconds before that tick, as `dvr export` saves them. Where that is refused, the note is sent without it and says why.

`sausage notes` lists those nobody has read, `sausage notes --wait` waits for the next, and both take `--json`. Reading a note marks it as read. **An agent is not told by itself**: nothing can wake one that has ended its turn. So `ask`, `say`, `look`, `loop wait` and `request` say `notes: 1` in their answers while some are unread, and the bar says `Sent, not read yet` until one is. The 20 newest are kept, and unread ones always.

### 8. `ask` in one line

The card becomes one row, as wide as its words, that sits at the left on top of the bar, or of the collapsed line. It is the only thing that comes up by itself.

| | F5 | F6 | F7 |
| --- | --- | --- | --- |
| Asked | Record | Send the last 10 s | Skip |
| Recording | Stop | Start over | |
| Repeating | Send | Again | Skip |

F5 always goes on, F6 does it again, F7 skips, as in [ADR 0011](0011-ask-the-player.md). New is F6 in the first row: often the thing has just happened. It needs 10 kept seconds that can be repeated, and is not offered otherwise. On a pad it is SELECT + B. Words that do not fit in the row end in `…`, and the whole text is in the message row of the open deck.

The row is 34 high and covers that much of the picture's lower left while it is there. `[dev.deck] ask = "top"` in `sausage.toml` puts it at the upper edge, for a game with its own things at the bottom.

### 9. The console

A log, and a line to type in. Suggestions stand right over the prompt with their help, Tab completes, and paths of the state complete with their values. A click on a line of the log goes to its tick, and lines after the playhead are dimmed. The log has the game's `Telemetry.log`, builds, diagnostics and messages.

**One table describes every command**: name, arguments with their kinds, help, key, button. The bar, the suggestions, `sausage guide console` and the CLI are made from it, so a command cannot exist without its help, and a test compares the table with what the runner carries out. It has `hold`, `resume`, `back`, `step`, `goto`, `watch`, `unwatch`, `trail`, `loop`, `take`, `draw`, `hide`, `perf`, and `request`, which passes the rest of the line to the game's own `on_request` ([ADR 0057](0057-dev-request-and-reply.md)). There is no shell, and no command that sets a value: a state is changed by the game's own words, as before.

`sausage console "goto 412"` does the same from outside and answers when it is done. `sausage console --list` prints the table. Both people and agents write what is meant: `goto 412`, `goto -2s`, `back 2s` and `step 60` are read, an unknown word is `console.unknown_command` with `did_you_mean`, and a time or tick that is not kept names the nearest that is.

### 10. How it meets the invariants

- **Game-agnostic:** the deck knows ticks, paths, records and pictures. Fields of a game appear only as paths that somebody typed.
- **Rings:** `packages/deck` needs nothing. All windows, files and clocks are the runner's.
- **Postel's Law:** sections 6 and 9. Every refusal is a `core.Diagnostic`.
- **Zero allocations:** layers, lanes and rows are kept and cleared. A frame of the bar in which only numbers change, and the split of the input, allocate nothing (`@budget(max_heap_allocs: 0)`).
- **Dual parity:** `deck.Mark` and a note are Blood types with `std.Json`. Flags and files make the same values.
- **Observability:** `deck` in `.sausage/dev/state.json` has its size, word, colour, both rectangles, who has the keyboard, the open parts, messages, unread notes, and what the last frame of it cost. `sausage look --window` shows it.
- **Ship and dev:** `check.ship_imports_dev` refuses `packages/deck` in a game.

## Rollout

Each slice is complete and leaves `sausage dev` usable. A slice takes out what it replaces.

| Slice | Scope / files | Needs | Acceptance proof | State |
| --- | --- | --- | --- | --- |
| 1 | `packages/deck` with bar, slashes and collapsing; `Split` in `runner`; fonts; `look --window`; removes banner, dot and loop line | — | Runner tests: input, `window_state`, `Resized`, `set_rect`, `set_mode`, confined cursor and `Host.facts` all have the game's part, at densities 1, 1.5 and 2; a drag across the edge stays with who began it; a desktop that refuses to grow. A recording made with the deck open repeats tick for tick with it collapsed. `dev_proof --deck` compares `look` with the deck open and off, pixel for pixel, at one game size. Allocation budget. By hand on X11, Wayland and Windows: grow, fullscreen, maximized | planned |
| 2a | Tape with events, frame cost, clocks and `This frame`; removes the F8 strip and the F9 HUD | 1 | What the tests of `hud_tests.blood` and `dev_proof` say of F8 and F9 holds of the tape; 30 s with 96 events in each tick draw within the cost of the strip now, measured before and after | planned |
| 2b | Watched values, filling in, trail; the state tree as a part (question 1) | 2a | A lane compared with `states.jsonl` of the same take: equal wherever it has a dot, gaps where a tick cannot run again. The game's state, physics and mixer are the same after filling in as before. A held game answers a key within one frame while it fills in, or after the one second that runs | planned |
| 3a | `say` with words and marks, `Reply`, `--wait` | 1 | CLI and runner tests for each refusal; control characters and 400 letters; `dev_proof --deck`: say with a tick, `Show me`, the picture of `look --window` has the mark at its place in two window sizes | planned |
| 3b | `ask` as a row, and the last 10 s | 1 | The checks of ADR 0011 on the row; the last 10 s sent as a take that repeats; at the upper edge; pads | planned |
| 4 | Drawing and notes; `sausage notes` | 2a, 3a | `dev_proof --deck` draws, undoes, sends; `sausage notes --wait` returns; `note.json` read back gives the same marks; a note without a take says why | planned |
| 5 | Console, its table, `sausage console` | 2b, 4 | Every row of the table runs, from the console and the CLI, with the same answer; completion of paths; the game sees no key typed there and no key stuck | planned |

Slices 2b and 4 lean on takes and ticks that repeat exactly. A bug by which takes of Ragball go another way than their recording is being looked at apart from this (`fix/deterministic-take-replay`). It should be on `main` before slice 2b.

## Alternatives considered

- **Panels over the game, better drawn:** less work, and no split of the window. But the picture is what one stops to look at, and the lower edge is where many games have their own things.
- **A second window:** covers nothing either, and could stand on another display. But it hides behind the game, needs a second swapchain in `sdl3`, takes the focus from the game with every click, and Wayland does not let us place it. The deck's layout would allow one later.
- **The game drawn into a target and shown smaller:** the game would keep its size in fullscreen too. But every pixel would be resampled, which is wrong for judging a picture, and every mouse position would need moving.
- **The deck at the side or on top:** moves the game's corner, so mouse, cursor, text area and viewports all need an offset. A strip on the side also changes the shape of the picture more on wide displays.
- **A tool in the browser or terminal:** more room and easier text. But one has to look away from the game, and it cannot draw on the picture. All that the deck knows is in the CLI as JSON for whoever wants to build one.
- **The whole bar in the colour of the state:** tried in the mockup. The user found it garish, and the slashes tell the same.
- **Letting `say` pop up:** an agent that says much would then cover the game. Only a question may.
- **Showing one mono font everywhere, or a bitmap font:** both tried. Labels got too wide, and bitmap letters looked dated and do not scale.

## Limits & risks

- **Pre-mortem, sizes:** one path still tells the game the window's full height, and a HUD sits half under the deck in one window mode. *The split is one value, slice 1 tests every call in `window_exports.blood` against it, and `state.json` shows both rectangles.*
- **Pre-mortem, keys:** the console keeps the keyboard, and the player thinks the game hangs. *A caret and a coloured field show who has it, a click on the game gives it back, and a test looks for stuck keys.*
- **Pre-mortem, nobody reads the notes:** a person draws, sends, and the agent has long ended its turn. *The bar says that it was not read. More than that we cannot do from here.*
- **Pre-mortem, the deck costs frames:** the tape changes what it measures. *Its time is a span of its own (`ui_overlay` in `render`), and the frame cost shown for the game leaves it out.*
- **Fullscreen with the bar open is not the size that ships.** Collapse it, or use `--deck off`, to judge that.
- **A game that reads `view_h` in its rules** gets another height when the desktop refuses to grow the window. That is a resize, which such a game has to bear anyway.
- **Text for people is English,** as in the rest of the tools, and there is no screen reader support.
- **Not measured yet:** all costs of the deck. Slices 1 and 2a measure them against the panels they replace.

## As built
