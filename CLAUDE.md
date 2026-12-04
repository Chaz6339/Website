# CLAUDE.md (project)

Personal portfolio website. Static site, hosted free on Vercel. Layers on top of the
global `~/.claude/CLAUDE.md`.

## Permanent rules

- **Dev server must be running during every working session.** Start it at the beginning
  of a session (if not already up) so the user can watch the site live beside the
  conversation. Report the localhost URL as soon as it is up. Run it in the background.
  - Command: `python3 -m http.server 3000` from the project root
  - URL: http://localhost:3000
- **The user is the designer.** Do not make visual design decisions (palette, typography,
  layout, motion) unprompted. Implement what the user specifies; ask when a design
  choice is open. Placeholder styling stays deliberately minimal until told otherwise.
- Design guidance: the `frontend-design` skill (anthropics/skills). Use it as a
  reference/checklist; the user's stated direction always wins over its defaults.

## Stack

- Plain HTML/CSS/JS. No build step, no dependencies. Vercel serves it zero-config.
- Entry point: `index.html`.

## Checks

None defined yet (no tests, linter, or type-checker). Say so at completion instead of
skipping silently.
