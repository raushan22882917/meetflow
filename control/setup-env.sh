#!/usr/bin/env bash
# Run ON THE SERVER, in /opt/control, once (or again to change the admin login).
# Builds .env from the running database containers, so database passwords never leave the server.
set -euo pipefail
cd "$(dirname "$0")"

read -rp "Admin email: " ADMIN_EMAIL
while true; do
  read -rsp "Choose an admin password (12+ characters, hidden as you type): " PW1; echo
  read -rsp "Type it again: " PW2; echo
  if [ "$PW1" != "$PW2" ]; then echo "They don't match. Try again."; continue; fi
  if [ "${#PW1}" -lt 12 ]; then echo "Use at least 12 characters."; continue; fi
  case "$PW1" in *your*password*|*YOUR*PASSWORD*|*real-password*) echo "That's the example text. Make up your own password."; continue ;; esac
  break
done
# Hash it here (same scrypt settings as the app). The password is passed through the environment, not the command line.
ADMIN_PASSWORD_HASH=$(PW="$PW1" python3 -c 'import os,base64,hashlib; s=os.urandom(16); h=hashlib.scrypt(os.environ["PW"].encode(), salt=s, n=16384, r=8, p=1, dklen=64); print("scrypt:"+base64.b64encode(s).decode()+":"+base64.b64encode(h).decode())')
unset PW1 PW2

envof() { docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$1" | sed -n "s/^$2=//p" | head -1; }

python3 - "$ADMIN_EMAIL" "$ADMIN_PASSWORD_HASH" \
  "$(envof deploy-postgres-1 POSTGRES_USER)" "$(envof deploy-postgres-1 POSTGRES_PASSWORD)" "$(envof deploy-postgres-1 POSTGRES_DB)" \
  "$(envof digitalocean-postgres-1 POSTGRES_USER)" "$(envof digitalocean-postgres-1 POSTGRES_PASSWORD)" "$(envof digitalocean-postgres-1 POSTGRES_DB)" \
  "$(envof webtoapp-db-1 POSTGRES_USER)" "$(envof webtoapp-db-1 POSTGRES_PASSWORD)" "$(envof webtoapp-db-1 POSTGRES_DB)" <<'PY'
import json, secrets, sys
from urllib.parse import quote
a = sys.argv[1:]
email, pw_hash = a[0], a[1]
def url(user, pw, db, host): return f"postgresql://{quote(user, safe='')}:{quote(pw, safe='')}@{host}:5432/{quote(db, safe='')}"
products = [
  {"id": "notemaker", "name": "Notemaker", "url": "https://notemaker.autobot360.com", "color": "#38bdf8", "db": url(a[2], a[3], a[4], "deploy-postgres-1")},
  {"id": "callplus", "name": "CallPlus", "url": "https://callplus.autobot360.com", "color": "#f97316", "db": url(a[5], a[6], a[7], "digitalocean-postgres-1")},
  {"id": "web2app", "name": "Web2App", "url": "https://web2app.autobot360.com", "color": "#a78bfa", "db": url(a[8], a[9], a[10], "webtoapp-db-1")},
]
for p in products:
    if ":@" in p["db"] or "//:" in p["db"]: print(f"Warning: couldn't read the database login for {p['name']}.")
with open(".env", "w") as f:
    f.write(f"ADMIN_EMAIL={email}\n")
    f.write(f"ADMIN_PASSWORD_HASH='{pw_hash}'\n")
    f.write(f"SESSION_SECRET={secrets.token_urlsafe(48)}\n")
    f.write(f"PRODUCTS='{json.dumps(products)}'\n")
print("Wrote .env (3 products).")
PY
chmod 600 .env
echo "Done. Now run: docker compose up -d --build"
