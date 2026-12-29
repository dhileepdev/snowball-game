import Foundation
import CoreGraphics

enum VehicleTask {
    case scooping
    case delivering
    case depositing
}

struct DeliveryClod: Identifiable {
    let id = UUID()
    var position: CGPoint
    var start: CGPoint
    var target: CGPoint
    var t: CGFloat = 0
    let duration: CGFloat = 0.34
    let radius: CGFloat
    let amount: CGFloat
}

struct CompletedGiant: Identifiable {
    let id = UUID()
    let isLeftSide: Bool
    let slotIndex: Int
    let scale: CGFloat
    let styleIndex: Int
    var hopProgress: CGFloat = 0
    var swayPhase: CGFloat = 0
}

struct SnowballProjectile: Identifiable {
    let id = UUID()
    var position: CGPoint
    var velocity: CGVector
    var bounces: Int = 0
    var trail: [CGPoint] = []
}

struct SnowParticle: Identifiable {
    let id = UUID()
    var position: CGPoint
    var velocity: CGPoint
    var radius: CGFloat
    var alpha: Double
    var life: Double
    var maxLife: Double
    var isAccent: Bool
}

struct FloatingScorePopup: Identifiable {
    let id = UUID()
    var position: CGPoint
    var text: String
    var alpha: Double
    var life: Double
    let maxLife: Double = 0.9
}

struct FallingFlake: Identifiable {
    let id = UUID()
    var x: CGFloat
    var y: CGFloat
    var vx: CGFloat
    var vy: CGFloat
    var radius: CGFloat
    var opacity: Double
    var snowAmount: CGFloat
}

enum TargetStyle: CaseIterable {
    case snowman
    case bullseye
    case pineOrnament
}

struct TargetEntity: Identifiable {
    let id = UUID()
    var center: CGPoint
    var radius: CGFloat = 24
    var style: TargetStyle
    var isHit: Bool = false
    var popScale: CGFloat = 0.25
    var bobPhase: CGFloat = 0
}

@MainActor
final class GameModel: ObservableObject {
    static let gravity: CGFloat = 640.0
    static let snowballRadius: CGFloat = 9.5
    static let maxLaunchSpeed: CGFloat = 1080.0
    static let slingshotPowerScale: CGFloat = 4.9
    static let bounceRestitution: CGFloat = 0.44
    static let bounceFriction: CGFloat = 0.68
    static let maxPackedSnowballs = 6
    static let driftBinsCount = 30
    static let maxDriftHeight: CGFloat = 20.0
    static let vehicleWidth: CGFloat = 84.0
    static let vehicleSpeed: CGFloat = 158.0

    @Published var canvasSize: CGSize = CGSize(width: 1280, height: 720)
    @Published var driftBins: [CGFloat] = []
    @Published var vehicleX: CGFloat = 640
    @Published var vehicleFacing: CGFloat = 1
    @Published var wheelAngle: CGFloat = 0
    @Published var vehicleTask: VehicleTask = .scooping
    @Published var carrySnow: CGFloat = 0
    @Published var scoopProgress: CGFloat = 0.35
    @Published var packedSnowballs: Int = 3
    @Published var autoDrive: Bool = true

    @Published var giantProgress: CGFloat = 0.14
    @Published var giantsBuilt: Int = 0
    @Published var activeGiantPulse: CGFloat = 0
    @Published var completedGiants: [CompletedGiant] = []
    @Published var deliveryClods: [DeliveryClod] = []

    @Published var projectiles: [SnowballProjectile] = []
    @Published var targets: [TargetEntity] = []
    @Published var particles: [SnowParticle] = []
    @Published var popups: [FloatingScorePopup] = []
    @Published var flakes: [FallingFlake] = []

    @Published var isDragging: Bool = false
    @Published var dragStart: CGPoint = .zero
    @Published var dragCurrent: CGPoint = .zero
    @Published var hoverPoint: CGPoint?
    @Published var keyboardAimAngle: CGFloat = .pi / 3.3
    @Published var keyboardPower: CGFloat = 720
    @Published var showKeyboardPreview: Bool = false

