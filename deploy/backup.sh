#!/bin/sh
# Nightly Postgres backup for the Notemaker stack. Keeps 14 days. Install: see README "Backups".
set -eu
DIR=${BACKUP_DIR:-/opt/backups/notemaker}
mkdir -p "$DIR"
STAMP=$(date -u +%Y%m%d-%H%M)
cd /opt/projects/notemaker/deploy
docker compose exec -T postgres pg_dump -U notemaker -d notemaker --no-owner | gzip -9 > "$DIR/notemaker-$STAMP.sql.gz.tmp"
mv "$DIR/notemaker-$STAMP.sql.gz.tmp" "$DIR/notemaker-$STAMP.sql.gz"
find "$DIR" -name 'notemaker-*.sql.gz' -mtime +14 -delete
echo "backup ok: $DIR/notemaker-$STAMP.sql.gz ($(du -h "$DIR/notemaker-$STAMP.sql.gz" | cut -f1))"
