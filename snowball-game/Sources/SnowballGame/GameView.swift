import SwiftUI

struct GameView: View {
    @ObservedObject var model: GameModel

    var body: some View {
        ZStack(alignment: .topLeading) {
            GeometryReader { geo in
                Canvas { context, _ in
                    drawCompletedGiants(in: &context)
                    drawFallingSnow(in: &context)
                    drawDockSnowDrifts(in: &context)
                    drawActiveSnowGiant(in: &context)
                    drawAimPreview(in: &context)
                    drawTargets(in: &context)
                    drawVehicle(in: &context)
                    drawDeliveryClods(in: &context)
                    drawProjectiles(in: &context)
                    drawParticles(in: &context)
                    drawPopups(in: &context)
                }
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0, coordinateSpace: .local)
                        .onChanged { value in
                            if !model.isDragging { model.beginDrag(at: value.startLocation) }
                            model.updateDrag(at: value.location)
                        }
                        .onEnded { value in
                            model.endDrag(at: value.location)
                        }
                )
                .onAppear { model.updateCanvasSize(geo.size) }
                .onChange(of: geo.size) { newSize in model.updateCanvasSize(newSize) }
            }

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 12) {
                    Text("Giants \(model.giantsBuilt)")
                        .font(.system(size: 12, weight: .bold, design: .rounded))
                        .foregroundStyle(.white)
                        .monospacedDigit()

                    Text("\(model.giantStageLabel) \(Int((model.giantProgress * 100).rounded()))%")
                        .font(.system(size: 12, weight: .semibold, design: .rounded))
                        .foregroundStyle(.white.opacity(0.9))
                        .monospacedDigit()

                    Text("Score \(model.score)")
                        .font(.system(size: 12, weight: .semibold, design: .rounded))
                        .foregroundStyle(.white.opacity(0.85))
                        .monospacedDigit()

                    Button("Add Snow") { model.dropSnowBurst() }
                        .buttonStyle(.bordered)
                        .controlSize(.small)

                    Button(model.autoDrive ? "Auto-Scoop On" : "Manual Drive") { model.toggleAutoDrive() }
                        .buttonStyle(.borderedProminent)
                        .tint(model.autoDrive ? Color(red: 0.18, green: 0.49, blue: 0.9) : .gray)
                        .controlSize(.small)

                    Button("Reset") { model.resetGame() }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .background(Color(red: 0.06, green: 0.1, blue: 0.18).opacity(0.62))
                .clipShape(RoundedRectangle(cornerRadius: 11))

                Text("\(model.lastEventText) • ←/→ drive vehicle")
                    .font(.system(size: 11))
                    .foregroundStyle(.white.opacity(0.85))
                    .shadow(color: .black.opacity(0.75), radius: 2, y: 1)
                    .padding(.leading, 4)
            }
            .padding(.top, 16)
            .padding(.leading, 18)
        }
        .background(Color.clear)
    }

    private func drawCompletedGiants(in context: inout GraphicsContext) {
        for g in model.completedGiants {
            let offset = 56 + CGFloat(g.slotIndex) * 76
            let gx = g.isLeftSide ? model.dockLeft - offset : model.dockRight + offset
            guard gx >= 36 && gx <= model.canvasSize.width - 36 else { continue }
            let hop = sin(g.hopProgress * .pi) * 18
            drawSnowGiantFigure(in: &context, x: gx, y: model.dockTopY - hop, progress: 1.0, scale: g.scale)
        }
    }

    private func drawActiveSnowGiant(in context: inout GraphicsContext) {
        let bounce = 1 + model.activeGiantPulse * 0.065
        drawSnowGiantFigure(in: &context, x: model.giantBuildX, y: model.dockTopY, progress: min(1, model.giantProgress), scale: bounce)
    }

    private func drawSnowGiantFigure(in context: inout GraphicsContext, x: CGFloat, y: CGFloat, progress: CGFloat, scale: CGFloat) {
        context.drawLayer { layer in
            layer.translateBy(x: x, y: y)
            layer.scaleBy(x: scale, y: scale)

            let baseP = min(1, progress / 0.42)
            guard baseP > 0.01 else { return }
            let baseR = 8 + baseP * 20
            let baseY = -baseR + 2
            layer.fill(Path(ellipseIn: CGRect(x: -baseR, y: baseY - baseR, width: baseR * 2, height: baseR * 2)), with: .color(.white))

            if progress > 0.42 {
                let torsoP = min(1, (progress - 0.42) / 0.32)
                let torsoR = 5 + torsoP * 16
                let torsoY = baseY - baseR * 0.78 - torsoR * 0.68
                layer.fill(Path(ellipseIn: CGRect(x: -torsoR, y: torsoY - torsoR, width: torsoR * 2, height: torsoR * 2)), with: .color(.white))

                if progress > 0.74 {
                    let headP = min(1, (progress - 0.74) / 0.26)
                    let headR = 4 + headP * 12.5
                    let headY = torsoY - torsoR * 0.78 - headR * 0.72
                    if headP > 0.25 {
                        layer.fill(Path(roundedRect: CGRect(x: -headR * 0.95, y: headY + headR * 0.65, width: headR * 1.9, height: 6.5), cornerRadius: 3), with: .color(.red))
                    }
                    layer.fill(Path(ellipseIn: CGRect(x: -headR, y: headY - headR, width: headR * 2, height: headR * 2)), with: .color(.white))
                    if headP > 0.8 {
                        layer.fill(Path(roundedRect: CGRect(x: -16, y: headY - headR - 1, width: 32, height: 4.5), cornerRadius: 2), with: .color(Color(white: 0.14)))
                        layer.fill(Path(roundedRect: CGRect(x: -10, y: headY - headR - 18, width: 20, height: 18), cornerRadius: 2.5), with: .color(Color(white: 0.14)))
                    }
                }
            }
        }
    }

    private func drawDeliveryClods(in context: inout GraphicsContext) {
        for c in model.deliveryClods {
            drawCircle(in: &context, center: c.position, radius: c.radius, color: .white)
        }
    }

    private func drawFallingSnow(in context: inout GraphicsContext) {
        for f in model.flakes {
            let rect = CGRect(x: f.x - f.radius, y: f.y - f.radius, width: f.radius * 2, height: f.radius * 2)
            context.fill(Path(ellipseIn: rect), with: .color(.white.opacity(f.opacity)))
        }
    }

    private func drawDockSnowDrifts(in context: inout GraphicsContext) {
        let bins = model.driftBins
        guard bins.count > 1 else { return }
        var path = Path()
        path.move(to: CGPoint(x: model.dockLeft + 4, y: model.dockTopY + 2))
        for i in bins.indices {
            let px = model.dockLeft + ((CGFloat(i) + 0.5) / CGFloat(bins.count)) * model.dockSpanWidth
            let py = model.dockTopY - bins[i]
            if i == 0 {
                path.addLine(to: CGPoint(x: model.dockLeft + 4, y: model.dockTopY - bins[0] * 0.55))
            } else {
                let prevX = model.dockLeft + ((CGFloat(i) - 0.5) / CGFloat(bins.count)) * model.dockSpanWidth
                let prevY = model.dockTopY - bins[i - 1]
                path.addQuadCurve(to: CGPoint(x: (prevX + px) / 2, y: (prevY + py) / 2), control: CGPoint(x: prevX, y: prevY))
            }
        }
        path.addLine(to: CGPoint(x: model.dockRight - 4, y: model.dockTopY + 2))
        path.closeSubpath()
        context.fill(path, with: .color(.white.opacity(0.95)))
    }

    private func drawAimPreview(in context: inout GraphicsContext) {
        let pts = model.predictedTrajectoryPoints()
        for (i, pt) in pts.enumerated() {
            let fade = 1.0 - Double(i) / Double(max(pts.count, 1))
            let r: CGFloat = 1.9 + CGFloat(fade) * 2.2
            context.fill(Path(ellipseIn: CGRect(x: pt.x - r, y: pt.y - r, width: r * 2, height: r * 2)), with: .color(.white.opacity(fade * 0.78)))
        }
    }

    private func drawVehicle(in context: inout GraphicsContext) {
        context.drawLayer { layer in
            layer.translateBy(x: model.vehicleX, y: model.dockTopY)
            layer.scaleBy(x: model.vehicleFacing, y: 1)

            if model.carrySnow > 0.04 {
                let r = 4 + min(1, model.carrySnow) * 8.5
                layer.fill(Path(ellipseIn: CGRect(x: 37 - r, y: -10 - r * 1.45, width: r * 2, height: r * 2)), with: .color(.white))
            }

            layer.fill(Path(roundedRect: CGRect(x: -34, y: -18, width: 67, height: 11), cornerRadius: 3), with: .color(Color(red: 0.88, green: 0.33, blue: 0.20)))
            layer.fill(Path(roundedRect: CGRect(x: -36, y: -11, width: 68, height: 12), cornerRadius: 6), with: .color(Color(white: 0.1)))
        }
    }

    private func drawTargets(in context: inout GraphicsContext) {
        for t in model.targets {
            let r = t.radius * t.popScale
            let c = CGPoint(x: t.center.x, y: t.center.y + sin(t.bobPhase) * 4)
            guard r > 0.6 else { continue }
            drawCircle(in: &context, center: c, radius: r, color: t.style == .bullseye ? .red : .white)
        }
    }

    private func drawProjectiles(in context: inout GraphicsContext) {
        for p in model.projectiles {
            drawCircle(in: &context, center: p.position, radius: GameModel.snowballRadius, color: .white)
        }
    }

    private func drawParticles(in context: inout GraphicsContext) {
        for p in model.particles {
            drawCircle(in: &context, center: p.position, radius: p.radius, color: p.isAccent ? .yellow.opacity(p.alpha) : .white.opacity(p.alpha))
        }
    }

    private func drawPopups(in context: inout GraphicsContext) {
        for pop in model.popups {
            context.draw(Text(pop.text).font(.system(size: 13, weight: .bold)).foregroundColor(.yellow.opacity(pop.alpha)), at: pop.position)
        }
    }

    private func drawCircle(in context: inout GraphicsContext, center: CGPoint, radius: CGFloat, color: Color) {
        context.fill(Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)), with: .color(color))
    }
}
