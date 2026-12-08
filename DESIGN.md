# DESIGN.md: Beneath the surface

The source of truth for the redesign on branch `complete-redesign`. Pass 1 (this one) covers the
foundation and the hero. Sections from Work down still have their old layouts, with the new
tokens and type applied.

## Brief
- **Who:** Nidesh Kaarthik. CS (AI/ML) student at Scaler School of Technology, Bangalore, from
  Madurai. Founder and AI product builder (CSN, Flavoland, AgentNegotiate).
- **Audience:** people who might hire him, partner with him or fund him.
- **Site's job:** a call or an email.
- **Voice:** first person, plain, short sentences, honest about status.

## Concept card
```
Idea:        The pitch floats on the surface; the build lies on the floor. Stir the water to see it.
Metaphor:    Looking down into clear water, from noon into night.
Signature:   The pointer clears the water: under it the waves calm and the floor drawing sharpens.
Emotion:     Calm and sunlit, then curious.
Motion verb: Float and settle. Things surface, bob once, settle; touching one drops a ripple.
Screenshot:  The noon hero, "Founder who builds." floating with its letters' shadows on the
             floor, and a cleared patch showing the AgentNegotiate diagram.
```
The anchor is his own line, "from agent architecture to the pitch deck." Surface = pitch,
floor = architecture.

## System
- **Day:** one number from 0 (noon) to 1 (night). It is driven by scroll in `lib/water/day.ts`.
  - Noon holds at the very top.
  - The afternoon passes slowly: an eased ramp over the first 2.2 screens, so the change is
    spread across the hero and the start of Work.
  - Then dusk runs to night over the rest of the page.
  - On top of that, the shown day eases toward the scrolled one (time constant 0.9 s), so a fast
    flick still turns the light gradually.
  - The water stage writes `--day`, `--water`, `--halo` and `data-tone` on `<html>`.
- **Mid-tones:** for a short stretch (day ≈ 0.26–0.37) the water is too mid-tone for either ink
  to reach AA. `--halo` rises there: secondary text lifts to full ink and text gets a faint
  opposite-tone halo. Both fade out on either side.
- **Palette** (roles in `app/globals.css`; old utility names map onto them):
  - **Water:** `#8fdcd6` at noon → `#5ab5b8` → `#2a7a85` → `#1b5b67` at dusk → `#04202a` at
    night (stops in `day.ts`, mixed linearly).
  - **Ink:** `#05252b` when the tone is dark, `#eaf7f7` when it is light.
  - **Muted:** `#0e353c` when the tone is dark, `#d2eaec` when it is light.
  - **Signal:** `#0a5f6a` when the tone is dark, `#8ff3ea` when it is light.
  - **Accent:** lifebuoy `#ff6a3d`, only for the primary CTA, live status dots, the skip link and
    text selection.
  - **Light:** sun `#fffbe8` → dusk `#ffd9a8` → pool lamps `#3fe3d8`.
  - **Contrast:** `lib/water/day.test.ts` checks AA for ink and muted across the day, holds the
    mid-tone band to 3.2:1 for ink, checks the halo covers every point where muted falls short,
    and caps how fast the light can turn per pixel of scroll.
- **Type:**
  - Zodiak (Fontshare, `app/fonts`) for display, with negative tracking: −0.045em on the hero,
    −0.03em on h2.
  - Geist for body.
  - Geist Mono only for the drawings on the floor.
- **Shape:** CTAs are pills ("floats", `.float-btn`: dip 2px on hover, 4px when pressed, shadow
  shortens). Everything else is square or uses the old radius until its own pass.
- **Ease:** `cubic-bezier(0.22, 1, 0.36, 1)` everywhere.
- **One clock:** `motion`'s `frame` loop steps Lenis (`autoRaf: false`) and the water. There are
  no other rAF loops.

## The water (lib/water, components/water)
- `engine.ts`: WebGL2 with two passes.
  - **Step:** a wave equation. `b` holds clarity, which stirring adds and which spreads and fades.
  - **Render:**
    - It looks down through the surface at a graph-paper floor and walls that recede with depth.
    - The light comes from two terms. A determinant term focuses light where the surface curves,
      and a cell-web term draws the net of light on the floor.
    - Shadows come from everything marked `data-float`. Text casts its own letters; `"solid"`
      casts its box.
    - The drawing is blurred by mip level and comes into focus with clarity.
  - The sim grid matches the viewport's aspect ratio.
- `floor.ts`: the hero floor, AgentNegotiate's real architecture from its case study.
- `bus.ts`: `water.rippleFrom(el)` and `water.drop(...)` let the DOM touch the water.
- **At rest:** a drop now and then, and a slow current that keeps uncovering part of the drawing
  (idle motion on purpose).
- **Reduced motion or no WebGL2:** `.water-still` is a CSS gradient plus grid in the same `--day`
  colours. The hero shows instantly, with no motion.
- **Phones:** a 256 grid, DPR capped at 1.25, `touch-pan-y`. A tap clears and ripples.

## Next passes (wireframes to design, one layout family each)
1. **Work:** each flagship floats as a card on the surface; its floor diagram lives under it
   (`setFloor` per section). Stirring the card reads the architecture.
2. **Client work / ventures:** an index list on the surface; hovering a row drops a ripple and
   brings that project's mark up from the floor.
3. **About:** night water. The photo floats, and the paragraph sits on a darker scrim.
4. **Beyond code:** card magic lives here. A card sinks and resurfaces as the reveal.
5. **Contact + footer:** deepest night, the pool lamps on. "Let's build something." floats over
   the lamp.
6. **Case pages and 404:** the case study opens by draining to its floor drawing. The 404 is an
   empty pool with a grid floor and nothing on it.
- **Copy:** rewrite the em dashes the audit flags, and fix the small tap targets in the client,
  venture and footer lists.
