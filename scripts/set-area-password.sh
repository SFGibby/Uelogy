#!/bin/zsh
# Set or change the password for one locked area (see lib/area-auth.ts).
# Run from Claude Code with:  ! zsh scripts/set-area-password.sh PULLTHROUGH_PASSWORD
# You type the password; it is never shown, saved to a file, or echoed.
# Saves it in Vercel (production) and redeploys. Changing it signs everyone out of that area.
set -e
cd "$(dirname "$0")/.."
var="$1"
if [[ -z "$var" ]]; then echo "Usage: zsh scripts/set-area-password.sh PULLTHROUGH_PASSWORD"; exit 1; fi

if ! npx -y vercel whoami >/dev/null 2>&1; then
  echo "Sign in to Vercel first:  npx vercel login"
  exit 1
fi

read -rs "pw?New password for $var: "; echo
read -rs "pw2?Type it again: "; echo
if [[ -z "$pw" ]]; then echo "Empty password, nothing changed."; exit 1; fi
if [[ "$pw" != "$pw2" ]]; then echo "They don't match, nothing changed."; exit 1; fi

npx -y vercel env rm "$var" production -y >/dev/null 2>&1 || true
printf '%s' "$pw" | npx -y vercel env add "$var" production >/dev/null
unset pw pw2
echo "Saved in Vercel. Redeploying so it takes effect (about a minute)..."
latest=$(npx -y vercel ls --prod 2>/dev/null | grep -o 'https://[^ ]*vercel.app' | head -1)
npx -y vercel redeploy "$latest" --environment production >/dev/null
echo "Done."
