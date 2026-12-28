# ADR 0110: Metal Shaders by Default

- **Date:** 2026-12-27
- **Status:** Proposed
- **Built:** yes
- **Builds on:** [ADR 0035](0035-wgsl-shaders.md), [ADR 0089](0089-content-packs-vfs-and-streaming.md)
- **Amends:** [ADR 0069](0069-shaders-for-direct3d-12-and-metal.md), decision 9 and what is cooked when a game's manifest does not say

## Open questions

1. **Cook Metal's code on every system, or only on a Mac?** On every system, each game's shaders grow, also those of games that never go to a Mac. Only on a Mac, the packs of one game differ by the machine that made them, and a mod that was packed on Linux has no shaders for players on a Mac. *(Recommended: on every system.)*

## Context

ADR 0069 taught the cooker to write MSL, Metal's language, beside SPIR-V, and left it out unless asked: it more than doubles the engine's file of shaders, "for drivers that are not proven". So a checkout on a Mac had nothing to give Metal, a game had to know of `[shaders] formats`, and one with shaders of its own and no such line was refused there (`shader.formats_differ`).

On 2026-12-27 Metal ran for the first time, on a runner of GitHub (macOS 15.8.3, a virtual Apple M2 Pro), by `bun tools/mac.ts check`:

- `render_proof`, `--glass` and `--look all` ended well, with `"driver":"Metal"`, without a window.
- Their 41 pictures were compared with those of Vulkan on an NVIDIA card. In 40 of them at most 0.02 % of the pixels are off by more than 8 of 255. The other is `msaa8`, which is the same as the picture without that setting: this GPU seems to have no 8 samples.
- With SPIR-V alone, four tests of `packages/runner` that open a GPU failed there.

## Decision

1. **The engine's own shaders are committed with SPIR-V and MSL,** and so are those of `examples/`. `bun tools/build_shaders.ts` writes both without `--formats`. A checkout and a release work on a Mac without another step.
2. **A game whose `sausage.toml` does not say `[shaders] formats` gets both,** on every system (`cook.usual_formats`). `formats = ["spirv"]` still means Vulkan alone, and such a game is told so on a Mac, as before.
3. **DXIL stays on request.** It takes DXC, which most machines do not have, and has not run on Direct3D 12.

Nothing changes in the files' format, in which driver is chosen, or in what `sausage cook --shader` does without `--formats`. Vulkan is still tried first, also on a Mac. This is in Ring 1 (`packages/cook`, `packages/cli`) and in the data of `packages/render`, and all of it is Core. A game's shaders are cooked again once, as the cooker's index notices the new formats.

## Alternatives considered

- **Add MSL only when `sausage` runs on a Mac:** smaller files elsewhere, for the price in the open question.
- **Make the engine's MSL only when a release for macOS is packed:** the repository stays smaller, but whoever works from a checkout on a Mac has to know of a script first, and tests there would not see what ships.
- **A metallib instead of source:** starts faster, but only Apple's compiler makes one (ADR 0069).

## Limits & risks

- **Size:** `shaders_gen.blood` grows from 2.5 to 4.9 MB of source, the shaders of the examples from 0.4 to 1.0 MB, and the program of `render_proof` from 15.7 to 16.3 MB. Cooking takes no longer (0.83 s for all of the engine's, against 0.85 s, in ADR 0069).
- **Pre-mortem — a shader that is fine on Vulkan stops a cook on Linux,** because Metal's language cannot say it, such as `arrayLength` on a storage buffer. *Mitigation:* the cooker names the shader, and to leave `msl` out of the formats is the way on. All shaders in this repository translate.
- **Pre-mortem — MSL that Metal refuses is found late,** as nothing on Linux compiles it. *Mitigation:* `.github/workflows/macos.yml` draws with the committed shaders. A game's own are only seen on a Mac.
- **Not shown:** a window on Metal, a GPU that is not virtual, speed, and Macs with an Intel processor, for which Blood has no compiler. macOS is not a supported platform by this ADR.

## As built

- **Vulkan is as it was:** the SPIR-V of all 67 of the engine's shaders is the same to the byte, and so are the 41 pictures, before and after, on Linux.
