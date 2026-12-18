# DESIGN.md: Beneath the surface

The source of truth for the redesign on branch `complete-redesign`.
- **Pass 1:** the foundation and the hero.
- **Pass 2:** the pool floor became a living reef.
- **Pass 3:** the sea became fully clear behind everything, and text now carries its own halo.
- **Pass 4:** a pod of dolphins that swims, breathes and leaps.
- **Pass 5:** a fuller, more colourful sea: life on the seabed, new swimmers, five dolphins, and
  every animal modelled in 3D.
- **Pass 6 (in progress):** the sea tells Nidesh's story. First: it keeps the visitor's time.
  Then: dive mode. Then: the reef plays the drums. Then: the
  projects live in the reef.
- Sections from Work down still have their old layouts, with the new tokens and type applied.

## Brief
- **Who:** Nidesh Kaarthik. CS (AI/ML) student at Scaler School of Technology, Bangalore, from
  Madurai. Founder and AI product builder (CSN, Flavoland, AgentNegotiate).
- **Audience:** people who might hire him, partner with him or fund him.
- **Site's job:** a call or an email.
- **Voice:** first person, plain, short sentences, honest about status.

## Concept card
```
Idea:        The pitch floats on the surface over a living reef. Scroll from noon into night.
Metaphor:    Looking down into a tropical lagoon from a boat.
Signature:   The pointer stirs the water: it ripples, clears, and small fish dart away from it.
Emotion:     Calm and sunlit, then curious, then the glow of a reef at night.
Motion verb: Float and settle. Things surface, bob once, settle; touching one drops a ripple.
Screenshot:  The noon hero, "Founder who builds." floating with its letters' shadows on the
             sand, a turtle and a school of yellow tangs passing beside it.
```

## System
- **Day:** one number from 0 (noon) to 1 (night). It is driven by scroll in `lib/water/day.ts`.
  - Noon holds at the very top.
  - The afternoon passes slowly: an eased ramp over the first 2.2 screens, so the change is
    spread across the hero and the start of Work.
  - Then dusk runs to night over the rest of the page.
  - On top of that, the shown day eases toward the scrolled one (time constant 0.9 s), so a fast
    flick still turns the light gradually.
  - The water stage writes `--day`, `--water`, `--halo` and `data-tone` on `<html>`.
- **The visitor's clock** (`WATCHES` in `day.ts`, `clock.ts`): their hour sets where the day starts,
  and scrolling always goes deeper into the night from there.
  - Sunrise from 5, morning from 7, noon from 10, afternoon from 15, sunset from 17, evening from
    19:30, moonlight from 21. No start falls in the mid-tones (tested).
  - A small script in the page's head sets the colours before first paint, from the same table, so
    a night visitor never sees a flash of noon. The clock is read again each minute.
  - `?hour=23` on the address previews any hour.
- **Sunset** (`warmAt`, `uWarm`): around day 0.48 the water turns dusky violet under a peach sky.
  Gold straight over teal goes swampy green, so the violet comes first. Vivid animals keep their
  colours. Day visitors pass through it as they scroll.
- **Mid-tones:** for a short stretch (day ≈ 0.26–0.37) the water is too mid-tone for either ink
  to reach AA. `--halo` rises there: secondary text lifts to full ink and text gets a faint
  opposite-tone halo. Both fade out on either side.
- **Palette** (roles in `app/globals.css`; old utility names map onto them):
  - **Water:** `#8fdcd6` at noon → `#5ab5b8` → `#2a7a85` → `#1b5b67` at dusk → `#04202a` at
    night (stops in `day.ts`, mixed linearly).
  - **Ink:** `#05252b` when the tone is dark, `#eaf7f7` when it is light.
  - **Muted:** `#0e353c` when the tone is dark, `#d2eaec` when it is light.
  - **Signal:** `#03383f` when the tone is dark, `#8ff3ea` when it is light.
  - **Accent:** lifebuoy `#ff6a3d`, only for the primary CTA, live status dots, the skip link and
    text selection.
  - **Light:** sun `#fffbe8` → dusk `#ffd9a8` → moonlit glow `#3fe3d8`.
  - **Contrast:** see "Every piece of text stays readable" below.
- **Type:**
  - Zodiak (Fontshare, `app/fonts`) for display, with negative tracking: −0.045em on the hero,
    −0.03em on h2.
  - Geist for body.
  - Geist Mono for small labels in the old sections, until their passes.
