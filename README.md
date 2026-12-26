# Contest Alert

React dashboard and Node.js / Express API backed by MongoDB. Codeforces supplies its own contests. Clist supplies LeetCode and CodeChef contests. Agenda refreshes contests and Codeforces and LeetCode ratings every six hours. Socket.IO tells connected dashboards to fetch the updated schedule after ingestion.

## Local setup

Use Node.js 22.12+ and a MongoDB database. From the repository root, run the following once.

```sh
npm ci --prefix server
npm ci --prefix client
cp -n server/.env.example server/.env
```

Fill in the ignored server/.env file. Set MONGO_URI with a database name, independent JWT_SECRET and JWT_REFRESH_SECRET values, CLIST_USERNAME, CLIST_API_KEY, EMAIL_USER and EMAIL_APP_PASSWORD (Gmail app password). Keep CLIENT_URL=http://localhost:5173 and PORT=5001 for development. Leave VITE_API_URL unset so Vite proxies both /api and /socket.io.

Run `npm run dev --prefix server` and `npm run dev --prefix client` in separate terminals. Open http://localhost:5173. Register, select platforms and reminder times, then link Codeforces and LeetCode handles on Profile.

## Checks

```sh
npm test --prefix server
npm run build --prefix client
npm run lint --prefix client
```

The automated tests use fixtures. For a live check use a dedicated test database and mailbox. Verify all three contest feeds and confirm both recurring jobs in agendaJobs. A contest more than 24 hours away should have jobs for 1440, 180 and 60 minutes before its start. Check that ratings survive reloading, that an expired 15-minute access token refreshes with the seven-day cookie, and that an open dashboard updates after ingestion.

The notification log uniquely indexes user, contest, reminder time and channel. Workers claim this key before sending. A temporary SMTP rejection gets one retry. An interrupted send can leave a sending record. Check mail delivery before manually retrying an uncertain outcome.

## DigitalOcean deployment

Use a Basic Ubuntu 24.04 Droplet with a public IPv4 address. The 512 MiB plan is suitable for a small demo with an external database. Build React locally to save memory. Monitor available RAM and billing. Credits do not cap usage.

1. Point a hostname at the Droplet. Allow web traffic on 80 and 443 and restrict SSH to your IP. Install Node.js 22.12+ at /usr/bin/node and Caddy as a system service.
2. Create a non-login service user named `contestalert`. Copy `client/dist`, `server/src`, `server/package.json`, `server/package-lock.json` and `deploy` into matching paths under `/opt/contest-alert`. Keep the client build readable by Caddy. Run `npm ci --prefix /opt/contest-alert/server --omit=dev` on the Droplet.
3. Create a private server/.env on the Droplet, owned by contestalert with mode 600. Set fresh JWT secrets, PORT=5001, NODE_ENV=production, CLIENT_URL to the HTTPS origin, and the Clist credentials. Use a MongoDB Atlas URI including a database name. Allow the Droplet IP in Atlas.
4. DigitalOcean blocks standard SMTP ports. Use a relay supporting STARTTLS on 2525, such as Brevo. Set SMTP_HOST to the provider hostname, SMTP_PORT=2525, SMTP_USER to the SMTP login, EMAIL_USER to the verified sender, and EMAIL_APP_PASSWORD to the SMTP key. Test outbound connectivity before relying on reminders.
5. Replace contests.example.com in deploy/Caddyfile with your hostname. On a dedicated Droplet install that file as /etc/caddy/Caddyfile and deploy/contest-alert.service as /etc/systemd/system/contest-alert.service. Run the following commands.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl daemon-reload
sudo systemctl enable --now contest-alert caddy
sudo systemctl reload caddy
sudo journalctl -u contest-alert -n 50
```

Repeat the live checks over HTTPS and verify that the scheduled jobs persist after restarting the service.