    @Published var score: Int = 0
    @Published var throwsCount: Int = 0
    @Published var hitsCount: Int = 0
    @Published var streak: Int = 0
    @Published var bestStreak: Int = 0
    @Published var lastEventText: String = "Vehicle sweeps every flake on the Dock to build Snow Giants little by little"

    private var vehicleVx: CGFloat = 0
    private var moveInput: CGFloat = 0
    private var depositCooldown: TimeInterval = 0
    private var timer: Timer?
    private var lastTick: TimeInterval = 0

    var dockSpanWidth: CGFloat {
        min(640, max(340, canvasSize.width * 0.44))
    }

    var dockLeft: CGFloat { (canvasSize.width - dockSpanWidth) / 2 }
    var dockRight: CGFloat { dockLeft + dockSpanWidth }
    var dockTopY: CGFloat { canvasSize.height }

    var giantBuildX: CGFloat {
        max(dockLeft + 90, dockRight - 36)
    }

    var giantStageLabel: String {
        if giantProgress < 0.42 { return "Base" }
        if giantProgress < 0.74 { return "Torso" }
        return "Head"
    }

    var vehicleMinX: CGFloat { dockLeft + Self.vehicleWidth / 2 - 4 }
    var vehicleMaxX: CGFloat { max(vehicleMinX, giantBuildX - 68) }

    var launcherOrigin: CGPoint { CGPoint(x: vehicleX, y: dockTopY - 42) }

    init(autoStartTimer: Bool = true) {
        resetDrifts(seeded: true)
        seedFlakes(count: 62)
        spawnInitialTargets()
        vehicleX = (vehicleMinX + vehicleMaxX) / 2
        if autoStartTimer {
            startLoop()
        }
    }

