import { haloAt, startAt, toHex, toneAt, WATCHES, waterAt } from "./day";

/** The visitor's hour, 0..24. `?hour=23` on the address previews another. */
function hourNow() {
  const asked = parseFloat(new URLSearchParams(window.location.search).get("hour") ?? "");
  if (Number.isFinite(asked)) return asked;
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

export const startNow = () => startAt(hourNow());

/**
 * Runs in the page's head, before anything is painted, so nobody who visits
 * at night sees a flash of noon. The page itself is built once for everyone
 * and can't know the visitor's hour. Colours are worked out here, from
 * day.ts, and travel as a small table.
 */
export function firstLight() {
  const table = WATCHES.map(({ from, start }) => [from, start.toFixed(3), toHex(waterAt(start)), haloAt(start).toFixed(3), toneAt(start)]);
  return `(function(){try{var h=parseFloat(new URLSearchParams(location.search).get("hour")),n=new Date();if(!isFinite(h))h=n.getHours()+n.getMinutes()/60;h=(h%24+24)%24;var w;${JSON.stringify(table)}.forEach(function(r){if(h>=r[0])w=r});var e=document.documentElement;e.style.setProperty("--day",w[1]);e.style.setProperty("--water",w[2]);e.style.setProperty("--halo",w[3]);e.dataset.tone=w[4]}catch(e){}})()`;
}
