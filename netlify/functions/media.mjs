// Shows and takes in the pictures and videos on bookings. Adding needs the editor's GitHub key.
// Looking needs the picture's own long random code, which only the booking's link gives out.
import allowed from "../allowed.mjs";
import { CODE, box } from "../media.mjs";

const { PART, BIGGEST } = globalThis.CMNumbers.media;
const say = (status, words) => new Response(JSON.stringify(words), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const KEEP = { "cache-control": "private, max-age=31536000, immutable", "x-robots-tag": "noindex" };

// What the first bytes say it is, whatever the file was called.
const kindOf = (bytes) => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "photo";
  return ["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(String.fromCharCode(...bytes.slice(4, 8))) ? "video" : "";
};

const take = async (req, id, piece) => {
  if (!(await allowed(req))) return say(401, { error: "locked" });
  const small = piece === "small";
  if (!small && !(/^\d{1,2}$/.test(piece) && piece * PART < BIGGEST)) return say(400, { error: "wrong" });
  if (await box().getMetadata(`${id}/info`)) return say(409, { error: "done" }); // finished ones never change
  const body = await req.arrayBuffer(), kind = kindOf(new Uint8Array(body, 0, Math.min(8, body.byteLength)));
  if (!body.byteLength || body.byteLength > (small ? 1e6 : PART) || (small && kind !== "photo") || (piece === "0" && !kind)) return say(400, { error: "wrong" });
  await box().set(`${id}/${small ? piece : Number(piece)}`, body, { metadata: { size: body.byteLength, kind: small || piece === "0" ? kind : "" } });
  return say(200, { size: body.byteLength });
};

const show = async (req, id, piece) => {
  const read = (part) => box().get(`${id}/${part}`, { type: "arrayBuffer" });
  const info = await box().get(`${id}/info`, { type: "json" });
  if (!info) return say(404, { error: "gone" });
  const type = { ...KEEP, "content-type": info.kind === "video" ? "video/mp4" : "image/jpeg" }, parts = Math.ceil(info.size / PART);
  if (piece !== undefined) {
    if (piece !== "small" && !(/^\d{1,2}$/.test(piece) && piece < parts)) return say(404, { error: "gone" });
    const data = await read(piece === "small" ? piece : Number(piece));
    return data ? new Response(data, { headers: piece === "small" ? { ...type, "content-type": "image/jpeg" } : { ...type, "content-type": "application/octet-stream" } }) : say(404, { error: "gone" });
  }
  if (info.kind === "photo") return new Response(await read(0), { headers: type });
  // Videos play while they load, so the browser asks for a stretch of bytes. It gets what's left of that piece, then asks again.
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (m && (m[1] || m[2])) {
    const from = m[1] ? Number(m[1]) : Math.max(0, info.size - Number(m[2])), n = Math.floor(from / PART);
    const to = Math.min(m[1] && m[2] ? Number(m[2]) : info.size - 1, (n + 1) * PART - 1, info.size - 1);
    if (from >= info.size || to < from) return new Response(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
    const data = (await read(n)).slice(from - n * PART, to - n * PART + 1);
    return new Response(data, { status: 206, headers: { ...type, "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${info.size}`, "content-length": String(data.byteLength) } });
  }
  let n = 0;
  const all = new ReadableStream({ async pull(c) { if (n < parts) c.enqueue(new Uint8Array(await read(n++))); if (n >= parts) c.close(); } });
  return new Response(all, { headers: { ...type, "accept-ranges": "bytes" } });
};

export default async (req) => {
  const [id, piece, extra] = new URL(req.url).pathname.split("/").slice(3);
  try {
    if (!CODE.test(id) || extra !== undefined) return say(404, { error: "gone" });
    if (req.method === "PUT") return await take(req, id, piece || "");
    return req.method === "GET" ? await show(req, id, piece) : say(405, { error: "wrong" });
  } catch (e) {
    console.error("media:", e.message);
    return say(500, { error: "broken" });
  }
};

export const config = { path: ["/api/media/:id", "/api/media/:id/:piece"], method: ["GET", "PUT"] };
