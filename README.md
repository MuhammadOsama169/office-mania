# Office Mania

A browser-based multiplayer office scene built with React, Vite, and (optionally) Convex for realtime state.

## Stack
- React 19 + TypeScript + Vite 8
- Tailwind CSS v4
- GSAP + Framer Motion for animation
- Convex (optional) for realtime backend

## Local development

```bash
npm ci
cp .env.example .env.local   # then fill in values
npm run dev
```

The app runs without Convex configured — `VITE_CONVEX_URL` can be left empty during early development. When you're ready for realtime state, run `npx convex dev` (see below).

## Environment variables

| Variable | Purpose | Where set |
| --- | --- | --- |
| `VITE_CONVEX_URL` | Convex deployment URL (prod or dev) | `.env.local` locally, host dashboard in prod |
| `VITE_AVATAR_CREDS` | JSON array of `{ name, phone, code }` avatar credentials. **Note: `VITE_*` vars are bundled into the client and readable by anyone with the site URL — this is not real auth.** | `.env.local` locally, host dashboard in prod |

## Convex setup

First time only:

```bash
npx convex dev
```

This creates a Convex project, writes `CONVEX_DEPLOYMENT` + `VITE_CONVEX_URL` into `.env.local`, and starts a dev function server. Leave it running alongside `npm run dev`.

For production:

```bash
npx convex deploy
```

This pushes the functions in `convex/` to your prod deployment and prints the prod URL. Put that URL in `VITE_CONVEX_URL` in your Vercel/Netlify dashboard.

## Deployment

The project ships with configs for both hosts. Pick one.

### Vercel
1. Import the repo in the Vercel dashboard.
2. Framework preset: **Vite** (auto-detected).
3. Add env vars `VITE_CONVEX_URL` and `VITE_AVATAR_CREDS`.
4. Deploy.

### Netlify
1. Import the repo in the Netlify dashboard.
2. Build settings auto-loaded from `netlify.toml` (`npm run build` → `dist`).
3. Add env vars `VITE_CONVEX_URL` and `VITE_AVATAR_CREDS`.
4. Deploy.

Both configs include an SPA fallback so any path falls back to `index.html`.
