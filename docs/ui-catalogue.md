# UI controls together

This is a first look at nine parts of `packages/ui` that are made to be used together. The examples are a small reading room with notes, a search, a list of books and a guide with links. They are in [catalogue_tests.blood](../packages/ui/src/catalogue_tests.blood), and each one runs as a test. The [UI reference](../skills/sausage/references/ui.md) has the rest of the package.

## What there is

| For | Call | What the game keeps |
|---|---|---|
| Notes of several lines | `v.text_area` | `TextArea` and `Writing` |
| A search with a shortcut and a button that empties it | `v.search` | `SearchState` and `Writing` |
| Text to read, with links | `v.prose`, then `v.read_prose` | `ProseState` |
| Hints | `v.tooltip_target`, then `v.tooltip` | `Tooltips` |
| Words that are cut to fit | `v.label` | a `Vec<LabelLine>` to use again |
| Headings and figures from a theme | `v.typeset`, `v.number` | nothing |
| Columns that sort and change their width | `v.table`, `v.table_cell` | `TableState` |
| A long list | `v.virtual_list` | `ListState` |
| Finding and using a control in a test | `v.probe`, `v.probe_click`, `v.probe_step` | nothing |

## One frame, in order

The order matters most when several of these are on one page.

```blood
// The frame before is still whole here. Ask it first, then turn the wheel.
let nav = v.take_wheel(sampled)
s.books.expect_moves([nav])

v.ctx.writing = s.writing
v.begin(w, h, safe)
v.keyboard(input, 0u32)
// Declare the page here.
v.finish_draws([nav], mut msgs)
s.writing = v.ctx.writing

events.clear()
v.read_prose([nav], layout, links, mut s.guide, mut events)
v.tooltip(mut tips, nav, now, ui.TooltipSpec {}) { mut v, move hint => v.text("words", words_of(hint), style) }
v.ctx.draws.submit()
```

Here `s` is the state of the game. Keep one `v` from frame to frame, as it knows the last layout and who is where. Keep `tips` beside it.

`submit` is for a game with a window, and the tests leave it out. Such a game also calls `platform.Window.set_text_input(v.editing() is .Some(_), v.editing())` in its tick, so that letters arrive.

- **Use what `take_wheel` returns.** Give that to `expect_moves`, `finish_draws`, `read_prose` and `tooltip`. The wheel is then used once.
- **Turn the wheel last.** It moves what is in a scroll, so ask `find_rect`, `prose_hit` or a probe before it.
- **The first frame is different.** `take_wheel` goes by the frame before. A list that is new on the page was not in that frame, so a large turn can leave it empty for one frame. Draw a new list once before you give it the wheel.
- **Clear `events` once in each frame.** `finish_draws` empties `msgs` by itself, but `read_prose` only adds. Clear before the first text is read, or a link is used again.
- **Letters come one frame later.** A text box takes the letters of a frame when it is declared in the next one. A click in the same frame waits for them.

## A long list in a table

Ask `table_body` once in each frame, right in the body of the table and before the list. It already counts the header and how far the table went sideways, so take neither off again.

```blood
v.pane("page", area, .None) { mut v =>
    v.table("books", ui.Box { w: .Fill, h: .Fill }, columns, mut s.table, ui.TableSpec { sort: s.sort }, { by => .Sort(by) }) { mut v, grid =>
        let body = v.table_body(grid, area)
        let _ = v.virtual_list("rows", body, ui.ListSpec { count: books.len(), row_h: 24.0 }, mut s.books, { i => books[i].id.to_u64() }) { mut v, i =>
            v.pressable("open", grid.row_box(24.0), .Open(books[i].id)) { mut v =>
                v.table_cell(grid, "name") { mut v => v.text("t", books[i].title, style) }
            }
        }
    }
}
```

- `.Sort` and `.Open` are messages of the game, and `"name"` is the key of one of its columns.
- The heading of a column with `sortable: true` asks for a sort. The game sorts its rows and says in `TableSpec.sort` what it did.
- The key of a row stays with its book. A seat on that book is still on it after a sort.
- Only the mouse can take the edge of a column. A pad goes to the headings and the rows.

## Finding a control in a test

Ask after `finish_draws`. A probe presses nothing. It gives the input for the next frame.

```blood
let save = v.probe_click(ui.ProbeQuery { name: "Save", role: .Some(.Button) })?
// Declare the page again, then finish it with that input.
v.finish_draws([save], mut msgs)
```

- What somebody typed is never a name. Find a text box by its id, and say in `ProbeQuery.keyboard` which seat has the keys.
- Keep the `LabelSize` that `v.label` returns, and use `found.with_truncated(size.truncated)` to report words that were cut. A probe cannot tell that by itself.
- Ask before `v.ctx.draws` is taken or emptied. Without the shapes in it a probe refuses a click that it cannot be sure of.
- A refusal has a code and a fix, such as `ui.probe_covered` or `ui.probe_dialog`.

What a click on a text with links does depends on the place, so go there with a pad.

```blood
// reader_id is what v.id("read") gave where the text was declared.
let guide = ui.ProbeQuery { id: reader_id }
let step = v.probe_step(guide, true)?
let nav = step.nav(v, false)
// Declare the page again, and give nav to finish_draws and read_prose. Ask again until the step is .There.
```

Then press right to choose a link, and confirm in a frame after that. The `true` allows a text that may be cut off, as the guide in the examples is by its shape. A pad can still use the links of such a text.

## Examples that run

Look for these functions in the test file.

| Function | What it shows |
|---|---|
| `catalogue_desk` | Notes, a search and two seats |
| `catalogue_shelf` | Cut titles with hints, and figures that end at one edge |
| `catalogue_guide`, `catalogue_reading` | Links and the wheel in a shape |
| `catalogue_books_page` | A long list in a table |
| `catalogue_room_page` | Notes and a search beside a table, with a dialog over them |
| `catalogue_under_edge` | A probe where the edge of a column covers a button |

Copy the calls on `v`. The `catalogue_` functions and small helpers such as `stage_view`, `sized` and `probe_button` are for these tests only.

## Try it

[Install Blood](https://github.com/anomalyco/blood#get-started) first. The examples need version 0.0.25, which `workspace.blood` pins. Blood asks before it gets a missing version, and refuses where nobody can answer. In that case run `blood toolchain install 0.0.25` once. [Architecture 3.1](ARCHITECTURE.md#31-the-version-of-blood-and-how-to-raise-it) has more about versions.

Run these commands from the checkout root. `blood pkg fetch` downloads any missing dependencies pinned in `package.lock`. The first run needs network access on a fresh machine.

```sh
blood pkg fetch
blood --frozen test --engine vm packages/ui/src/catalogue_tests.blood
```

If you want to check the whole package, run these too.

```sh
blood --frozen check packages/ui
blood --frozen lint packages/ui
blood --frozen test --engine vm packages/ui
```

## What is not covered

- The tests check places, messages and draw lists. They do not look at pixels, and their fonts are made up.
- A check in a real desktop window is still to come.
- These are examples of common pages, and not of every way to combine the controls.
