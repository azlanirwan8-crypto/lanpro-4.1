import { warnaTeksAman } from "./gayaImpor";

type RGB = [number, number, number];

// Referensi perhitungan dari token surface gelap, bukan pengganti latar CSS.
export const LATAR_KANVAS_GELAP = "#212529";
export const LATAR_KARTU_DIAGRAM = "#ffffff";

function rgb(color: string): RGB {
  const raw = color.slice(1);
  const hex = raw.length === 3 ? [...raw].map((part) => part + part).join("") : raw;
  return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as RGB;
}

function campur(a: RGB, b: RGB, proportion: number): RGB {
  return a.map((channel, i) => Math.round(channel + (b[i] - channel) * proportion)) as RGB;
}

function heksa(color: RGB): string {
  return "#" + color.map((channel) => channel.toString(16).padStart(2, "0")).join("");
}

function luminansi(color: RGB): number {
  const [r, g, b] = color.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function rasio(a: RGB, b: RGB): number {
  const x = luminansi(a);
  const y = luminansi(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function isianKanvasGelap(color: string): string {
  return heksa(
    campur(rgb(LATAR_KANVAS_GELAP), rgb(warnaTeksAman(color) ?? LATAR_KANVAS_GELAP), 0.16)
  );
}

/** Ubah intensitas seperlunya pada perender. Nilai pada model diagram tetap utuh. */
export function warnaKontrasKanvas(color: string, background: string, minimum: number): string {
  const safe = warnaTeksAman(color) ?? "#000000";
  const source = rgb(safe);
  const backdrop = rgb(background);
  if (rasio(source, backdrop) >= minimum) return safe;

  const white: RGB = [255, 255, 255];
  const black: RGB = [0, 0, 0];
  const toward = rasio(white, backdrop) >= rasio(black, backdrop) ? white : black;
  let lower = 0;
  let upper = 1;
  for (let step = 0; step < 10; step++) {
    const middle = (lower + upper) / 2;
    if (rasio(campur(source, toward, middle), backdrop) >= minimum) upper = middle;
    else lower = middle;
  }
  return heksa(campur(source, toward, upper));
}