- **Shape:** CTAs are pills ("floats", `.float-btn`: dip 2px on hover, 4px when pressed, shadow
  shortens). Everything else is square or uses the old radius until its own pass.
- **Ease:** `cubic-bezier(0.22, 1, 0.36, 1)` everywhere.
- **One clock:** `motion`'s `frame` loop steps Lenis (`autoRaf: false`), the water and the
  animals. There are no other rAF loops.

## The sea (lib/water, lib/sea, components/water)
- **Passes per frame (`engine.ts`):**
  - **Step:** a wave equation. `b` holds clarity, which stirring adds and which spreads and fades.
    `a` holds foam, which the dolphins leave and which drifts with the scroll.
  - **Render:** looks down through the surface at the seabed and the animals.
    - **Seabed:** painted once, scrolled at 0.4 of the page, swaying slightly.
    - **Animals:** lit 3D bodies, bent a little less than the sand because they're nearer.
    - **Colour:** everything takes the water's tint. By day that's a lagoon over pale sand; at
      night it's deep blue with glowing jellyfish and plankton.
    - **Strong colours come through:** the more vivid a colour, the less the water tints it
      (`vividness`). Sand is nearly neutral, so it stays the same green.
    - **Light:** the focused-light and light-net caustic terms from pass 1 stay.
    - **Shadows:** everything marked `data-float` casts one. Text casts its own letters;
      `"solid"` casts its box. The animals cast shadows on the sand too.
