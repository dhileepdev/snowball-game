# Snowball Game (macOS SwiftUI + AppKit)

A compact, offline-only macOS snowball game whose floating `NSWindow` sits just above the Dock on the main display using `NSScreen.main.visibleFrame`.

## Build & Run on macOS

Requires macOS 13+ with Xcode Command Line Tools installed.

```bash
cd snowball-game
swift build
swift test
chmod +x build_app.sh
./build_app.sh
open dist/SnowballGame.app
```

When launched, the app prints its computed screen metrics (`screen.frame`, `visibleFrame`, `window.frame`, `clearanceAboveDock`, and `level`) to stdout so you can verify the exact Y-position relative to the Dock.

## Controls

- **Drag** anywhere on the canvas to pull back and aim using the live dotted arc preview, then release to throw.
- **Click** any point on the canvas to launch a parabolic arc directly toward it.
- **Up / Down arrows** adjust aim angle; **Left / Right arrows** adjust throw power.
- **Space / Return** (or **Throw Again** button) throws or readies the next snowball.
- **R** (or **Reset** button) resets the score.
- **Dock Align** button (or `Shift+Cmd+D`) re-anchors the window just above the Dock.
