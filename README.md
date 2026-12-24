# UICraft

A collection of interface animations and interactions rebuilt to understand how they work. Each study includes an interactive demo, implementation code, and an explanation.

## Run locally

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. The craft studies are at `/craft`, grouped by concept (the technique behind them) at `/craft/<concept>/<slug>`. Concepts live in `src/lib/concepts.ts`; each craft names its `concept` in frontmatter. Old `/craft/<slug>` URLs redirect permanently via `scripts/craft-redirects.mjs`.

## Configuration

Set `NEXT_PUBLIC_SITE_URL` to the site's production URL when deploying. It is used for canonical URLs, the sitemap, and social metadata. The Google and Bing verification values in `.env.example` are optional.

Set `NEXT_PUBLIC_POSTHOG_KEY` to send usage events to PostHog. Without it, and in development or on localhost, nothing is sent. Events live in `src/lib/analytics.ts`; mark a page region with `data-track-area` to label the clicks inside it.

## Deploy to Cloudflare

The site exports to static files and runs on Cloudflare Workers static assets (`wrangler.jsonc`). A small Worker handles only `.mp4` requests, so videos can seek and play in Safari.

- `npm run build:cloudflare` builds `out/`. It needs `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_CLIPS_URL`, because both are baked in at build time.
- `npm run preview:cloudflare` serves `out/` locally.
- `npm run deploy:cloudflare` builds and deploys.
- `npm run deploy:apex` deploys the separate Worker that redirects `uicraft.in` to `www.uicraft.in`. It only needs to run again if that redirect changes.

`npm run build` is unchanged and still works on Vercel.

## Project structure

- `src/content/craft/` contains the MDX studies and their metadata.
- `src/components/mdx/` contains the interactive demos and MDX components.
- `src/app/` contains the routes, metadata, sitemap, robots file, and RSS feed.

Run `npm run build` to check a production build.

## License

MIT. See [LICENSE](LICENSE).
