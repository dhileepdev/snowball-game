import AppKit
import SwiftUI

struct ScreenOverlayLayout {
    let frame: NSRect
    let dockTopClearance: CGFloat

    static func compute(screenFrame: NSRect, visibleFrame: NSRect) -> ScreenOverlayLayout {
        // Spans the entire visible desktop above the Dock with no separate window chrome.
        let clearance = visibleFrame.minY - screenFrame.minY
        return ScreenOverlayLayout(frame: visibleFrame, dockTopClearance: clearance)
    }
}

@MainActor
final class FloatingWindowController: NSWindowController, NSWindowDelegate {
    let gameModel: GameModel
    private var keyMonitor: Any?
    private var keyUpMonitor: Any?
    private var screenObserver: NSObjectProtocol?

    init(gameModel: GameModel) {
        self.gameModel = gameModel

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 720),
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )
        window.title = "Snowball Screen Game"
        window.isOpaque = false
        window.backgroundColor = .clear
        window.hasShadow = false
        window.ignoresMouseEvents = false
        window.isReleasedWhenClosed = false
        window.level = .floating
        window.collectionBehavior = [.moveToActiveSpace]

        super.init(window: window)
        window.delegate = self

        let rootView = GameView(model: gameModel)
        let hosting = NSHostingView(rootView: rootView)
        hosting.wantsLayer = true
        hosting.layer?.backgroundColor = NSColor.clear.cgColor
        window.contentView = hosting

        fitToMainScreenAboveDock()
        installKeyboardMonitors()
        installScreenChangeObserver()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        if let keyMonitor {
            NSEvent.removeMonitor(keyMonitor)
        }
        if let keyUpMonitor {
            NSEvent.removeMonitor(keyUpMonitor)
        }
        if let screenObserver {
            NotificationCenter.default.removeObserver(screenObserver)
        }
    }

    func fitToMainScreenAboveDock() {
        guard let window else { return }
        guard let screen = NSScreen.main ?? NSScreen.screens.first else { return }

        let layout = ScreenOverlayLayout.compute(
            screenFrame: screen.frame,
            visibleFrame: screen.visibleFrame
        )
        window.setFrame(layout.frame, display: true, animate: false)
        window.level = .floating
        gameModel.updateCanvasSize(layout.frame.size)

        print(
            String(
                format: "[SnowballScreenGame] screen.frame=%@ visibleFrame=%@ dockInset=%.1fpt level=%ld",
                NSStringFromRect(screen.frame),
                NSStringFromRect(screen.visibleFrame),
                layout.dockTopClearance,
                window.level.rawValue
            )
        )
    }

    func showAndFocus() {
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func installKeyboardMonitors() {
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            MainActor.assumeIsolated {
                guard let self else { return event }
                switch event.keyCode {
                case 123, 0: // Left Arrow / A: drive vehicle left along Dock
                    self.gameModel.setMoveInput(-1)
                    return nil
                case 124, 2: // Right Arrow / D: drive vehicle right along Dock
                    self.gameModel.setMoveInput(1)
                    return nil
                case 126, 13: // Up Arrow / W: raise launch angle
                    self.gameModel.adjustAimAngle(by: 0.06)
                    return nil
                case 125, 1: // Down Arrow / S: lower launch angle
                    self.gameModel.adjustAimAngle(by: -0.06)
                    return nil
                case 49, 36: // Space / Return: throw snowball
                    self.gameModel.throwFromKeyboard()
                    return nil
                case 15: // R: reset game & drifts
                    if event.modifierFlags.intersection([.command, .option, .control]).isEmpty {
                        self.gameModel.resetGame()
                        return nil
                    }
                    return event
                default:
                    return event
                }
            }
        }

        keyUpMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyUp) { [weak self] event in
            MainActor.assumeIsolated {
                guard let self else { return event }
                switch event.keyCode {
                case 123, 0, 124, 2:
                    self.gameModel.setMoveInput(0)
                    return nil
                default:
                    return event
                }
            }
        }
    }

    private func installScreenChangeObserver() {
        screenObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.fitToMainScreenAboveDock()
            }
        }
    }
}
