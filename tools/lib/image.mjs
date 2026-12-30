// Checks an image by its bytes (not its file name) and rebuilds it without metadata.
// PNG, JPEG and still WebP only. Pixels are never touched: anything visible in the
// picture itself stays visible, and hidden watermarks in the pixels stay too.

export const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 10000;

export function cleanImage(buf) {
  if (buf.length > MAX_BYTES) {
    throw new Error(`is ${(buf.length / 1048576).toFixed(1)} MB; the limit is 5 MB. Save it as a JPEG or crop it.`);
  }
  let out;
  try {
    if (buf.subarray(0, 8).equals(PNG_SIG)) out = png(buf);
    else if (buf[0] === 0xff && buf[1] === 0xd8) out = jpeg(buf);
    else if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") out = webp(buf);
  } catch (e) {
    if (e instanceof RangeError) throw new Error("is damaged or cut short.");
    throw e;
  }
  if (!out) throw new Error("is not a PNG, JPEG or WebP image.");
  if (!out.width || !out.height || out.width > MAX_SIDE || out.height > MAX_SIDE) {
    throw new Error(`has a size of ${out.width}x${out.height}; each side must be 1 to ${MAX_SIDE} pixels.`);
  }
  return out;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB"]);

function png(buf) {
  const parts = [PNG_SIG];
  let at = 8, width = 0, height = 0, data = false;
  for (;;) {
    const size = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    const end = at + 12 + size;
    if (end > buf.length) throw new Error("is damaged or cut short.");
    if (type === "acTL") throw new Error("is an animated PNG. Post a still image.");
    if (type === "IHDR") [width, height] = [buf.readUInt32BE(at + 8), buf.readUInt32BE(at + 12)];
    if (type === "IDAT") data = true;
    if (PNG_KEEP.has(type)) parts.push(buf.subarray(at, end));
    at = end;
    if (type === "IEND") break; // Anything after this (old crop leftovers) is dropped.
  }
  if (!data) throw new Error("is damaged or cut short.");
  return { ext: "png", width, height, data: Buffer.concat(parts) };
}

function jpeg(buf) {
  const parts = [buf.subarray(0, 2)];
  let at = 2, width = 0, height = 0, turn = 1;
  for (;;) {
    if (buf.readUInt8(at) !== 0xff) throw new Error("is damaged or cut short.");
    while (buf.readUInt8(at + 1) === 0xff) at++;
    const marker = buf[at + 1];
    if (marker === 0xd9) { parts.push(Buffer.from([0xff, 0xd9])); break; }
    const end = at + 2 + buf.readUInt16BE(at + 2);
    if (end > buf.length) throw new Error("is damaged or cut short.");
    const body = buf.subarray(at + 4, end);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      [height, width] = [body.readUInt16BE(1), body.readUInt16BE(3)];
    }
    if (marker === 0xe1 && body.toString("latin1", 0, 6) === "Exif\0\0") turn = orientation(body.subarray(6));
    // Drop comments and every app segment except Adobe's colour marker (needed to decode).
    const drop = marker === 0xfe || (marker >= 0xe0 && marker <= 0xef && marker !== 0xee);
    if (!drop) parts.push(buf.subarray(at, end));
    at = end;
    if (marker === 0xda) {
      const start = at;
      while (!(buf.readUInt8(at) === 0xff && buf.readUInt8(at + 1) !== 0 && !(buf[at + 1] >= 0xd0 && buf[at + 1] <= 0xd7))) at++;
      parts.push(buf.subarray(start, at));
    }
  }
  // Keep only "which way up", so phone photos don't turn sideways.
  if (turn > 1 && turn <= 8) {
    parts.splice(1, 0, Buffer.from([
      0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
      0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0,
    ]));
    if (turn >= 5) [width, height] = [height, width];
  }
  return { ext: "jpg", width, height, data: Buffer.concat(parts) };
}

function orientation(tiff) {
  try {
    const le = tiff.toString("latin1", 0, 2) === "II";
    const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const ifd = le ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
    for (let i = 0; i < u16(ifd); i++) {
      const o = ifd + 2 + i * 12;
      if (u16(o) === 0x0112) return u16(o + 8);
    }
  } catch { /* unreadable: treat as upright */ }
  return 1;
}

function webp(buf) {
  const parts = [];
  let at = 12, width = 0, height = 0;
  const stop = Math.min(buf.length, 8 + buf.readUInt32LE(4));
  while (at + 8 <= stop) {
    const type = buf.toString("latin1", at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    const end = at + 8 + size + (size & 1);
    if (at + 8 + size > buf.length) throw new Error("is damaged or cut short.");
    if (type === "ANIM" || type === "ANMF") throw new Error("is an animated WebP. Post a still image.");
    const chunk = Buffer.from(buf.subarray(at, end));
    if (type === "VP8X") {
      chunk[8] &= 0x10; // keep only the "has transparency" flag
      width = 1 + chunk.readUIntLE(12, 3); height = 1 + chunk.readUIntLE(15, 3);
    } else if (type === "VP8 " && !width) {
      width = chunk.readUInt16LE(14) & 0x3fff; height = chunk.readUInt16LE(16) & 0x3fff;
    } else if (type === "VP8L" && !width) {
      const bits = chunk.readUInt32LE(9);
      width = 1 + (bits & 0x3fff); height = 1 + ((bits >>> 14) & 0x3fff);
    }
    if (["VP8X", "VP8 ", "VP8L", "ALPH"].includes(type)) parts.push(chunk);
    at = end;
  }
  const body = Buffer.concat(parts);
  const head = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  head.writeUInt32LE(body.length + 4, 4);
  return { ext: "webp", width, height, data: Buffer.concat([head, body]) };
}
