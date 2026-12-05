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

- `index.html` — Home (intro animation, studio, selected projects, contact)
- `about.html`, `projects.html`, `project.html?id=…`, `enquiry.html`, `careers.html` — the other tabs
- `site.css` — shared styles; the fixed type scale is in `:root` at the top
- `site.js` — shared header, Projects dropdown, mobile menu, footer, project cards and sliders, lightbox, enquiry forms
- Each project's **category** (Architecture, Interior, Landscaping) is set in the editor; the Projects dropdown and tabs use it
- `content/site.json` — works, text, captions, photo paths (written by the editor)
- `images/` — original photos; `images/works/` — photos uploaded from the editor
- `admin/` — the editor

## Content set in the editor (content/site.json)

- `works[].featured` — shows the project under "Selected works" on the Projects page.
- `works[].facts`, `works[].drawings`, `works[].sequences` — project facts, drawing sheets, and concept
  stages (frames of one sequence must share size and framing; they are layered one on top of the next).
- `settings.contact` — email, phone numbers (WhatsApp on/off), Instagram, studio location; used on every page.
- `settings.careers` — `showTab` (Job Enquiry tab), `portalOpen` (application form), `internship`
  (`accepting` | `closed` | `full` | `hidden`), `internDuration`, `message`.
- `fields` — the three fields of work on the Home page.

- `team.html` — founders & philosophy and the crew grid (placeholder names and photos for now; edit in team.html).
