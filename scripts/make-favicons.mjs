// Makes the favicons from src/app/icon.svg: icon1.png (48 px), icon2.png (192 px) and favicon.ico (16, 32, 48). Run: node scripts/make-favicons.mjs .
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
const dir = process.argv[2];
const svg = readFileSync(`${dir}/src/app/icon.svg`);
const png = (s) => sharp(svg, { density: 600 }).resize(s, s).png({ compressionLevel: 9 }).toBuffer();
writeFileSync(`${dir}/src/app/icon1.png`, await png(48));
writeFileSync(`${dir}/src/app/icon2.png`, await png(192));
// ICO with PNG-encoded entries (16, 32, 48)
const sizes = [16, 32, 48];
const imgs = await Promise.all(sizes.map(png));
const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((s, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(s, 0); e.writeUInt8(s, 1); e.writeUInt8(0, 2); e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(imgs[i].length, 8); e.writeUInt32LE(offset, 12);
  offset += imgs[i].length; return e;
});
writeFileSync(`${dir}/src/app/favicon.ico`, Buffer.concat([head, ...entries, ...imgs]));
console.log("ok");
