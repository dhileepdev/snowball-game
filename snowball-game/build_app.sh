#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "Building SnowballGame (release)..."
swift build -c release

APP_DIR="$SCRIPT_DIR/dist/SnowballGame.app"
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"

cp "$SCRIPT_DIR/.build/release/SnowballGame" "$APP_DIR/Contents/MacOS/SnowballGame"
cp "$SCRIPT_DIR/Info.plist" "$APP_DIR/Contents/Info.plist"
chmod +x "$APP_DIR/Contents/MacOS/SnowballGame"

if command -v codesign >/dev/null 2>&1; then
  codesign --force --deep --sign - "$APP_DIR"
fi

echo "App bundle ready at: $APP_DIR"
echo "Launch with: open \"$APP_DIR\""
