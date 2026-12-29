# The Cat's Meow, version 2

- `content.json`: every word on the site, and the year you started cat sitting.
- `public/`: the site itself. The six pages are made from `content.json`, so don't edit them by hand.
- `public/cm-editor.html`: the site editor.
- `netlify/functions/`: the ages, and the visit counter behind the Analytics tab.

After changing `content.json` or `public/assets/render.js` by hand, run `node build.mjs`. The editor does this for you when you publish.

## Going live

1. In Netlify, open Project configuration > Environment variables and add a variable.
   - Key: `BIRTHDAYS`
   - Value: `Name YYYY-MM-DD, Name YYYY-MM-DD`, with the names spelled the same as on the site
   - Tick "Contains secret values"
2. In the GitHub repo `subtofakeblake/catsmeowwebpage_FUNCTIONAL`, replace everything with what's in this folder.
3. Netlify reads `netlify.toml` and serves `public/`. In Netlify's build settings, "Publish directory" must be empty or `public`.
4. Open `catsmeowhighlands.com/cm-editor.html` and enter your GitHub key.

Never write a birthday in this folder: the repo is public. If you change `BIRTHDAYS` later, start a new deploy in Netlify so it takes effect.

## Making a GitHub key

Open https://github.com/settings/personal-access-tokens/new?name=Cats+Meow+site+editor&contents=write&expires_in=366

- Repository access: "Only select repositories", then `catsmeowwebpage_FUNCTIONAL`
- Permissions: Contents, "Read and write"

Anyone with the key can change the site, so don't put it in the repo or send it to anyone. If it gets out, delete it on GitHub and make a new one.
