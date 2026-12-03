# naked matter — website

art | architecture · Kasaragod, Kerala
“It’s all about what you experience, your space, your life.”

Live: https://creez-studio.github.io/naked-matter/

## Editing the works — /admin/

Open **https://creez-studio.github.io/naked-matter/admin/** to add, edit, reorder, hide or delete works,
upload or replace photos, set captions and cover photos, and replace the hero and studio photos.
**Save & publish** makes one commit to this repo; GitHub Pages updates the site in about a minute.

Sign-in uses a GitHub fine-grained token that you create:

1. https://github.com/settings/personal-access-tokens/new
2. Repository access: **Only select repositories → naked-matter**
3. Permissions → Repository permissions → **Contents: Read and write**
4. Paste it into the editor. It stays in that browser only.

“Look around first” opens the editor in demo mode, where nothing is saved.

## Files

- `index.html` — the page (intro animation, studio, how we work, contact)
- `site.js` — draws the work list and project sections from `content/site.json`
- `content/site.json` — works, text, captions, photo paths (written by the editor)
- `images/` — original photos; `images/works/` — photos uploaded from the editor
- `admin/` — the editor
