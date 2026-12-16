import { SITE_NAME } from "@/lib/site";

/** A picture of the sea to keep or share, with a line saying where it's from. */
export async function postcard(picture: HTMLCanvasElement, line: string): Promise<File> {
  const c = picture.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const unit = Math.max(Math.min(picture.width, picture.height) / 30, 18), pad = unit * 1.4;
  // As on the page: ink for this light, with its own halo.
  c.fillStyle = css.getPropertyValue("--ink");
  c.shadowColor = css.getPropertyValue("--inverse");
  c.textBaseline = "alphabetic";
  const write = (text: string, font: string, x: number, y: number) => {
    c.font = font;
    for (const blur of [unit * 0.9, unit * 0.35, unit * 0.12]) {
      c.shadowBlur = blur;
      c.fillText(text, x, y);
    }
  };
  const sans = css.getPropertyValue("--font-geist-sans") || "sans-serif";
  write(`${SITE_NAME}’s reef`, `500 ${unit * 1.5}px ${css.getPropertyValue("--font-zodiak") || "serif"}`, pad, picture.height - pad - unit * 1.35);
  write(`${line}  ${window.location.host}`, `500 ${unit * 0.8}px ${sans}`, pad, picture.height - pad);
  const blob = await new Promise<Blob | null>((done) => picture.toBlob(done, "image/png"));
  if (!blob) throw new Error("The picture came out empty");
  return new File([blob], "nidesh-reef.png", { type: "image/png" });
}

/** Phones get their share sheet; everyone else gets the file. */
export async function handOver(file: File) {
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      // They changed their mind. Anything else: save it instead.
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
