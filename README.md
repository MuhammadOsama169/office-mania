# Office Mania

Created by **Muhammad Osama**.

A top-down pixel-art office game you play in the browser. Walk around with
WASD, chat with everyone, click on characters to hear their catchphrases,
solve meme puzzles at the conference monitors to unlock weapons, then knock
each other out in any room that isn't the green zone. Works single-player
out of the box; multiplayer is opt-in via Convex.

## Stack

React 19 · Vite 8 · TypeScript · Tailwind CSS v4 · Framer Motion · @dnd-kit ·
optional [Convex](https://convex.dev) for realtime state.

## Quick start

```bash
npm ci
npm run dev
```

That's it for local single-player. Open `http://localhost:5173`, pick a
character, play.

If you want credentialed login or multiplayer, copy the env template first:

```bash
cp .env.example .env.local
```

## Multiplayer (optional)

Two terminals:

```bash
npx convex dev   # starts the Convex dev backend; populates VITE_CONVEX_URL
npm run dev      # the game
```

`.env.local` is written automatically by `npx convex dev` the first time.
On a host (Netlify / Vercel) set `VITE_CONVEX_URL` as an env var — the repo
already ships `netlify.toml` and `vercel.json` with SPA fallback.

## Contributing

Pull requests welcome.

- Fork the repo, branch off `main`, open a PR.
- `npm run build` must pass before you push.
- **No secrets in commits.** `.env.local` is gitignored and must stay that
  way. Don't hard-code phone numbers / API keys anywhere in `src` or
  `convex` — use env vars.
- Prefer small focused PRs over sweeping refactors.
- Comments explain *why*, not *what* — mimic the terse style in
  `src/components/PixelAgent.tsx` and `src/components/MultiplayerSync.tsx`.
- If you touch a file while working on something else, don't also reformat
  it; keep diffs reviewable.

## A word on credentials

`src/data/credentials.ts` reads an optional JSON list from
`VITE_AVATAR_CREDS` so trusted people can "claim" a character from a guest.
It is **not authentication** — every `VITE_*` variable is baked into the
client bundle and publicly readable. See the file header for the full
caveat. For anything that actually needs auth, move the check server-side
(Convex, or any backend of your choice).

## Crawlers

`public/robots.txt` disallows all known AI / LLM crawlers (GPTBot, ClaudeBot,
CCBot, PerplexityBot, Google-Extended, etc.) plus a catch-all `User-agent: *
Disallow: /`. Well-behaved bots honour it; malicious ones won't, so it's a
hint rather than a fence.

## License

TBD — pick a license and drop a `LICENSE` file at the repo root before
making the GitHub repo public. MIT is a reasonable default for a hobby game.