- **`lib/sea/swim.ts` (pure, tested):** the cast, and how they move.
  - **Cast:** see "Every animal has a body" below.
  - **Spines:** each animal has a spine that follows its head (the trick from 21st.dev's "Koi
    Pond", reference only).
  - **Movement:** seeded wander, schooling (keep apart, line up, stay together), soft walls just
    off screen, and a slow rise and sink.
  - **Reacting:** small fish dart away from a stir. Everyone steers around blocks of text.
  - **Scroll:** the cast drifts with it. Whoever leaves one end comes back in at the other,
    schools together, so the sea is never empty at the bottom of the page.
- **`lib/sea/reef.ts`:** the seabed.
  - A seeded layout of brain, staghorn and table corals, sea fans, anemones, sponges, rocks and
    seagrass. It is dense along the page edges and thin down the middle, where text runs.
  - Painted over sand with ripples and grain.
- **`bus.ts`:** `water.rippleFrom(el)` and `water.drop(...)` let the DOM touch the water.
- **At rest:** the animals swim and a drop falls now and then (idle motion on purpose).
- **Reduced motion:** one still frame of the reef, repainted only when scrolling changes the
  light. No sim, no ripples.
- **No WebGL2:** `.water-still`, a CSS sand-and-lagoon gradient in the same `--day` colours.
- **Phones:**
  - a 256 grid, DPR capped at 1.25, `touch-pan-y`
  - a smaller school
  - a tap ripples, clears and scatters the fish

## The dolphins (lib/sea/dolphins, dolphin-mesh, spray; lib/water/dolphin-*)
- **Projection:** oblique, `screen = (x, y − z · TILT)` with `TILT` 0.7 and z up out of the water.
  Anything at the surface lands exactly where the water draws it, so ripples, foam and reef line up.
  Only height is tilted into view.
- **Waterline:** each body is split there. The part under it is bent, tinted and lit by RENDER, like
  the fish. The part above is drawn over the sea, wet and sharp. Same sun and shadow direction as the
  glint and the fish.
- **Pod:** four adults and a calf; two and a calf on phones. They give each other room, breathe
  every 12–20 s, and leap every 14–26 s: alone, in pairs, or three together where the water is clear
  enough (rarely beside the hero's words). The first leap comes about 3–4 s after load.
- **A leap:** launched at 50°, real gravity for a 2.5 m animal, 2.4 body lengths long. The body lies
  along the path the nose took, so it arches and goes in nose first. Tails beat up and down.
- **A leap never crosses content.** Its whole lane must be on screen and 32 px clear of text, images,
  video and code. If there's no lane, there's no leap. None start while the page scrolls fast.
- **Splash:** several uneven pushes and foam patches, never one neat ring. Drops are streaks, not
  dots. Landings scatter the small fish.
- **Night:** moonlit grey in the air. Foam and spray glow the plankton's teal.
- **Reduced motion:** the pod holds still underwater. **No WebGL2:** no dolphins.
- **Cost:** each pass clears, draws and samples only the box the pod is in, so a large screen costs
  little more than a small one (about 0.2 ms of GPU time at 4K on an M4 Pro).
- **In development:** `__sea.leap()` in the console asks for a leap.

## Every animal has a body (lib/sea/floor-*, solid, swimmer*; lib/water/floor-pass, swimmer-pass)
Flat paintings looked like stickers beside the dolphins, so all of them are modelled, with the
dolphins' camera angle, sun and shadow direction. Only the octopus's ink is painted.

| Where | Who | What they do | When stirred |
|---|---|---|---|
| Seabed | crab, starfish | scuttle; creep | claws up, then run; nothing |
| | seahorse, garden eels | sway | turns away; duck into their holes |
| | giant clam, octopus | opens and closes; arms curl | snaps shut; flushes, jets off, leaves ink |
| Schools | blue tangs 12, yellow tangs 10, anthias 22 | stay together, line up | dart |
| Small groups | parrotfish 3, angelfish 2, butterflyfish 2, clownfish 2 | parrotfish stop to nibble | dart |
| Alone | lionfish, pufferfish | hover | spreads its plumes; puffs up |
| Big | turtle, eagle ray, reef shark | cruise | ignore you |
| Drifting | jellyfish, 5 by day and 4 more at night | pulse | drift off |

Phones get about half.
- **Seabed animals** (`floor-life.ts`) are placed in bands down the whole page, seeded by band, so a
  page that grows moves nobody. They live in floor space: `screenY = floorY − scroll × 0.4`. The hero
  always opens with a crab, a seahorse and a clam in clear water. Bodies are rebuilt 30 times a second
  (`floor-solid.ts`), because legs, arms and tails change shape.
- **Swimmers** (`swimmer-mesh.ts`) are built once, sent to the graphics card once, and bent along their
  spines there. They are modelled one kind a frame while the sea fades in, so phones start quickly. Each
  kind is one instanced draw. Varieties turn the same paint round the colour wheel.
- **Nobody panics forever:** after a fright they're too tired to be frightened again for a few seconds.
- **Jellyfish glow** by being sent brighter than they are solid; RENDER lets that light through undimmed.
- **Three speeds:** still (clam, starfish, seahorse), slow (jellyfish, lionfish, the big ones), quick
  (schools, dolphins). Only the quick ones catch the eye from afar.
- **Cost:** 1.5 ms a frame more than pass 4 at 1440×900, 0.1 ms at phone size (M4 Pro). Buffers are
  used three in turn: writing to one still being drawn stalls everything.
- **In development:** `__sea.cast()`, `__sea.floor()` and `__sea.pod()` show who's there.

## Dive mode (lib/dive, lib/sea/hit, lib/sea/guide, components/dive)
**Dive in** in the nav hides the page so people can explore, and gives them animals to find.
- **The page steps aside, it doesn't go.** `data-dive` on `<html>` fades it, and `inert` takes it out of
  the tab order. Its height stays, so scrolling still runs from the surface into the night. Esc or
  **Back to the page** returns to the same spot, with focus on the button.
- **The sea is theirs:** animals stop avoiding text, and hidden text casts no shadow. Taps ripple
  less, so they don't blur whoever was tapped.
- **Who was tapped** (`hit.ts`): animals are matched where they're drawn, not where they swim. Every
  target is at least a fingertip wide. A mouse counts on press; a finger on release, so a scroll
  never counts. `life.onTap` in `bus.ts` tells the rest of the site.
- **To find:** every kind living on that page (20, or 19 on phones), each with a name and one true
  fact in `guide.ts`. Picking a name rings the nearest one. By keyboard that counts as meeting it.
  Kept in `localStorage`.
- **Picture** (`postcard.ts`): the canvas is copied straight after a frame is drawn, or it's blank.
  Phones get the share sheet, others a PNG.
- **Reduced motion:** all of it works on the still frame. **No WebGL2:** no button.

## Play the reef (lib/sound, components/sound-button, components/drums)
Once sound is on, every animal is a drum, as a nod to Nidesh's drumming.
- **Off on every visit.** No audio engine exists until someone presses **Turn on sound**, on the Drums
  card or in the dive bar. A short fill plays then, so they know it worked. From there the nav keeps a
  switch for the rest of the visit.
- **The kit** (`kit.ts`) is numbers, not files: layers of tone, hiss and clashing metal, played with Web
  Audio. Big animals kick, snappy ones snare, swimmers are toms (bigger is lower), small fish are hats,
  jellyfish and lionfish are cymbals, the seabed is rims and shakers. No two animals sound the same.
- **Hits** come from `life.onTap`, so links and scrolls stay silent. Each is panned to where the animal
  is, varies slightly, and sends a ripple from its body.
- **By keyboard:** picking a name in the animal list plays it too.
- **Loudness:** check any new drum by rendering it offline. Peaks stay under 0.8, and a limiter holds
  fast tapping down. The kick has a higher layer because phone speakers can't reach its low note.
- **No WebGL2:** no sound controls, since there's nothing to tap.

## Projects that live in the reef (lib/sea/scenes, lib/sea/boat, lib/water/boat-pass)
The sea acts out the projects. The page marks each with `data-scene`, and `scenes.ts` says which are
in play.
- **CSN:** once the drawing is well in view, blue tangs, yellow tangs, anthias and parrotfish come
  in from the four creators (`lib/csn.ts`, shared with the drawing). They become one school
  circling PROJECT clockwise. `gather` on `World` in `swim.ts` does it: each fish keeps to its own
  lane of the ring, and far-off ones hurry. They're together within five seconds (tested) and go
  their own ways once it scrolls off. The drawing's labels don't push fish away, since they carry
  their own halo.
- **Flavoland:** a container ship steams across the open-water strip below the panel. It has a dark
  hull with red below the waterline and four-across stacks of coloured containers, with the white
  bridge and funnel at the stern. It crosses in 10 to 14 seconds and comes round again after a few.
  `boat.ts` holds its path (tested to stay in its lane) and its body, built once. `boat-pass.ts`
  draws it into the dolphins' layers as a guest: hull under the water, the rest in the air, and its
  shadow on the sand. Foam churns at its stern and peels off its bow, and dolphins don't leap across
  its lane.
- **Reduced motion:** the schools stay where they are, and the ship lies at anchor in its lane.

## A clear sea, and every piece of text stays readable
The sea shows through everything: no panels, no frosted glass, and no haze behind text. Pass 3
removed pass 2's calm mask.

1. **Text carries its own legibility.**
   - Every piece of text has a tight halo in the opposite tone (`--inverse`): light behind dark ink,
     dark behind light ink.
   - The halo is crisp at the letter edge and fades within a few pixels. Display type gets an
     em-scaled version. SVG labels get the same as a stroke painted under the fill.
   - Text on its own solid ground (accent and signal buttons, code) has no halo.
   - `day.test.ts` checks ink at ≥ 7:1 against its halo, and muted and signal at ≥ 4.5:1.
2. **Structure as lines, not fills.**
   - Cards, the `shipped-for` band, the replay, the CSN and architecture diagrams: hairline
     outlines only.
   - Outlined buttons (`.ghost-btn`) carry an inverse hairline on both sides of the ink border.
   - Images, screenshots and code blocks keep their own ground. Code is content and needs it.
3. **The nav has no panel.** It slides away while you scroll down, so it never sits over text, and
   returns when you scroll up, reach the top or tab into it.
4. **Animals avoid text.** Text boxes repel them, and the reef stays sparse down the middle.
5. **The tone flip is near-instant.** It takes 120 ms, so text never fades through a mid-tone that
   matches the water.
6. **Nothing is faded on purpose.**
   - No `opacity-70` labels.
   - No marquee edge fade.
   - The disabled Play button is outlined and readable.
   - The small flagship labels are 13px medium in full ink.
7. **Checked on real pixels.** `textcheck.mjs` is a QA script, kept out of the repo.
   - It takes three shots: the page as shown, the page with only the letters' fill hidden (sea
     plus halo), and the page as shown again. Pixels that moved between the two normal shots are
     moving water, so they're ignored.
   - Each letter is measured against what is right behind it.
   - It covers 9 scroll stops on desktop, phone and reduced motion, for home, a case study and
     the 404.

## Next passes (wireframes to design, one layout family each)
1. **Work:** each flagship floats as a card on the surface, and the reef gathers around it.
2. **Client work / ventures:** an index list on the surface; hovering a row drops a ripple and
   brings that project's mark up from the floor.
3. **About:** night water. The photo floats, and the paragraph sits on a darker scrim.
4. **Beyond code:** card magic lives here. A card sinks and resurfaces as the reveal.
5. **Contact + footer:** deepest night, with the jellyfish glowing. "Let's build something."
   floats over them.
6. **Case pages and 404:** the 404 is bare sand with nothing living on it.
- **Copy:** rewrite the em dashes the audit flags, and fix the small tap targets in the client,
  venture and footer lists.
