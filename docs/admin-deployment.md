# Automatic admin dashboard deployment

GitHub builds and checks the dashboard on each push to `master`. After the checks pass, the Dell runner downloads the `admin-browser` artifact and publishes it to the admin site's existing Caddy web root. Keep WSL running so the runner can receive jobs over its outbound GitHub connection.

For a tested code-only push, include `[skip deploy]` in the pushed tip commit's
message. Verification and end-to-end CI still run, but that push does not publish
the dashboard. Normal pushes retain automatic publishing. A later explicit
**Run workflow** on `master` can publish the checked build when deployment is
authorized. The flag applies to push events, not an explicit manual release.

## 1. Prepare the Dell

Run these commands in the Dell's Ubuntu WSL shell as its usual administrator:

```bash
sudo apt-get update
sudo apt-get install -y acl bash ca-certificates coreutils curl git python3 rsync util-linux
id cartjoin-deploy >/dev/null 2>&1 ||
  sudo adduser --system --group --home /var/lib/cartjoin-deploy cartjoin-deploy
systemctl status caddy --no-pager
sudo grep -RInE 'admin-cart-join|CartJoin-Admin-Dashboard|^[[:space:]]*root[[:space:]]' /etc/caddy
```

Identify the directory Caddy serves for **admin-cart-join.mahmoud-khairy.com**. Keep the dedicated `cartjoin-deploy` account outside the `sudo` and `docker` groups. The following block compares the current live dashboard bundle with the selected directory before granting access. Copy the verified absolute path printed at the end.

```bash
(
  set -eo pipefail
  read -r -p 'Absolute Caddy web root for the admin dashboard: ' selected </dev/tty
  [[ "$selected" == /* ]]
  root=$(sudo realpath -e -- "$selected")
  [[ "$root" != / && -n "$root" ]]
  url=https://admin-cart-join.mahmoud-khairy.com
  main=$(curl -fsS "$url/subscription-plans?deploy-check=$(date +%s)" |
    grep -oE 'src="(\./)?main-[[:alnum:]_-]+\.js"' | cut -d'"' -f2)
  if [[ -z "$main" ]] || ! sudo grep -Fq "src=\"$main\"" "$root/index.html" ||
     ! sudo test -s "$root/$main"; then
    echo 'Selected directory does not match the live admin dashboard.' >&2
    exit 1
  fi

  ancestors=()
  parent=$(dirname -- "$root")
  while [[ "$parent" != / ]]; do
    ancestors=("$parent" "${ancestors[@]}")
    parent=$(dirname -- "$parent")
  done
  for parent in "${ancestors[@]}"; do
    sudo -u cartjoin-deploy test -x "$parent" ||
      sudo setfacl -m u:cartjoin-deploy:--x -- "$parent"
  done
  sudo setfacl -R -P -m u:cartjoin-deploy:rwX -- "$root"
  sudo -u cartjoin-deploy test -w "$root"
  printf 'ADMIN_WEB_ROOT=%s\n' "$root"
)
```

## 2. Register the runner once

In this private repository, open **Settings → Actions → Runners → New self-hosted runner**, then select **Linux / x64**. In WSL, start a shell for the dedicated account:

```bash
sudo -Hu cartjoin-deploy bash
cd "$HOME"
```

Run the **Download** commands shown by GitHub, including its checksum check. Stay in the extracted runner directory. Copy the temporary registration token from the **Configure** section when prompted below. The prompt hides the value and keeps it out of shell history. [GitHub runner registration](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners)

```bash
set +x
read -rs -p 'GitHub runner registration token: ' registration_token; printf '\n'
./config.sh --unattended \
  --url https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend \
  --token "$registration_token" --name cartjoin-admin-dell \
  --labels cartjoin-admin-deploy --work _work
unset registration_token
pwd  # Keep this directory for the service installation.
exit
```

From your administrator shell, use the directory printed above when prompted. This installs the runner as a systemd service under `cartjoin-deploy`. Check the repository's **Runners** page for **Idle** and the `cartjoin-admin-deploy` label. [GitHub runner service](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/configure-the-application)

```bash
read -r -p 'Absolute runner directory: ' runner_dir
(cd / && sudo bash -c 'cd "$1" && ./svc.sh install cartjoin-deploy && ./svc.sh start && ./svc.sh status' bash "$runner_dir")
```

## 3. Enable and verify publishing

1. In **Settings → Secrets and variables → Actions → Variables**, create the repository variable `ADMIN_WEB_ROOT` with the verified absolute path. An empty or missing variable skips deployment.
2. For the first release, choose **Actions → CI → Run workflow**, select **master** and run it. Later pushes trigger CI automatically. Open the run's deployment job to see the artifact and publication checks.
3. Sign in with an administrator who has `subscriptions.manage`. Open **Create a package → Package mode → Commercial package**. Switch to Arabic to check **نوع الباقة → باقة تجارية**. Cancel the draft. [Live admin packages](https://admin-cart-join.mahmoud-khairy.com/subscription-plans)

To pause publishing or move the site, remove `ADMIN_WEB_ROOT` and let any active deployment finish. Verify the new root and restore the variable when ready.