    func startLoop() {
        timer?.invalidate()
        lastTick = ProcessInfo.processInfo.systemUptime
        timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                let now = ProcessInfo.processInfo.systemUptime
                let dt = min(max(now - self.lastTick, 0), 0.05)
                self.lastTick = now
                self.step(dt: dt)
            }
        }
    }

    func stopLoop() {
        timer?.invalidate()
        timer = nil
    }

    func updateCanvasSize(_ newSize: CGSize) {
        guard newSize.width > 200, newSize.height > 180 else { return }
        canvasSize = newSize
        vehicleX = min(max(vehicleX, vehicleMinX), vehicleMaxX)
    }

    func setMoveInput(_ direction: CGFloat) {
        moveInput = direction == 0 ? 0 : (direction > 0 ? 1 : -1)
    }

    func toggleAutoDrive() {
        autoDrive.toggle()
        lastEventText = autoDrive
            ? "Auto-scoop enabled • Vehicle gathers all snow to grow Snow Giants"
            : "Manual drive • Use ←/→ or A/D to scoop and deliver snow"
    }

    func dropSnowBurst() {
        for _ in 0..<48 {
            flakes.append(
                FallingFlake(
                    x: CGFloat.random(in: dockLeft...dockRight),
                    y: CGFloat.random(in: 0...140),
                    vx: CGFloat.random(in: -16...16),
                    vy: CGFloat.random(in: 74...142),
                    radius: CGFloat.random(in: 2.0...4.5),
                    opacity: Double.random(in: 0.7...0.95),
                    snowAmount: 2.9
                )
            )
        }
        lastEventText = "Fresh snowfall landing on the Dock for the Snow Giant!"
    }

    func resetGame() {
        score = 0
        throwsCount = 0
        hitsCount = 0
        streak = 0
        bestStreak = 0
        projectiles.removeAll()
        deliveryClods.removeAll()
        particles.removeAll()
        popups.removeAll()
        completedGiants.removeAll()
        giantsBuilt = 0
        giantProgress = 0.14
        packedSnowballs = 3
        scoopProgress = 0.35
        carrySnow = 0
        vehicleTask = .scooping
        resetDrifts(seeded: true)
        spawnInitialTargets()
        vehicleX = (vehicleMinX + vehicleMaxX) / 2
        lastEventText = "Fresh snow laid on the Dock • Building Snow Giant #1"
    }

    func beginDrag(at point: CGPoint) {
        showKeyboardPreview = false
        isDragging = true
        dragStart = point
        dragCurrent = point
    }

    func updateDrag(at point: CGPoint) {
        if isDragging { dragCurrent = point }
    }

    func endDrag(at point: CGPoint) {
        guard isDragging else { return }
        dragCurrent = point
        isDragging = false
        let dx = dragStart.x - dragCurrent.x
        let dy = dragStart.y - dragCurrent.y
        if hypot(dx, dy) < 10 {
            launchSnowball(velocity: ballisticVelocity(from: launcherOrigin, to: point))
        } else {
            launchSnowball(velocity: clampedVelocity(dx: dx * Self.slingshotPowerScale, dy: dy * Self.slingshotPowerScale))
        }
    }

    func adjustAimAngle(by delta: CGFloat) {
        keyboardAimAngle = min(max(keyboardAimAngle + delta, 0.2), .pi - 0.2)
        showKeyboardPreview = true
    }

    func throwFromKeyboard() {
        showKeyboardPreview = false
        launchSnowball(velocity: CGVector(dx: cos(keyboardAimAngle) * keyboardPower, dy: -sin(keyboardAimAngle) * keyboardPower))
    }

    func launchSnowball(velocity: CGVector) {
        guard packedSnowballs > 0 else {
            lastEventText = "Hopper empty — scooping more snow on the Dock!"
            autoDrive = true
            return
        }
        packedSnowballs -= 1
        let clamped = clampedVelocity(dx: velocity.dx, dy: velocity.dy)
        if abs(clamped.dx) > 15 { vehicleFacing = clamped.dx >= 0 ? 1 : -1 }
        projectiles.append(SnowballProjectile(position: launcherOrigin, velocity: clamped, trail: [launcherOrigin]))
        throwsCount += 1
        spawnSplat(at: launcherOrigin, count: 5, accent: false)
    }

    func predictedTrajectoryPoints() -> [CGPoint] {
        guard let vel = currentAimVelocity() else { return [] }
        var pts: [CGPoint] = []
        for i in 1...16 {
            let t = CGFloat(i) * 0.052
            let x = launcherOrigin.x + vel.dx * t
            let y = launcherOrigin.y + vel.dy * t + 0.5 * Self.gravity * t * t
            if y > dockTopY || x < -10 || x > canvasSize.width + 10 { break }
            pts.append(CGPoint(x: x, y: y))
        }
        return pts
    }

    func ballisticVelocity(from start: CGPoint, to destination: CGPoint) -> CGVector {
        let dx = destination.x - start.x
        let dy = destination.y - start.y
        let flightTime = min(max(hypot(dx, dy) / 520, 0.38), 1.05)
        return clampedVelocity(dx: dx / flightTime, dy: (dy - 0.5 * Self.gravity * flightTime * flightTime) / flightTime)
    }

    func step(dt: TimeInterval) {
        let safeDt = min(max(dt, 0), 0.05)
        let fdt = CGFloat(safeDt)
        activeGiantPulse = max(0, activeGiantPulse - fdt * 3.5)

        updateFallingSnow(dt: fdt)
        updateVehicle(dt: safeDt, fdt: fdt)
        updateDeliveryClods(dt: fdt)
        updateCompletedGiants(dt: fdt)
        updateProjectiles(dt: fdt)
        updateTargets(dt: fdt)
        updateParticles(dt: safeDt)
        updatePopups(dt: safeDt)

        if flakes.count < 56 && CGFloat.random(in: 0...1) < fdt * 20 {
            seedFlakes(count: 1)
        }
    }

    private func updateVehicle(dt: TimeInterval, fdt: CGFloat) {
        let minX = vehicleMinX
        let dropOffX = vehicleMaxX
        var targetDir = moveInput

        if targetDir != 0 {
            vehicleTask = .scooping
            let desiredVx = targetDir * Self.vehicleSpeed
            vehicleVx += (desiredVx - vehicleVx) * min(1, fdt * 9)
            vehicleX = min(max(vehicleX + vehicleVx * fdt, minX), dropOffX)
            vehicleFacing = targetDir > 0 ? 1 : -1
            wheelAngle += (vehicleVx * fdt) / 8
            let plowX = vehicleX + vehicleFacing * (Self.vehicleWidth / 2 - 2)
            let scooped = scoopSnow(atX: plowX, dt: fdt)
            if scooped > 0 { handleScoopedSnow(scooped) }
            if carrySnow > 0.12 && vehicleX >= dropOffX - 18 { tossLittleSnowToGiant() }
            return
        }

        if !autoDrive {
            vehicleVx *= 0.85
            return
        }

        if vehicleTask == .depositing {
            vehicleVx *= 0.8
            vehicleFacing = 1
            depositCooldown -= dt
            if depositCooldown <= 0 { vehicleTask = .scooping }
            return
        }

        let totalSnow = driftBins.dropLast(2).reduce(0, +)
        if vehicleTask == .scooping {
            if carrySnow >= 0.48 || (totalSnow < 1.2 && carrySnow > 0.04) {
                vehicleTask = .delivering
            } else if let targetX = findNearestSnowDriftX(maxX: dropOffX) {
                let diff = targetX - vehicleX
                targetDir = abs(diff) > 6 ? (diff > 0 ? 1 : -1) : 0
            } else if carrySnow > 0.04 {
                vehicleTask = .delivering
            }
        }

        if vehicleTask == .delivering {
            let diff = dropOffX - vehicleX
            if abs(diff) <= 10 {
                tossLittleSnowToGiant()
                vehicleTask = .depositing
                depositCooldown = 0.28
                targetDir = 0
            } else {
                targetDir = diff > 0 ? 1 : -1
            }
        }

        let desiredVx = targetDir * Self.vehicleSpeed
        vehicleVx += (desiredVx - vehicleVx) * min(1, fdt * 8.5)
        vehicleX = min(max(vehicleX + vehicleVx * fdt, minX), dropOffX)
        if abs(vehicleVx) > 8 {
            vehicleFacing = vehicleVx >= 0 ? 1 : -1
            wheelAngle += (vehicleVx * fdt) / 8
        }

        let plowX = vehicleX + vehicleFacing * (Self.vehicleWidth / 2 - 2)
        let scooped = scoopSnow(atX: plowX, dt: fdt)
        if scooped > 0 { handleScoopedSnow(scooped) }
    }

    private func handleScoopedSnow(_ scooped: CGFloat) {
        carrySnow = min(1.0, carrySnow + scooped * 0.042)
        if packedSnowballs < Self.maxPackedSnowballs {
            scoopProgress += scooped * 0.024
            if scoopProgress >= 1 {
                scoopProgress -= 1
                packedSnowballs += 1
            }
        }
    }

    private func tossLittleSnowToGiant() {
        guard carrySnow > 0.01 else { return }
        let amount = min(carrySnow, 0.55)
        carrySnow = max(0, carrySnow - amount)
        let increment = 0.045 + amount * 0.075
        let start = CGPoint(x: vehicleX + 34, y: dockTopY - 16)
        let tip = activeGiantDepositPoint()
        deliveryClods.append(
            DeliveryClod(position: start, start: start, target: tip, radius: 4.5 + amount * 4.5, amount: increment)
        )
    }

    private func activeGiantDepositPoint() -> CGPoint {
        if giantProgress < 0.42 {
            return CGPoint(x: giantBuildX, y: dockTopY - (8 + (giantProgress / 0.42) * 34))
        } else if giantProgress < 0.74 {
            return CGPoint(x: giantBuildX, y: dockTopY - (48 + ((giantProgress - 0.42) / 0.32) * 30))
        }
        return CGPoint(x: giantBuildX, y: dockTopY - (82 + ((giantProgress - 0.74) / 0.26) * 22))
    }

    private func updateDeliveryClods(dt: CGFloat) {
        deliveryClods = deliveryClods.compactMap { c in
            var copy = c
            copy.t += dt / copy.duration
            if copy.t >= 1 {
                applySnowToGiant(at: copy.target, amount: copy.amount)
                return nil
            }
            let lift = sin(copy.t * .pi) * 34
            copy.position = CGPoint(
                x: copy.start.x + (copy.target.x - copy.start.x) * copy.t,
                y: copy.start.y + (copy.target.y - copy.start.y) * copy.t - lift
            )
            return copy
        }
    }

    private func applySnowToGiant(at point: CGPoint, amount: CGFloat) {
        giantProgress += amount
        activeGiantPulse = 1.0
        spawnSplat(at: point, count: 8, accent: false)

        if giantProgress >= 1.0 {
            giantProgress = 0.04
            let idx = giantsBuilt
            giantsBuilt += 1
            completedGiants.append(
                CompletedGiant(
                    isLeftSide: idx % 2 == 0,
                    slotIndex: (idx / 2) % 3,
                    scale: 0.9 + CGFloat(idx % 3) * 0.14,
                    styleIndex: idx,
                    swayPhase: CGFloat.random(in: 0...(2 * .pi))
                )
            )
            if completedGiants.count > 6 { completedGiants.removeFirst() }
            spawnSplat(at: CGPoint(x: giantBuildX, y: dockTopY - 72), count: 28, accent: true)
            popups.append(FloatingScorePopup(position: CGPoint(x: giantBuildX, y: dockTopY - 122), text: "Snow Giant #\(giantsBuilt)!", alpha: 1, life: 0))
            lastEventText = "Snow Giant #\(giantsBuilt) complete! Gathering snow for the next one"
        } else {
            let pct = min(100, Int((giantProgress * 100).rounded()))
            popups.append(FloatingScorePopup(position: CGPoint(x: point.x, y: point.y - 14), text: "+snow • \(pct)%", alpha: 0.95, life: 0))
            lastEventText = "Building Snow Giant #\(giantsBuilt + 1) (\(giantStageLabel) • \(pct)%)"
        }
    }

    private func updateCompletedGiants(dt: CGFloat) {
        for idx in completedGiants.indices {
            completedGiants[idx].swayPhase += dt * 1.4
            completedGiants[idx].hopProgress = min(1, completedGiants[idx].hopProgress + dt * 2.4)
        }
    }

    func addSnow(atX x: CGFloat, amount: CGFloat) {
        let center = binIndex(forX: x)
        let weights: [CGFloat] = [0.45, 1.0, 0.45]
        for offset in -1...1 {
            let idx = center + offset
            if driftBins.indices.contains(idx) {
                driftBins[idx] = min(Self.maxDriftHeight, driftBins[idx] + amount * weights[offset + 1])
            }
        }
    }

    private func scoopSnow(atX x: CGFloat, dt: CGFloat) -> CGFloat {
        let center = binIndex(forX: x)
        let rate = 18 * dt
        var total: CGFloat = 0
        for offset in -1...1 {
            let idx = center + offset
            if driftBins.indices.contains(idx) && driftBins[idx] > 0.08 {
                let take = min(driftBins[idx], rate * (offset == 0 ? 1.0 : 0.65))
                driftBins[idx] -= take
                if driftBins[idx] < 0.12 {
                    total += driftBins[idx]
                    driftBins[idx] = 0
                } else {
                    total += take
                }
            }
        }
        return total
    }

    private func findNearestSnowDriftX(maxX: CGFloat) -> CGFloat? {
        var bestScore: CGFloat = -999
        var bestX: CGFloat?
        let limit = max(1, driftBins.count - 3)
        for i in 0..<limit where driftBins[i] >= 0.35 {
            let binX = dockLeft + ((CGFloat(i) + 0.5) / CGFloat(driftBins.count)) * dockSpanWidth
            let clamped = min(max(binX, vehicleMinX), maxX)
            let score = driftBins[i] * 1.2 - abs(clamped - vehicleX) * 0.015
            if score > bestScore {
                bestScore = score
                bestX = clamped
            }
        }
        return bestX
    }

    private func updateFallingSnow(dt: CGFloat) {
        var surviving: [FallingFlake] = []
        for var f in flakes {
            f.x += (f.vx + sin(f.y * 0.025) * 8) * dt
            f.y += f.vy * dt
            if f.x >= dockLeft && f.x <= dockRight {
                let idx = binIndex(forX: f.x)
                if f.y >= dockTopY - driftBins[idx] {
                    addSnow(atX: f.x, amount: f.snowAmount)
                    continue
                }
            }
            if f.y > canvasSize.height + 10 { continue }
            surviving.append(f)
        }
        flakes = surviving
    }

    private func updateProjectiles(dt: CGFloat) {
        let r = Self.snowballRadius
        var surviving: [SnowballProjectile] = []
        for var p in projectiles {
            p.velocity.dy += Self.gravity * dt
            p.position.x += p.velocity.dx * dt
            p.position.y += p.velocity.dy * dt
            if p.trail.count > 24 { p.trail.removeFirst() }
            p.trail.append(p.position)

            var didHit = false
            for idx in targets.indices where !targets[idx].isHit {
                if hypot(p.position.x - targets[idx].center.x, p.position.y - targets[idx].center.y) <= r + targets[idx].radius {
                    handleTargetHit(index: idx)
                    didHit = true
                    break
                }
            }
            if didHit { continue }

            let overDock = p.position.x >= dockLeft - 4 && p.position.x <= dockRight + 4
            let floorY = dockTopY - r
            if p.position.y >= floorY {
                p.position.y = floorY
                if overDock && p.bounces < 1 && abs(p.velocity.dy) > 150 {
                    p.bounces += 1
                    p.velocity.dy = -abs(p.velocity.dy) * Self.bounceRestitution
                    p.velocity.dx *= Self.bounceFriction
                    surviving.append(p)
                } else {
                    spawnSplat(at: CGPoint(x: p.position.x, y: dockTopY), count: 14, accent: false)
                    if overDock { addSnow(atX: p.position.x, amount: 4.5) }
                    streak = 0
                }
                continue
            }
            surviving.append(p)
        }
        projectiles = surviving
    }

    private func handleTargetHit(index: Int) {
        targets[index].isHit = true
        score += 1
        hitsCount += 1
        streak += 1
        bestStreak = max(bestStreak, streak)
        let c = targets[index].center
        spawnSplat(at: c, count: 24, accent: true)
        for _ in 0..<6 {
            flakes.append(FallingFlake(x: CGFloat.random(in: dockLeft...dockRight), y: CGFloat.random(in: 10...90), vx: 0, vy: 110, radius: 2.8, opacity: 0.9, snowAmount: 3.0))
        }
        popups.append(FloatingScorePopup(position: CGPoint(x: c.x, y: c.y - 26), text: streak > 1 ? "+1 (\(streak)x)" : "+1", alpha: 1, life: 0))
    }

    func spawnInitialTargets() {
        targets = (0..<3).map { createRandomTarget(slot: $0) }
    }

    func createRandomTarget(slot: Int) -> TargetEntity {
        let styles = TargetStyle.allCases
        let minX: CGFloat = 110
        let maxX = max(minX + 120, canvasSize.width - 150)
        let minY: CGFloat = 82
        let maxY = max(minY + 100, dockTopY - 165)
        let zoneW = (maxX - minX) / 3
        let zMin = minX + zoneW * CGFloat(slot % 3) + 18
        let zMax = max(zMin + 20, minX + zoneW * CGFloat((slot % 3) + 1) - 18)
        return TargetEntity(center: CGPoint(x: CGFloat.random(in: zMin...zMax), y: CGFloat.random(in: minY...maxY)), radius: 24, style: styles[slot % styles.count], bobPhase: CGFloat.random(in: 0...(2 * .pi)))
    }

    private func updateTargets(dt: CGFloat) {
        for idx in targets.indices {
            targets[idx].bobPhase += dt * 1.9
            if targets[idx].isHit {
                targets[idx].popScale -= dt * 4.5
                if targets[idx].popScale <= 0.05 { targets[idx] = createRandomTarget(slot: idx) }
            } else if targets[idx].popScale < 1 {
                targets[idx].popScale = min(1, targets[idx].popScale + dt * 4.5)
            }
        }
    }

    private func currentAimVelocity() -> CGVector? {
        if isDragging {
            let dx = dragStart.x - dragCurrent.x
            let dy = dragStart.y - dragCurrent.y
            return hypot(dx, dy) < 10 ? ballisticVelocity(from: launcherOrigin, to: dragCurrent) : clampedVelocity(dx: dx * Self.slingshotPowerScale, dy: dy * Self.slingshotPowerScale)
        }
        if showKeyboardPreview {
            return CGVector(dx: cos(keyboardAimAngle) * keyboardPower, dy: -sin(keyboardAimAngle) * keyboardPower)
        }
        return nil
    }

    private func binIndex(forX x: CGFloat) -> Int {
        min(driftBins.count - 1, max(0, Int(floor(((x - dockLeft) / max(1, dockSpanWidth)) * CGFloat(driftBins.count)))))
    }

    private func resetDrifts(seeded: Bool) {
        driftBins = (0..<Self.driftBinsCount).map { i in
            guard seeded else { return 0 }
            if i > Self.driftBinsCount - 4 { return 3 }
            return max(5.5, min(16, 11 + sin((CGFloat(i) / CGFloat(Self.driftBinsCount)) * .pi * 2.8) * 3.8))
        }
    }

    private func seedFlakes(count: Int) {
        for _ in 0..<count {
            let overDock = CGFloat.random(in: 0...1) < 0.7
            let x = overDock ? CGFloat.random(in: dockLeft...dockRight) : CGFloat.random(in: 0...canvasSize.width)
            flakes.append(FallingFlake(x: x, y: count > 5 ? CGFloat.random(in: 0...dockTopY) : -8, vx: CGFloat.random(in: -12...12), vy: CGFloat.random(in: 38...86), radius: CGFloat.random(in: 1.5...3.9), opacity: Double.random(in: 0.35...0.83), snowAmount: 1.75))
        }
    }

    private func clampedVelocity(dx: CGFloat, dy: CGFloat) -> CGVector {
        let speed = hypot(dx, dy)
        guard speed > Self.maxLaunchSpeed, speed > 0 else { return CGVector(dx: dx, dy: dy) }
        return CGVector(dx: (dx / speed) * Self.maxLaunchSpeed, dy: (dy / speed) * Self.maxLaunchSpeed)
    }

    private func spawnSplat(at point: CGPoint, count: Int, accent: Bool) {
        for i in 0..<count {
            let angle = CGFloat.random(in: 0...(2 * .pi))
            let speed = CGFloat.random(in: 60...250)
            particles.append(SnowParticle(position: point, velocity: CGPoint(x: cos(angle) * speed, y: sin(angle) * speed - 65), radius: CGFloat.random(in: 2.2...5.6), alpha: 1, life: 0, maxLife: Double.random(in: 0.38...0.8), isAccent: accent && i % 3 == 0))
        }
    }

    private func updateParticles(dt: TimeInterval) {
        let fdt = CGFloat(dt)
        particles = particles.compactMap { p in
            var copy = p
            copy.life += dt
            guard copy.life < copy.maxLife else { return nil }
            copy.velocity.y += 420 * fdt
            copy.position.x += copy.velocity.x * fdt
            copy.position.y += copy.velocity.y * fdt
            copy.alpha = max(0, 1 - copy.life / copy.maxLife)
            return copy
        }
    }

    private func updatePopups(dt: TimeInterval) {
        popups = popups.compactMap { pop in
            var copy = pop
            copy.life += dt
            guard copy.life < copy.maxLife else { return nil }
            copy.position.y -= CGFloat(dt) * 36
            copy.alpha = max(0, 1 - copy.life / copy.maxLife)
            return copy
        }
    }
}
