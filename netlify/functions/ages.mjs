// Works out everyone's age from the private BIRTHDAYS setting in Netlify. Only the ages are sent out, never the dates.
// The setting looks like this:  Name YYYY-MM-DD, Name YYYY-MM-DD
export default async () => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  const ages = {};
  for (const [, name, year, day] of (process.env.BIRTHDAYS || "").matchAll(/([^,;\n]+?)\s*[:=]?\s*(\d{4})-(\d{2}-\d{2})/g)) {
    ages[name.trim().toLowerCase()] = today.slice(0, 4) - year - (today.slice(5) < day ? 1 : 0);
  }
  return new Response(JSON.stringify(ages), { headers: {
    "content-type": "application/json",
    "cache-control": "public, max-age=600",
    "netlify-cdn-cache-control": "public, max-age=600",
  } });
};

export const config = { path: "/api/ages", method: "GET" };
