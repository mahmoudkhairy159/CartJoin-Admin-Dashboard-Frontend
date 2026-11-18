#!/usr/bin/env bash
# Publish a downloaded Angular browser build to the admin site's existing Caddy root.
set -euo pipefail
umask 022

die() { printf 'Admin deployment failed: %s\n' "$*" >&2; exit 1; }
[[ $# == 2 ]] || die "Usage: $0 SOURCE_DIR WEB_ROOT"
source_dir=$(realpath -e -- "$1")
web_root=$(realpath -e -- "$2")
[[ -d $source_dir && -d $web_root && $web_root != / && $source_dir != / ]] ||
  die "Supply the built browser directory and the existing admin site directory."
[[ "$source_dir/" != "$web_root/"* && "$web_root/" != "$source_dir/"* ]] ||
  die "Build and web root must be separate directories."

origin=${CARTJOIN_ADMIN_ORIGIN:-https://admin-cart-join.mahmoud-khairy.com}
[[ $origin == https://admin-cart-join.mahmoud-khairy.com || $origin =~ ^http://127\.0\.0\.1:[0-9]+$ ]] ||
  die "The origin must be the CartJoin admin hostname or a loopback test server."

main_bundle() {
  grep -oE 'src="(\./|/)?main-[[:alnum:]_-]+\.js"' "$1" | cut -d'"' -f2 | sed -E 's,^(\./|/),,'
}
for directory in "$source_dir" "$web_root"; do
  main=$(main_bundle "$directory/index.html") || die "Missing Angular entry in $directory/index.html."
  [[ $main =~ ^main-[[:alnum:]_-]+\.js$ && -s $directory/$main ]] ||
    die "Missing main JavaScript bundle in $directory."
done
incoming_main=$(main_bundle "$source_dir/index.html")
[[ -z $(find "$source_dir" ! -type d ! -type f -print -quit) ]] ||
  die "The artifact must contain ordinary files and directories only."
for lang in en ar; do
  python3 -c 'import json,sys; d=json.load(open(sys.argv[1], encoding="utf-8")); sys.exit(0 if isinstance(d,dict) and d else 1)' \
    "$source_dir/i18n/$lang.json" || die "Invalid $lang translation catalog in the build."
done

# Lock the directory itself. No lockfile or privileged service is required.
exec 9<"$web_root"
flock -x 9
work=$(mktemp -d)
probe=''
entry=''
cleanup() {
  [[ -z $probe ]] || rm -f -- "$probe"
  [[ -z $entry ]] || rm -f -- "$entry"
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

fetch() {
  curl --fail --silent --show-error --compressed --connect-timeout 5 --max-time 25 \
    -H 'Cache-Control: no-cache' "$origin/$1?deploy=${probe##*/}-$RANDOM" -o "$2"
}

# Identical old builds can exist in several directories. Prove Caddy serves this exact root.
probe=$(mktemp "$web_root/cartjoin-deploy-XXXXXXXXXX")
printf 'CartJoin admin %s-%s\n' "$RANDOM" "$RANDOM" > "$probe"
chmod 0644 "$probe"
fetch "${probe##*/}" "$work/probe" && cmp -s -- "$probe" "$work/probe" ||
  die "The public admin hostname did not serve the probe from $web_root. Check the Caddy root and tunnel."

# rsync atomically replaces individual files and keeps hashes needed by open browser tabs.
rsync -rc --exclude=/index.html -- "$source_dir/" "$web_root/"
entry=$(mktemp "$web_root/.cartjoin-index-XXXXXXXXXX")
install -m 0644 -- "$source_dir/index.html" "$entry"
mv -fT -- "$entry" "$web_root/index.html"
entry=''

verify_release() {
  fetch 'subscription-plans' "$work/index" && [[ $(main_bundle "$work/index") == "$incoming_main" ]] || return 1
  local file
  for file in "$incoming_main" i18n/en.json i18n/ar.json; do
    fetch "$file" "$work/asset" && cmp -s -- "$source_dir/$file" "$work/asset" || return 1
  done
}

for delay in 0 2 4 6; do
  sleep "$delay"
  if verify_release; then
    printf 'Verified admin dashboard at %s with %s and both language catalogs.\n' "$origin" "$incoming_main"
    exit 0
  fi
done
die "Files are published to $web_root, but the public release could not be verified. Check Caddy and Cloudflare, then rerun the deployment."
