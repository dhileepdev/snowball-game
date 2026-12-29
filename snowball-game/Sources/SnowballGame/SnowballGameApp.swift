import AppKit
import SwiftUI

@main
struct SnowballGameApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        Settings {
            EmptyView()
        }
        .commands {
            CommandMenu("Game") {
                Button("Add Snow Burst") {
                    appDelegate.gameModel.dropSnowBurst()
                }
                .keyboardShortcut("s", modifiers: [.command, .shift])

                Button("Toggle Auto-Scoop Vehicle") {
                    appDelegate.gameModel.toggleAutoDrive()
                }

                Button("Reset Score & Snow") {
                    appDelegate.gameModel.resetGame()
                }
                .keyboardShortcut("r", modifiers: [.command])
            }
        }
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let gameModel = GameModel()
    var windowController: FloatingWindowController?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        let controller = FloatingWindowController(gameModel: gameModel)
        self.windowController = controller
        controller.showAndFocus()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationWillTerminate(_ notification: Notification) {
        gameModel.stopLoop()
    }
}
