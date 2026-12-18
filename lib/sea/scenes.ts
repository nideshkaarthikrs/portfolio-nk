/**
 * Which project the sea is acting out. The page marks each with `data-scene`;
 * the stage hands their boxes here and gets back the ones in play.
 */
export type SceneBox = { name: string; x: number; y: number; w: number; h: number };
export type Scenes = { csn?: SceneBox; flavoland?: SceneBox };

const shown = (b: SceneBox, H: number) => Math.max(0, Math.min(b.y + b.h, H) - Math.max(b.y, 0)) / (b.h || 1);

export function scenesIn(boxes: SceneBox[], W: number, H: number): Scenes {
  const out: Scenes = {};
  for (const b of boxes) {
    if (b.x > W || b.x + b.w < 0) continue;
    // The schools come for a drawing that's well in view, so they're seen arriving.
    if (b.name === "csn" && shown(b, H) >= 0.6) out.csn = b;
    // The boat sails while any of its lane shows.
    if (b.name === "flavoland" && shown(b, H) > 0) out.flavoland = b;
  }
  return out;
}
