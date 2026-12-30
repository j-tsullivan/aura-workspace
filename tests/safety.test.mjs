import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { cleanImage } from "../tools/lib/image.mjs";
import { scanText } from "../tools/lib/safety.mjs";

test("refuses private-looking text", () => {
  // Joined at run time so this file holds nothing that looks like a real secret.
  const bad = [
    "mail me at someone@example.com", "full-width some＠example.com", "zero\u200b-width a@\u200bexample.com",
    "saved in C:\\Users\\sam\\Desktop", "saved in C:/Users/sam", "D:\\work\\x", "/home/sam/x", "/Users/sam/x", "/c/Users/sam", "/mnt/c/Users/sam", "%USERPROFILE%\\x", "\\\\server\\share",
    "ghp_" + "a1B2".repeat(9), "github_pat_" + "11AA22bb".repeat(4), "sk-" + "abc123".repeat(5), "AKIA" + "ABCD1234EFGH5678",
    "eyJ" + "hbGciOiJI.eyJzdWIiOiIx.abc", "password: hunter22", "api_key=abcd1234", "Bearer " + "abcdefghijklmnop",
    "-----BEGIN " + "RSA PRIVATE KEY-----", ".ROBLO" + "SECURITY", "discord.com/api/" + "webhooks/1/x",
    "place 123456789012", "+1 555 010 9999", "4f".repeat(20),
  ];
  for (const t of bad) assert.notDeepEqual(scanText(t), [], t);
});

test("lets ordinary updates through", () => {
  for (const t of [
    "Level 1-10 zone is playable. 6 of 6 tests pass!", "Boss drops at 0.5% / 1.2% odds", "Fixed in dd0ad31, see src/server", "<b>bold</b> & \"quotes\"",
    "Rojo 7.8.1 and Wally 0.3.2", "Ping @DabberDoug", "The token shop opens at 8:30", "Users: 2. Ratio 3:1. And/or home/away",
    "2026-12-30T04:30:23Z", "Internationalization-and-accessibility-pass", "Drop roll: rare", "🧙‍♀️ glows",
  ]) assert.deepEqual(scanText(t), [], t);
});

const chunk = (type, data) => {
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length); b.write(type, 4, "latin1"); data.copy(b, 8);
  return b;
};
const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);

test("PNG loses text, EXIF and anything after the end", () => {
  const png = Buffer.concat([sig, chunk("IHDR", ihdr), chunk("tEXt", Buffer.from("Author\0PRIVATE")), chunk("eXIf", Buffer.from("PRIVATE")),
    chunk("IDAT", deflateSync(Buffer.alloc(4))), chunk("IEND", Buffer.alloc(0)), Buffer.from("PRIVATE old pixels")]);
  const r = cleanImage(png);
  assert.equal(r.ext, "png"); assert.equal(r.width, 1);
  assert.ok(!r.data.includes("PRIVATE"));
});

test("JPEG loses EXIF and comments but keeps which way up", () => {
  const seg = (m, d) => Buffer.concat([Buffer.from([0xff, m, (d.length + 2) >> 8, (d.length + 2) & 255]), d]);
  const tiff = Buffer.from([0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0]);
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe1, Buffer.concat([Buffer.from("Exif\0\0"), tiff, Buffer.from("PRIVATE gps")])),
    seg(0xfe, Buffer.from("PRIVATE")), seg(0xc0, Buffer.from([8, 0, 20, 0, 30, 1, 1, 17, 0])), seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from([1, 0xff, 0, 2, 0xff, 0xd0, 3, 0xff, 0xd9]), Buffer.from("PRIVATE trailer")]);
  const r = cleanImage(jpg);
  assert.ok(!r.data.includes("PRIVATE"));
  assert.deepEqual([r.width, r.height], [20, 30]); // turned on its side
  assert.deepEqual(cleanImage(r.data).data, r.data); // still parses, orientation intact, nothing more to strip
});

test("WebP loses EXIF and XMP", () => {
  const c = (t, d) => { const h = Buffer.alloc(8); h.write(t, "latin1"); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d, Buffer.alloc(d.length & 1)]); };
  const body = Buffer.concat([c("VP8X", Buffer.from([0x2c, 0, 0, 0, 9, 0, 0, 4, 0, 0])), c("VP8L", Buffer.from([0x2f, 9, 0, 1, 0])), c("EXIF", Buffer.from("PRIVATE")), c("XMP ", Buffer.from("PRIVATE!"))]);
  const head = Buffer.from("RIFF\0\0\0\0WEBP", "latin1"); head.writeUInt32LE(body.length + 4, 4);
  const r = cleanImage(Buffer.concat([head, body]));
  assert.ok(!r.data.includes("PRIVATE")); assert.deepEqual([r.width, r.height], [10, 5]);
});

test("refuses other files, damaged files and oversized files", () => {
  assert.throws(() => cleanImage(Buffer.from("<svg onload=alert(1)>")), /not a PNG/);
  assert.throws(() => cleanImage(Buffer.from("GIF89a..............")), /not a PNG/);
  assert.throws(() => cleanImage(Buffer.concat([sig, chunk("IHDR", ihdr)])), /damaged/);
  assert.throws(() => cleanImage(Buffer.alloc(5 * 1024 * 1024 + 1)), /limit is 5 MB/);
});
