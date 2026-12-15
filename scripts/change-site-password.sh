#!/bin/zsh
# Change the one site login (The Grid, Ledger, RT Management).
# Run from Claude Code with:  ! zsh scripts/change-site-password.sh
# You type the new password; it is never shown, saved to a file, or echoed.
# Updates SITE_PASSWORD in Vercel (production) and redeploys. Everyone has to
# log in again with the new password afterwards.
set -e
cd "$(dirname "$0")/.."

if ! npx -y vercel whoami >/dev/null 2>&1; then
  echo "Sign in to Vercel first:  npx vercel login"
  exit 1
fi

read -rs "pw?New site password: "; echo
read -rs "pw2?Type it again: "; echo
if [[ -z "$pw" ]]; then echo "Empty password, nothing changed."; exit 1; fi
if [[ "$pw" != "$pw2" ]]; then echo "They don't match, nothing changed."; exit 1; fi

npx -y vercel env rm SITE_PASSWORD production -y >/dev/null 2>&1 || true
printf '%s' "$pw" | npx -y vercel env add SITE_PASSWORD production >/dev/null
unset pw pw2
echo "Saved in Vercel. Redeploying so it takes effect (about a minute)..."
latest=$(npx -y vercel ls --prod 2>/dev/null | grep -o 'https://[^ ]*vercel.app' | head -1)
npx -y vercel redeploy "$latest" --environment production >/dev/null
echo "Done. Log in with the new password."
