#!/usr/bin/env bash
# PostToolUse hook: after an edit to a web file, check that its scripts / JSON still parse.
path=$(jq -r '.tool_input.file_path // empty')
[ -z "$path" ] && exit 0
rel=${path#"$CLAUDE_PROJECT_DIR"/}

case "$rel" in
  index.html|stats.html|privacy.html|service-worker.js|database.rules.json|manifest.json|capacitor.config.json|package.json|scripts/build-www.mjs) ;;
  *) exit 0 ;;
esac

cd "$CLAUDE_PROJECT_DIR" || exit 0
if ! out=$(node scripts/check-web.mjs "$rel" 2>&1); then
  echo "$out" >&2
  echo "Fix the error above in $rel." >&2
  exit 2
fi
exit 0
