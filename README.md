# Nexora Flow — complete frontend overhaul

This package replaces the current single-file preview with a modular workspace.

## Files

- `public/index.html` — application structure and accessible controls
- `public/styles.css` — responsive visual system, dark/light themes, motion and layout
- `public/app.js` — chat, history, local storage, library, activity, settings and UI behaviour
- `src/index.js` — Cloudflare Worker API for `/api/chat` and static asset delivery

## Deploy to the existing Cloudflare Workers project

1. In your GitHub repository, replace `public/index.html` with this package's `public/index.html`.
2. Add `public/styles.css` and `public/app.js`.
3. Replace `src/index.js` with this package's `src/index.js`.
4. Keep your existing `wrangler.jsonc` and its `AI` binding. The asset directory must remain `./public`.
5. Commit the changes to `main`. Cloudflare should build and deploy automatically.

The existing `/api/chat` route remains. The frontend sends the recent conversation as `{ "messages": [...] }`; the Worker also accepts the older `{ "message": "..." }` format.

## Important

- Conversations are saved in the current browser using localStorage. They are not synced between devices.
- The AI is provided by your configured Cloudflare Workers AI binding. Usage is subject to Cloudflare's current plan limits and model availability; it is not unlimited.
- Attachments and external tools are visibly disabled/not implemented rather than pretending to work.
- The interface uses a non-streaming response because the current Worker endpoint returns a completed response.
- No API key is exposed in the browser.

## Health check

After deployment, open `/api/health` on your Worker URL. A healthy response looks like:

`{"status":"ok","service":"Nexora Flow"}`

Then send a short message in the chat. If the AI call fails, check the Cloudflare Worker logs and confirm that the Workers AI binding is named exactly `AI`.
