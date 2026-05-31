# CricketLive Pro Max Deployment

This setup gives you one shared backend database so updates from any device are visible everywhere.

## 1) Deploy Backend (`server.js`)

Deploy this folder on Render/Railway as a Node web service.

- Build Command: `npm install`
- Start Command: `npm start`
- Node version: `18+`

After deploy, verify:

- `https://YOUR-BACKEND-URL/api/health` returns `ok: true`

## 2) Connect Netlify Frontend to Backend

In [netlify.toml](/C:/Users/91738/OneDrive/Desktop/Cricket/Cricket/netlify.toml:1), replace:

`https://your-backend-url.onrender.com`

with your real backend URL, then redeploy Netlify.

This proxies all frontend `/api/*` calls to your backend.

## 3) Verify Cross-Device Sync

1. Open admin panel on device A, add/update match.
2. Open site on device B.
3. Update should appear in a few seconds (auto pull sync).

## Notes

- Data is stored by backend, not by one device.
- If backend is down, app uses local fallback temporarily.
- For long-term production, use persistent disk/database for backend storage.

