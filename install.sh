#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SETTINGS="$HOME/.claude/settings.json"
SESSIONS_DIR="$HOME/.claude/scope-drift/sessions"

echo "scope-drift installer"
echo "====================="

# 1. Install deps & compile
echo "→ Installing dependencies..."
cd "$SCRIPT_DIR"
npm install --silent

echo "→ Compiling TypeScript..."
npm run build

# 2. Create sessions directory
mkdir -p "$SESSIONS_DIR"
echo "→ Created $SESSIONS_DIR"

# 3. Merge hook into settings.json
HOOK_CMD="node $SCRIPT_DIR/dist/hook.js"

if [ ! -f "$SETTINGS" ]; then
  echo "→ Creating $SETTINGS"
  echo '{}' > "$SETTINGS"
fi

# Use node to safely merge the hook config (jq not guaranteed on macOS)
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('$SETTINGS', 'utf-8'));

if (!settings.hooks) settings.hooks = {};
if (!settings.hooks.PostToolUse) settings.hooks.PostToolUse = [];

// Check if scope-drift hook already exists
const existing = settings.hooks.PostToolUse.findIndex(h =>
  h.hooks?.some(sub => sub.command?.includes('scope-drift'))
);

const hookEntry = {
  matcher: 'Edit|Write|Read',
  hooks: [{
    type: 'command',
    command: '$HOOK_CMD',
    timeout: 5
  }]
};

if (existing >= 0) {
  settings.hooks.PostToolUse[existing] = hookEntry;
  console.log('→ Updated existing scope-drift hook in settings.json');
} else {
  settings.hooks.PostToolUse.push(hookEntry);
  console.log('→ Added scope-drift hook to settings.json');
}

fs.writeFileSync('$SETTINGS', JSON.stringify(settings, null, 2));
"

echo ""
echo "✓ scope-drift installed"
echo "  Hook fires on Edit|Write|Read tools"
echo "  Manifests stored in $SESSIONS_DIR"
echo "  Override thresholds in ~/.claude/scope-drift/config.json"
echo ""
echo "  Pair with /handoff command for full workflow:"
echo "  cp $SCRIPT_DIR/../.claude/commands/handoff.md ~/.claude/commands/"
