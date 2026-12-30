// Says yes only to a GitHub key that can change the site's repo, the same key that opens the editor.
import repo from "../public/assets/repo.mjs";

export default async (req) => {
  const key = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!key) return false;
  const res = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.name}`, {
    headers: { authorization: `Bearer ${key}`, accept: "application/vnd.github+json", "user-agent": "site-editor" },
  });
  return res.ok && (await res.json()).permissions?.push === true;
};
