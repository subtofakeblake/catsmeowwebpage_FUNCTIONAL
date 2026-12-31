// Pictures and videos on bookings. They're kept in pieces, because one upload can only carry so much.
import { getStore } from "@netlify/blobs";
import "../public/assets/numbers.js";

const { PART, BIGGEST } = globalThis.CMNumbers.media;
export const CODE = /^[0-9a-v]{24}$/;
export const box = () => getStore({ name: "media", consistency: "strong" });

// Makes sure every piece arrived whole. Until this has run, nobody can open it.
export const finish = async (item) => {
  const { id, kind, size } = item || {};
  if (!CODE.test(id) || !["photo", "video"].includes(kind) || !Number.isInteger(size) || size < 1 || size > (kind === "video" ? BIGGEST : PART)) return null;
  const about = (piece) => box().getMetadata(`${id}/${piece}`).then((x) => x?.metadata);
  const [small, ...parts] = await Promise.all([about("small"), ...Array.from({ length: Math.ceil(size / PART) }, (_, n) => about(n))]);
  if (!small || parts[0]?.kind !== kind || parts.some((p, n) => p?.size !== Math.min(PART, size - n * PART))) return null;
  await box().setJSON(`${id}/info`, { kind, size });
  const whole = (n, most) => (Number.isInteger(n) && n > 0 && n <= most ? n : 0);
  return { id, kind, size, w: whole(item.w, 2e4), h: whole(item.h, 2e4), secs: whole(item.secs, 1e5), added: new Date().toISOString() };
};

export const drop = async (id) => {
  if (!CODE.test(id)) return;
  await box().delete(`${id}/info`);
  const { blobs } = await box().list({ prefix: `${id}/` });
  await Promise.all(blobs.map(({ key }) => box().delete(key)));
};
