// Several of the same food out of its single cut-out picture: we buy apples, not an apple. The kitchen says «Яблоки»
// and shows this picture; the vocabulary modes keep one «Яблоко» with the single picture.
import sharp from 'sharp';

// Copies from back to front: centre x and y, size (shares of the canvas), turn in degrees, mirrored.
const pile = [
  { x: .3, y: .36, size: .56, turn: -8, flop: true },
  { x: .7, y: .37, size: .56, turn: 10 },
  { x: .5, y: .66, size: .6, turn: 0 },
];
const row = [
  { x: .52, y: .3, size: .8, turn: 0 },
  { x: .47, y: .5, size: .8, turn: 4 },
  { x: .52, y: .7, size: .8, turn: -3 },
];
export const groups = {
  apple: pile, pear: pile, orange: pile, mandarin: pile, lemon: pile, peach: pile, plum: pile, mango: pile,
  banana: row, cucumber: row, zucchini: row, patty: pile,
};

export async function groupPicture(image, layout) {
  const SIDE = 560;
  const single = await sharp(image).trim().png().toBuffer();
  const layers = [];
  for (const { x, y, size, turn, flop } of layout) {
    const side = Math.round(size * SIDE);
    const copy = sharp(single).resize(side, side, { fit: 'inside' });
    const turned = await sharp(await (flop ? copy.flop() : copy).png().toBuffer())
      .rotate(turn, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true });
    layers.push({ input: turned.data, left: Math.round(x * SIDE - turned.info.width / 2 + SIDE / 4), top: Math.round(y * SIDE - turned.info.height / 2 + SIDE / 4) });
  }
  const all = await sharp({ create: { width: SIDE * 1.5, height: SIDE * 1.5, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers).png().toBuffer();
  const tight = await sharp(all).trim().png().toBuffer();
  return sharp(tight).resize(SIDE, SIDE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 78, alphaQuality: 85, effort: 6 }).toBuffer();
}
