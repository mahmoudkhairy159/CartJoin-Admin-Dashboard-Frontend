#!/usr/bin/env bash
set -euo pipefail

publisher="$(cd -- "$(dirname -- "$0")" && pwd)/deploy-admin.sh"
fixture="$(mktemp -d)"
server_pid=
cleanup() {
  if [[ -n "$server_pid" ]]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  rm -rf -- "$fixture"
}
trap cleanup EXIT
cd "$fixture"

make_build() {
  local dir=$1 hash=$2
  mkdir -p "$dir/i18n"
  printf '<html><head><base href="/"></head><body><app-root></app-root><script src="main-%s.js" type="module"></script></body></html>\n' "$hash" > "$dir/index.html"
  printf 'console.log("%s");\n' "$hash" > "$dir/main-$hash.js"
  printf '{"billingOps":{"commercialPackage":"Commercial package"},"release":"%s"}\n' "$hash" > "$dir/i18n/en.json"
  printf '{"billingOps":{"commercialPackage":"باقة تجارية"},"release":"%s"}\n' "$hash" > "$dir/i18n/ar.json"
}
make_build public AAAAAAAA
make_build release BBBBBBBB
cp -R public wrong-root

# Bind an ephemeral port and mirror Caddy's SPA route for the live check.
python3 - <<'PY' &
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory="public", **kwargs)

    def do_GET(self):
        if urlsplit(self.path).path == "/subscription-plans":
            self.path = "/index.html"
        super().do_GET()

    def log_message(self, *_):
        pass

with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
    Path("port").write_text(str(server.server_port))
    server.serve_forever()
PY
server_pid=$!
for _ in {1..100}; do
  [[ -s port ]] && break
  sleep 0.05
done
export CARTJOIN_ADMIN_ORIGIN="http://127.0.0.1:$(cat port)"

# An old release copied elsewhere has the same entry and bundle as the live one.
# The publisher must still reject that directory.
if bash "$publisher" "$PWD/release" "$PWD/wrong-root"; then
  echo 'Publisher accepted the wrong document root' >&2
  exit 1
fi
cmp wrong-root/index.html public/index.html
test ! -e wrong-root/main-BBBBBBBB.js

cp -R release incomplete
rm -- incomplete/main-BBBBBBBB.js
if bash "$publisher" "$PWD/incomplete" "$PWD/public"; then
  echo 'Publisher accepted a missing entry bundle' >&2
  exit 1
fi
cmp wrong-root/index.html public/index.html

for attempt in 1 2; do
  echo "Publishing the same release, attempt $attempt"
  bash "$publisher" "$PWD/release" "$PWD/public"
  cmp release/index.html public/index.html
  cmp release/main-BBBBBBBB.js public/main-BBBBBBBB.js
  cmp release/i18n/en.json public/i18n/en.json
  cmp release/i18n/ar.json public/i18n/ar.json
  cmp wrong-root/main-AAAAAAAA.js public/main-AAAAAAAA.js
done
echo 'Static deployment smoke check passed'
