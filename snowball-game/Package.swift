// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "SnowballGame",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "SnowballGame", targets: ["SnowballGame"])
    ],
    targets: [
        .executableTarget(
            name: "SnowballGame",
            path: "Sources/SnowballGame"
        ),
        .testTarget(
            name: "SnowballGameTests",
            dependencies: ["SnowballGame"],
            path: "Tests/SnowballGameTests"
        )
    ]
)
