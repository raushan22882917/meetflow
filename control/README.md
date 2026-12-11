# Autobot360 Control

One admin panel for every product on the VPS: **CallPlus** and **Web2App**. (Notemaker was retired in Nov 2026.)

- **Sidebar:** every product, with a live online/offline dot and its table count.
- **All products:** users, new users in the last 30 days and growth for each product side by side.
- **Product page:** health, user growth (7 and 30 days vs the period before), a 90-day new-users chart, growth for every table that has a created-at column (with 12-week sparklines), and every table in the database.
- **Table page:** every row, with search across all columns, sorting, paging and CSV export.
- **Row page:** view, create, edit and delete. Only changed fields are written. Deletes ask for confirmation.
- **Change log:** every create, edit, delete and export, with who did it.

It reads each database's structure live, so it works for any Postgres database without knowing the product's code.

## Safety built in

- **Admin login** (one email + scrypt-hashed password), 12-hour session, 5 login attempts per 15 minutes.
- **Protected fields:** columns whose names look like passwords, hashes, tokens, secrets, API keys or salts are never sent to the browser, never searched, never exported and can't be edited.
- **Writes only by primary key:** tables without a primary key are view-only. Any edit or delete that would touch more than one row is rolled back.
- **Per-product view-only switch:** add `"readOnly": true` to a product in `PRODUCTS`.
- **Not on the internet:** it listens on `127.0.0.1:3030` on the server only. You open it through an SSH tunnel.
- **Every change is logged** to `/data/audit.log` (a Docker volume) and to the container logs.

## First-time setup on the VPS

1. Copy the app to the server:
   ```bash
   cd /Volumes/RaushanSSD/Autobot360/meeting-ai-handle && git archive --format=tar HEAD:control | ssh root@142.93.221.187 'mkdir -p /opt/control && cd /opt/control && tar xf -'
   ```
2. On the server, run setup and start it. It asks for your admin email and a password (hidden, typed twice), hashes the password on the server, and reads the three database logins from the running containers, so no secret ever leaves the server:
   ```bash
   ssh -t root@142.93.221.187 'cd /opt/control && bash setup-env.sh && docker compose up -d --build'
   ```
   Run `bash setup-env.sh` again any time to change the admin login.

## Opening it

```bash
ssh -N -L 3030:127.0.0.1:3030 root@142.93.221.187
```
Leave that running and open http://localhost:3030.

## Updating it later

```bash
cd /Volumes/RaushanSSD/Autobot360/meeting-ai-handle && git archive --format=tar HEAD:control | ssh root@142.93.221.187 'cd /opt/control && tar xf - && docker compose up -d --build'
```
(`.env` on the server is kept: it isn't part of the archive.)

## Adding a product

Add an entry to `PRODUCTS` in `/opt/control/.env`, add its database network to `docker-compose.yml`, then `docker compose up -d`.

## Local development

```bash
cp .env.example .env.local   # point PRODUCTS at a local database
npm run dev                  # http://localhost:3030
```
