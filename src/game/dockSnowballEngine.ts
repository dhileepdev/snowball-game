// Full-screen macOS desktop snowball game where falling snow accumulates on top of the Dock.
// An alpine Snowball-Maker vehicle sweeps ALL snow from the Dock edge little by little
// and delivers each tiny load to build towering Snow Giants (Base -> Torso -> Head).

export type TargetStyle = 'bullseye' | 'snowman' | 'pineOrnament';
export type VehicleTask = 'scooping' | 'delivering' | 'depositing';

export interface Point {
  x: number;
  y: number;
}

export interface SnowballProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  trail: Point[];
}

export interface DeliveryClod {
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number; // 0..1 progress
  duration: number;
  radius: number;
  amount: number;
}

export interface CompletedGiant {
  id: number;
  side: 'left' | 'right';
  slotIndex: number; // 0 = closest to Dock, 1, 2...
  scale: number;
  hatColor: string;
  scarfColor: string;
  hopProgress: number; // 0..1 celebratory entry hop
  swayPhase: number;
}

export interface SnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'snow' | 'accent';
}

export interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FallingSnowflake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  snowAmount: number;
}

export interface TargetEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  style: TargetStyle;
  isHit: boolean;
  popScale: number;
  bobPhase: number;
}

export interface DockBounds {
  left: number;
  right: number;
  top: number;
}

export interface ScreenGameSnapshot {
  score: number;
  throwsCount: number;
  hitsCount: number;
  streak: number;
  bestStreak: number;
  packedSnowballs: number;
  maxSnowballs: number;
  scoopProgress: number;
  giantsBuilt: number;
  giantProgress: number; // 0..1
  giantStageLabel: string;
  dockSnowRemaining: number; // 0..1 relative fullness
  vehicleTask: VehicleTask;
  autoDrive: boolean;
  lastEventText: string;
}

export interface ScreenGameCallbacks {
  onSnapshot: (snap: ScreenGameSnapshot) => void;
  onThrow: () => void;
  onBounce: () => void;
  onSplat: () => void;
  onPack: () => void;
  onDeposit: () => void;
  onGiantComplete: () => void;
  onHit: (streak: number) => void;
}

const HAT_COLORS = ['#1e293b', '#312e81', '#14532d', '#4c1d95', '#7c2d12'];
const SCARF_COLORS = ['#e03d3d', '#2563eb', '#d97706', '#059669', '#db2777'];

export class DockSnowballEngine {
  static readonly gravity = 640;
  static readonly snowballRadius = 9.5;
  static readonly maxLaunchSpeed = 1080;
  static readonly slingshotPowerScale = 4.9;
  static readonly bounceRestitution = 0.44;
  static readonly bounceFriction = 0.68;
  static readonly maxPackedSnowballs = 6;
  static readonly driftBinsCount = 30;
  static readonly maxDriftHeight = 20;
  static readonly vehicleWidth = 84;
  static readonly vehicleSpeed = 158;

  private width = 1440;
  private height = 900;
  private menuBarHeight = 28;
  private dockBounds: DockBounds = { left: 460, right: 980, top: 822 };

  // Accumulated snow height per bin along the top edge of the Dock
  private driftBins: number[] = [];

  // Vehicle state riding along top of Dock
  private vehicleX = 720;
  private vehicleVx = 0;
  private vehicleFacing: 1 | -1 = 1;
  private wheelAngle = 0;
  private vehicleTask: VehicleTask = 'scooping';
  private carrySnow = 0; // 0..1 small load of snow carried in front scoop
  private depositCooldown = 0;
  private scoopProgress = 0.35; // secondary ammo press toward throwable snowball
  private packedSnowballs = 3;
  private maxSnowballs = DockSnowballEngine.maxPackedSnowballs;
  private autoDrive = true;
  private moveInput = 0;

  // Incremental Snow Giant builder state (right on top of the Dock center/edge!)
  private giantProgress = 0.14; // starts with a cute little starter snow mound
  private giantsBuilt = 0;
  private giantVisualScale = 1.0;
  private activeGiantPulse = 0;
  private completedGiants: CompletedGiant[] = [];
  private deliveryClods: DeliveryClod[] = [];

  // Aim & launch state
  private isDragging = false;
  private dragStart: Point = { x: 0, y: 0 };
  private dragCurrent: Point = { x: 0, y: 0 };
  private hoverPoint: Point | null = null;
  private keyboardAimAngle = Math.PI / 3.3;
  private keyboardPower = 720;
  private showKeyboardPreview = false;

  // Entities
  private nextId = 1;
  private projectiles: SnowballProjectile[] = [];
  private targets: TargetEntity[] = [];
  private particles: SnowParticle[] = [];
  private popups: FloatingPopup[] = [];
  private flakes: FallingSnowflake[] = [];

  // Scores
  private score = 0;
  private throwsCount = 0;
  private hitsCount = 0;
  private streak = 0;
  private bestStreak = 0;
  private lastEventText = 'Vehicle sweeps every flake on the Dock to build Snow Giants little by little';
  private snapshotTimer = 0;

  private callbacks: ScreenGameCallbacks;

  constructor(callbacks: ScreenGameCallbacks) {
    this.callbacks = callbacks;
    this.resetDrifts(true);
    this.seedFlakes(62);
    this.spawnInitialTargets();
    this.emitSnapshot();
  }

  setLayout(width: number, height: number, menuBarHeight: number, dockBounds: DockBounds) {
    const prevDockWidth = this.dockBounds.right - this.dockBounds.left;
    this.width = Math.max(320, width);
    this.height = Math.max(240, height);
    this.menuBarHeight = menuBarHeight;
    this.dockBounds = dockBounds;

    const minX = this.vehicleMinX;
    const maxX = this.vehicleMaxX;
    if (prevDockWidth <= 10) {
      this.vehicleX = (minX + maxX) / 2;
    } else {
      this.vehicleX = Math.min(Math.max(this.vehicleX, minX), maxX);
    }

    for (const t of this.targets) {
      t.x = Math.min(Math.max(t.x, 60), this.width - 60);
      t.y = Math.min(Math.max(t.y, this.menuBarHeight + 60), this.dockBounds.top - 120);
    }
  }

  get vehicleMinX(): number {
    return this.dockBounds.left + DockSnowballEngine.vehicleWidth / 2 - 4;
  }

  get vehicleMaxX(): number {
    return Math.max(
      this.vehicleMinX,
      this.dockBounds.right - DockSnowballEngine.vehicleWidth / 2 + 4
    );
  }

  /// Build pad on the right side of the Dock top edge where the Snow Giant grows little by little
  get giantBuildX(): number {
    return Math.max(this.dockBounds.left + 90, this.dockBounds.right - 36);
  }

  get launcherOrigin(): Point {
    return {
      x: this.vehicleX,
      y: this.dockBounds.top - 42,
    };
  }

  get giantStageLabel(): string {
    if (this.giantProgress < 0.42) return 'Base';
    if (this.giantProgress < 0.74) return 'Torso';
    return 'Head';
  }

  get dockSnowRemaining(): number {
    const total = this.driftBins.reduce((sum, h) => sum + h, 0);
    const maxPossible = this.driftBins.length * DockSnowballEngine.maxDriftHeight;
    return maxPossible > 0 ? Math.min(1, total / (maxPossible * 0.55)) : 0;
  }

  setMoveInput(dir: number) {
    this.moveInput = Math.sign(dir);
  }

  setAutoDrive(enabled: boolean) {
    this.autoDrive = enabled;
    this.lastEventText = enabled
      ? 'Auto-scoop enabled · Vehicle gathers all snow to grow Snow Giants'
      : 'Manual drive · Use ←/→ or A/D to scoop and deliver snow';
    this.emitSnapshot();
  }

  dropSnowBurst() {
    const dockW = Math.max(120, this.dockBounds.right - this.dockBounds.left);
    for (let i = 0; i < 48; i++) {
      this.flakes.push({
        x: this.dockBounds.left + Math.random() * dockW,
        y: this.menuBarHeight + Math.random() * 140,
        vx: -16 + Math.random() * 32,
        vy: 74 + Math.random() * 68,
        radius: 2 + Math.random() * 2.5,
        opacity: 0.7 + Math.random() * 0.25,
        snowAmount: 2.9,
      });
    }
    this.lastEventText = 'Fresh snowfall landing on the Dock for the Snow Giant!';
    this.emitSnapshot();
  }

  resetGame() {
    this.score = 0;
    this.throwsCount = 0;
    this.hitsCount = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.projectiles = [];
    this.deliveryClods = [];
    this.particles = [];
    this.popups = [];
    this.completedGiants = [];
    this.giantsBuilt = 0;
    this.giantProgress = 0.14;
    this.packedSnowballs = 3;
    this.scoopProgress = 0.35;
    this.carrySnow = 0;
    this.vehicleTask = 'scooping';
    this.resetDrifts(true);
    this.spawnInitialTargets();
    this.vehicleX = (this.vehicleMinX + this.vehicleMaxX) / 2;
    this.lastEventText = 'Fresh snow laid on the Dock · Building Snow Giant #1';
    this.emitSnapshot();
  }

  // MARK: - Pointer Aim & Launch

  updateHover(point: Point | null) {
    this.hoverPoint = point;
  }

  beginDrag(point: Point) {
    this.showKeyboardPreview = false;
    this.isDragging = true;
    this.dragStart = { ...point };
    this.dragCurrent = { ...point };
  }

  updateDrag(point: Point) {
    if (!this.isDragging) return;
    this.dragCurrent = { ...point };
  }

  endDrag(point: Point) {
    if (!this.isDragging) return;
    this.dragCurrent = { ...point };
    this.isDragging = false;

    const dx = this.dragStart.x - this.dragCurrent.x;
    const dy = this.dragStart.y - this.dragCurrent.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 10) {
      const vel = this.ballisticVelocity(this.launcherOrigin, point);
      this.launchSnowball(vel);
    } else {
      const vel = this.clampedVelocity(
        dx * DockSnowballEngine.slingshotPowerScale,
        dy * DockSnowballEngine.slingshotPowerScale
      );
      this.launchSnowball(vel);
    }
  }

  cancelDrag() {
    this.isDragging = false;
  }

  adjustAimAngle(delta: number) {
    this.keyboardAimAngle = Math.min(Math.max(this.keyboardAimAngle + delta, 0.2), Math.PI - 0.2);
    this.showKeyboardPreview = true;
  }

  throwFromKeyboard() {
    const vx = Math.cos(this.keyboardAimAngle) * this.keyboardPower;
    const vy = -Math.sin(this.keyboardAimAngle) * this.keyboardPower;
    this.showKeyboardPreview = false;
    this.launchSnowball({ x: vx, y: vy });
  }

  launchSnowball(vel: Point) {
    if (this.packedSnowballs <= 0) {
      this.lastEventText = 'Hopper empty — scooping more snow on the Dock!';
      this.autoDrive = true;
      this.emitSnapshot();
      return;
    }

    this.packedSnowballs -= 1;
    const origin = this.launcherOrigin;
    const clamped = this.clampedVelocity(vel.x, vel.y);
    if (Math.abs(clamped.x) > 15) {
      this.vehicleFacing = clamped.x >= 0 ? 1 : -1;
    }

    this.projectiles.push({
      id: this.nextId++,
      x: origin.x,
      y: origin.y,
      vx: clamped.x,
      vy: clamped.y,
      bounces: 0,
      trail: [{ ...origin }],
    });
    this.throwsCount += 1;
    this.spawnSplat(origin, 5, false);
    this.callbacks.onThrow();
    this.emitSnapshot();
  }

  // MARK: - Simulation Loop

  step(dt: number) {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    this.activeGiantPulse = Math.max(0, this.activeGiantPulse - safeDt * 3.5);

    this.updateFallingSnow(safeDt);
    this.updateVehicle(safeDt);
    this.updateDeliveryClods(safeDt);
    this.updateCompletedGiants(safeDt);
    this.updateProjectiles(safeDt);
    this.updateTargets(safeDt);
    this.updateParticles(safeDt);
    this.updatePopups(safeDt);

    if (this.flakes.length < 56 && Math.random() < safeDt * 20) {
      this.seedFlakes(1);
    }

    this.snapshotTimer += safeDt;
    if (this.snapshotTimer >= 0.08) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }
  }

  private resetDrifts(seeded: boolean) {
    const count = DockSnowballEngine.driftBinsCount;
    this.driftBins = Array.from({ length: count }, (_, i) => {
      if (!seeded) return 0;
      // Leave room on the far right pad where the Snow Giant stands
      if (i > count - 4) return 3;
      const wave = Math.sin((i / count) * Math.PI * 2.8) * 3.8;
      return Math.max(5.5, Math.min(16, 11 + wave));
    });
  }

  private seedFlakes(count: number) {
    for (let i = 0; i < count; i++) {
      const overDock = Math.random() < 0.7;
      const dockW = Math.max(120, this.dockBounds.right - this.dockBounds.left);
      const x = overDock
        ? this.dockBounds.left + Math.random() * dockW
        : Math.random() * this.width;
      const y = count > 5 ? Math.random() * this.dockBounds.top : this.menuBarHeight - 8;
      this.flakes.push({
        x,
        y,
        vx: -12 + Math.random() * 24,
        vy: 38 + Math.random() * 48,
        radius: 1.5 + Math.random() * 2.4,
        opacity: 0.35 + Math.random() * 0.48,
        snowAmount: 1.75,
      });
    }
  }

  private updateFallingSnow(dt: number) {
    const next: FallingSnowflake[] = [];
    const dockW = Math.max(1, this.dockBounds.right - this.dockBounds.left);

    for (const f of this.flakes) {
      f.x += (f.vx + Math.sin(f.y * 0.025) * 8) * dt;
      f.y += f.vy * dt;

      if (f.x >= this.dockBounds.left && f.x <= this.dockBounds.right) {
        const binIndex = Math.min(
          DockSnowballEngine.driftBinsCount - 1,
          Math.max(0, Math.floor(((f.x - this.dockBounds.left) / dockW) * DockSnowballEngine.driftBinsCount))
        );
        const surfaceY = this.dockBounds.top - this.driftBins[binIndex];
        if (f.y >= surfaceY) {
          this.addSnowAtX(f.x, f.snowAmount);
          continue;
        }
      }

      if (f.y > this.height + 10) continue;
      if (f.x < -12) f.x = this.width + 8;
      if (f.x > this.width + 12) f.x = -8;
      next.push(f);
    }

    this.flakes = next;
  }

  private addSnowAtX(x: number, amount: number) {
    const dockW = Math.max(1, this.dockBounds.right - this.dockBounds.left);
    const centerBin = Math.floor(((x - this.dockBounds.left) / dockW) * DockSnowballEngine.driftBinsCount);
    const weights = [0.45, 1.0, 0.45];
    for (let offset = -1; offset <= 1; offset++) {
      const idx = centerBin + offset;
      if (idx >= 0 && idx < DockSnowballEngine.driftBinsCount) {
        this.driftBins[idx] = Math.min(
          DockSnowballEngine.maxDriftHeight,
          this.driftBins[idx] + amount * weights[offset + 1]
        );
      }
    }
  }

  private updateVehicle(dt: number) {
    const minX = this.vehicleMinX;
    const maxX = Math.max(minX, this.giantBuildX - 68); // park right beside the Snow Giant
    const dropOffX = maxX;
    let targetDir = this.moveInput;

    // Manual override immediately lets player steer & scoop
    if (targetDir !== 0) {
      this.vehicleTask = 'scooping';
      const desiredVx = targetDir * DockSnowballEngine.vehicleSpeed;
      this.vehicleVx += (desiredVx - this.vehicleVx) * Math.min(1, dt * 9);
      this.vehicleX = Math.min(Math.max(this.vehicleX + this.vehicleVx * dt, minX), dropOffX);
      this.vehicleFacing = targetDir > 0 ? 1 : -1;
      this.wheelAngle += (this.vehicleVx * dt) / 8;

      const plowX = this.vehicleX + this.vehicleFacing * (DockSnowballEngine.vehicleWidth / 2 - 2);
      const scooped = this.scoopSnowAt(plowX, dt);
      if (scooped > 0) this.handleScoopedSnow(plowX, scooped);

      // Deliver automatically when player drives up close to the giant with snow
      if (this.carrySnow > 0.12 && this.vehicleX >= dropOffX - 18) {
        this.tossLittleSnowToGiant();
      }
      return;
    }

    if (!this.autoDrive) {
      this.vehicleVx *= 0.85;
      return;
    }

    // Autonomous scoop-all -> deliver -> deposit little-by-little loop!
    if (this.vehicleTask === 'depositing') {
      this.vehicleVx *= 0.8;
      this.vehicleFacing = 1;
      this.depositCooldown -= dt;
      if (this.depositCooldown <= 0) {
        this.vehicleTask = 'scooping';
      }
      return;
    }

    const totalDockSnow = this.driftBins
      .slice(0, Math.max(1, this.driftBins.length - 2))
      .reduce((s, h) => s + h, 0);

    if (this.vehicleTask === 'scooping') {
      const targetX = this.findNearestSnowDriftX(maxX);

      // If scoop has a small load (or literally all snow has been gathered), go add it to the Snow Giant!
      if (this.carrySnow >= 0.48 || (totalDockSnow < 1.2 && this.carrySnow > 0.04)) {
        this.vehicleTask = 'delivering';
      } else if (targetX !== null) {
        const diff = targetX - this.vehicleX;
        targetDir = Math.abs(diff) > 6 ? Math.sign(diff) : 0;
      } else if (this.carrySnow > 0.04) {
        this.vehicleTask = 'delivering';
      } else {
        targetDir = 0;
      }
    }

    if (this.vehicleTask === 'delivering') {
      const diff = dropOffX - this.vehicleX;
      if (Math.abs(diff) <= 10) {
        this.tossLittleSnowToGiant();
        this.vehicleTask = 'depositing';
        this.depositCooldown = 0.28;
        targetDir = 0;
      } else {
        targetDir = Math.sign(diff);
      }
    }

    const desiredVx = targetDir * DockSnowballEngine.vehicleSpeed;
    this.vehicleVx += (desiredVx - this.vehicleVx) * Math.min(1, dt * 8.5);
    this.vehicleX = Math.min(Math.max(this.vehicleX + this.vehicleVx * dt, minX), dropOffX);

    if (Math.abs(this.vehicleVx) > 8) {
      this.vehicleFacing = this.vehicleVx >= 0 ? 1 : -1;
      this.wheelAngle += (this.vehicleVx * dt) / 8;
    }

    // Scoop snow wherever the plow passes so not a single flake is wasted
    const plowX = this.vehicleX + this.vehicleFacing * (DockSnowballEngine.vehicleWidth / 2 - 2);
    const scooped = this.scoopSnowAt(plowX, dt);
    if (scooped > 0) {
      this.handleScoopedSnow(plowX, scooped);
    }
  }

  private handleScoopedSnow(plowX: number, scooped: number) {
    // Little white snow spray flying off the plow blade
    if (Math.random() < 0.72) {
      this.particles.push({
        x: plowX,
        y: this.dockBounds.top - 6,
        vx: this.vehicleFacing * (18 + Math.random() * 44),
        vy: -36 - Math.random() * 48,
        radius: 1.8 + Math.random() * 2.1,
        alpha: 0.92,
        life: 0,
        maxLife: 0.34,
        kind: 'snow',
      });
    }

    // Fill the scoop's little carry load for the Snow Giant
    this.carrySnow = Math.min(1.0, this.carrySnow + scooped * 0.042);

    // Also slowly pack throwable snowballs in the hopper
    if (this.packedSnowballs < this.maxSnowballs) {
      this.scoopProgress += scooped * 0.024;
      if (this.scoopProgress >= 1) {
        this.scoopProgress -= 1;
        this.packedSnowballs += 1;
        this.callbacks.onPack();
      }
    }
  }

  private tossLittleSnowToGiant() {
    if (this.carrySnow <= 0.01) return;
    const amount = Math.min(this.carrySnow, 0.55);
    this.carrySnow = Math.max(0, this.carrySnow - amount);

    // Each little trip visibly adds ~6% to 8.5% of the Snow Giant!
    const progressIncrement = 0.045 + amount * 0.075;
    const tip = this.getActiveGiantDepositPoint();
    const startX = this.vehicleX + 34;
    const startY = this.dockBounds.top - 16;

    this.deliveryClods.push({
      x: startX,
      y: startY,
      startX,
      startY,
      targetX: tip.x,
      targetY: tip.y,
      t: 0,
      duration: 0.34,
      radius: 4.5 + amount * 4.5,
      amount: progressIncrement,
    });
  }

  private getActiveGiantDepositPoint(): Point {
    const x = this.giantBuildX;
    const baseY = this.dockBounds.top;
    if (this.giantProgress < 0.42) {
      const p = this.giantProgress / 0.42;
      return { x, y: baseY - (8 + p * 34) };
    }
    if (this.giantProgress < 0.74) {
      const p = (this.giantProgress - 0.42) / 0.32;
      return { x, y: baseY - (48 + p * 30) };
    }
    const p = (this.giantProgress - 0.74) / 0.26;
    return { x, y: baseY - (82 + p * 22) };
  }

  private updateDeliveryClods(dt: number) {
    const surviving: DeliveryClod[] = [];
    for (const c of this.deliveryClods) {
      c.t += dt / c.duration;
      if (c.t >= 1) {
        this.applySnowToGiant(c.targetX, c.targetY, c.amount);
        continue;
      }
      const arcLift = Math.sin(c.t * Math.PI) * 34;
      c.x = c.startX + (c.targetX - c.startX) * c.t;
      c.y = c.startY + (c.targetY - c.startY) * c.t - arcLift;
      surviving.push(c);
    }
    this.deliveryClods = surviving;
  }

  private applySnowToGiant(x: number, y: number, amount: number) {
    this.giantProgress += amount;
    this.activeGiantPulse = 1.0;
    this.spawnSplat({ x, y }, 8, false);
    this.callbacks.onDeposit();

    const pct = Math.min(100, Math.round(this.giantProgress * 100));
    if (this.giantProgress >= 1.0) {
      this.completeCurrentGiant();
    } else {
      this.popups.push({
        x,
        y: y - 14,
        text: `+snow · ${pct}%`,
        alpha: 0.95,
        life: 0,
        maxLife: 0.65,
      });
      this.lastEventText = `Building Snow Giant #${this.giantsBuilt + 1} (${this.giantStageLabel} · ${pct}%)`;
      this.emitSnapshot();
    }
  }

  private completeCurrentGiant() {
    this.giantProgress = 0.04;
    const count = this.giantsBuilt;
    this.giantsBuilt += 1;

    const side: 'left' | 'right' = count % 2 === 0 ? 'left' : 'right';
    const slotIndex = Math.floor(count / 2) % 3;
    const hatColor = HAT_COLORS[count % HAT_COLORS.length];
    const scarfColor = SCARF_COLORS[count % SCARF_COLORS.length];

    this.completedGiants.push({
      id: this.nextId++,
      side,
      slotIndex,
      scale: 0.9 + (count % 3) * 0.14,
      hatColor,
      scarfColor,
      hopProgress: 0,
      swayPhase: Math.random() * Math.PI * 2,
    });
    if (this.completedGiants.length > 6) {
      this.completedGiants.shift();
    }

    this.spawnSplat({ x: this.giantBuildX, y: this.dockBounds.top - 72 }, 30, true);
    this.popups.push({
      x: this.giantBuildX,
      y: this.dockBounds.top - 122,
      text: `Snow Giant #${this.giantsBuilt}!`,
      alpha: 1,
      life: 0,
      maxLife: 1.2,
    });
    this.callbacks.onGiantComplete();
    this.lastEventText = `Snow Giant #${this.giantsBuilt} complete! Gathering snow for the next one`;
    this.emitSnapshot();
  }

  private updateCompletedGiants(dt: number) {
    for (const g of this.completedGiants) {
      g.swayPhase += dt * 1.4;
      if (g.hopProgress < 1) {
        g.hopProgress = Math.min(1, g.hopProgress + dt * 2.4);
      }
    }
  }

  private findNearestSnowDriftX(maxX: number): number | null {
    const dockW = Math.max(1, this.dockBounds.right - this.dockBounds.left);
    let bestScore = -999;
    let bestX: number | null = null;

    // Scan across the Dock bins (excluding the giant's build pad on far right)
    const limit = Math.max(1, this.driftBins.length - 3);
    for (let i = 0; i < limit; i++) {
      const h = this.driftBins[i];
      if (h < 0.35) continue;
      const binX = this.dockBounds.left + ((i + 0.5) / this.driftBins.length) * dockW;
      const clampedX = Math.min(Math.max(binX, this.vehicleMinX), maxX);
      const dist = Math.abs(clampedX - this.vehicleX);
      const score = h * 1.2 - dist * 0.015;
      if (score > bestScore) {
        bestScore = score;
        bestX = clampedX;
      }
    }
    return bestX;
  }

  private scoopSnowAt(plowX: number, dt: number): number {
    const dockW = Math.max(1, this.dockBounds.right - this.dockBounds.left);
    const centerBin = Math.floor(((plowX - this.dockBounds.left) / dockW) * this.driftBins.length);
    const takeRate = 18 * dt;
    let totalTaken = 0;

    for (let offset = -1; offset <= 1; offset++) {
      const idx = centerBin + offset;
      if (idx >= 0 && idx < this.driftBins.length && this.driftBins[idx] > 0.08) {
        const take = Math.min(this.driftBins[idx], takeRate * (offset === 0 ? 1 : 0.65));
        this.driftBins[idx] -= take;
        if (this.driftBins[idx] < 0.12) {
          totalTaken += this.driftBins[idx];
          this.driftBins[idx] = 0;
        } else {
          totalTaken += take;
        }
      }
    }
    return totalTaken;
  }

  private updateProjectiles(dt: number) {
    const r = DockSnowballEngine.snowballRadius;
    const surviving: SnowballProjectile[] = [];

    for (const p of this.projectiles) {
      p.vy += DockSnowballEngine.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.trail.length > 24) p.trail.shift();
      p.trail.push({ x: p.x, y: p.y });

      let hit = false;
      for (const t of this.targets) {
        if (t.isHit) continue;
        if (Math.hypot(p.x - t.x, p.y - t.y) <= r + t.radius) {
          this.handleTargetHit(t);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      if (p.x >= this.width - r) {
        p.x = this.width - r;
        p.vx = -Math.abs(p.vx) * 0.55;
        this.spawnSplat({ x: p.x, y: p.y }, 6, false);
        this.callbacks.onBounce();
      } else if (p.x <= r) {
        p.x = r;
        p.vx = Math.abs(p.vx) * 0.55;
        this.spawnSplat({ x: p.x, y: p.y }, 6, false);
        this.callbacks.onBounce();
      }

      const overDock = p.x >= this.dockBounds.left - 4 && p.x <= this.dockBounds.right + 4;
      const floorY = overDock ? this.dockBounds.top - r : this.height - r;

      if (p.y >= floorY) {
        p.y = floorY;
        if (overDock && p.bounces < 1 && Math.abs(p.vy) > 150) {
          p.bounces += 1;
          p.vy = -Math.abs(p.vy) * DockSnowballEngine.bounceRestitution;
          p.vx *= DockSnowballEngine.bounceFriction;
          this.spawnSplat({ x: p.x, y: this.dockBounds.top }, 8, false);
          this.callbacks.onBounce();
          surviving.push(p);
        } else {
          this.spawnSplat({ x: p.x, y: floorY + r }, 14, false);
          if (overDock) {
            this.addSnowAtX(p.x, 4.5);
          }
          this.streak = 0;
          this.callbacks.onSplat();
          this.emitSnapshot();
        }
        continue;
      }

      surviving.push(p);
    }

    this.projectiles = surviving;
  }

  private handleTargetHit(t: TargetEntity) {
    t.isHit = true;
    this.score += 1;
    this.hitsCount += 1;
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.spawnSplat({ x: t.x, y: t.y }, 24, true);

    // Reward target hits with bonus snow dropping onto the Dock for the Snow Giant!
    for (let i = 0; i < 6; i++) {
      this.flakes.push({
        x: this.dockBounds.left + Math.random() * Math.max(120, this.dockBounds.right - this.dockBounds.left),
        y: this.menuBarHeight + 10 + Math.random() * 80,
        vx: -14 + Math.random() * 28,
        vy: 90 + Math.random() * 45,
        radius: 2.8,
        opacity: 0.9,
        snowAmount: 3.0,
      });
    }

    this.popups.push({
      x: t.x,
      y: t.y - 26,
      text: this.streak > 1 ? `+1 (${this.streak}x)` : '+1',
      alpha: 1,
      life: 0,
      maxLife: 0.85,
    });
    this.lastEventText = `Direct hit! Bonus snow falling for Snow Giant #${this.giantsBuilt + 1}`;
    this.callbacks.onHit(this.streak);
    this.emitSnapshot();
  }

  private spawnInitialTargets() {
    this.targets = [];
    for (let i = 0; i < 3; i++) {
      this.targets.push(this.createRandomTarget(i));
    }
  }

  private createRandomTarget(slotIndex: number): TargetEntity {
    const styles: TargetStyle[] = ['snowman', 'bullseye', 'pineOrnament'];
    const radius = 24;
    const minX = 110;
    const maxX = Math.max(minX + 120, this.width - 150);
    const minY = this.menuBarHeight + 82;
    const maxY = Math.max(minY + 100, this.dockBounds.top - 165);

    const zoneWidth = (maxX - minX) / 3;
    const zMin = minX + zoneWidth * (slotIndex % 3) + 18;
    const zMax = Math.max(zMin + 20, minX + zoneWidth * ((slotIndex % 3) + 1) - 18);

    return {
      id: this.nextId++,
      x: zMin + Math.random() * (zMax - zMin),
      y: minY + Math.random() * (maxY - minY),
      radius,
      style: styles[slotIndex % styles.length],
      isHit: false,
      popScale: 0.25,
      bobPhase: Math.random() * Math.PI * 2,
    };
  }

  private updateTargets(dt: number) {
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      t.bobPhase += dt * 1.9;
      if (t.isHit) {
        t.popScale -= dt * 4.5;
        if (t.popScale <= 0.05) {
          this.targets[i] = this.createRandomTarget(i);
        }
      } else if (t.popScale < 1) {
        t.popScale = Math.min(1, t.popScale + dt * 4.5);
      }
    }
  }

  private ballisticVelocity(start: Point, destination: Point): Point {
    const dx = destination.x - start.x;
    const dy = destination.y - start.y;
    const dist = Math.hypot(dx, dy);
    const flightTime = Math.min(Math.max(dist / 520, 0.38), 1.05);
    const vx = dx / flightTime;
    const vy = (dy - 0.5 * DockSnowballEngine.gravity * flightTime * flightTime) / flightTime;
    return this.clampedVelocity(vx, vy);
  }

  private currentAimVelocity(): Point | null {
    if (this.isDragging) {
      const dx = this.dragStart.x - this.dragCurrent.x;
      const dy = this.dragStart.y - this.dragCurrent.y;
      if (Math.hypot(dx, dy) < 10) {
        return this.ballisticVelocity(this.launcherOrigin, this.dragCurrent);
      }
      return this.clampedVelocity(
        dx * DockSnowballEngine.slingshotPowerScale,
        dy * DockSnowballEngine.slingshotPowerScale
      );
    }
    if (this.showKeyboardPreview) {
      return {
        x: Math.cos(this.keyboardAimAngle) * this.keyboardPower,
        y: -Math.sin(this.keyboardAimAngle) * this.keyboardPower,
      };
    }
    if (this.hoverPoint && this.packedSnowballs > 0) {
      return this.ballisticVelocity(this.launcherOrigin, this.hoverPoint);
    }
    return null;
  }

  private clampedVelocity(dx: number, dy: number): Point {
    const speed = Math.hypot(dx, dy);
    if (speed <= DockSnowballEngine.maxLaunchSpeed || speed === 0) {
      return { x: dx, y: dy };
    }
    const scale = DockSnowballEngine.maxLaunchSpeed / speed;
    return { x: dx * scale, y: dy * scale };
  }

  private spawnSplat(point: Point, count: number, accent: boolean) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 190;
      this.particles.push({
        x: point.x,
        y: point.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        radius: 2.2 + Math.random() * 3.4,
        alpha: 1,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.42,
        kind: accent && i % 3 === 0 ? 'accent' : 'snow',
      });
    }
  }

  private updateParticles(dt: number) {
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      if (p.life >= p.maxLife) return false;
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      return true;
    });
  }

  private updatePopups(dt: number) {
    this.popups = this.popups.filter((pop) => {
      pop.life += dt;
      if (pop.life >= pop.maxLife) return false;
      pop.y -= dt * 36;
      pop.alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      return true;
    });
  }

  private emitSnapshot() {
    this.callbacks.onSnapshot({
      score: this.score,
      throwsCount: this.throwsCount,
      hitsCount: this.hitsCount,
      streak: this.streak,
      bestStreak: this.bestStreak,
      packedSnowballs: this.packedSnowballs,
      maxSnowballs: this.maxSnowballs,
      scoopProgress: this.scoopProgress,
      giantsBuilt: this.giantsBuilt,
      giantProgress: this.giantProgress,
      giantStageLabel: this.giantStageLabel,
      dockSnowRemaining: this.dockSnowRemaining,
      vehicleTask: this.vehicleTask,
      autoDrive: this.autoDrive,
      lastEventText: this.lastEventText,
    });
  }

  // MARK: - Full-Screen Transparent Rendering

  render(ctx: CanvasRenderingContext2D) {
    ctx.clearRect(0, 0, this.width, this.height);

    this.drawCompletedGiants(ctx);
    this.drawFallingSnow(ctx);
    this.drawDockSnowDrifts(ctx);
    this.drawActiveSnowGiant(ctx);
    this.drawAimPreview(ctx);
    this.drawTargets(ctx);
    this.drawVehicle(ctx);
    this.drawDeliveryClods(ctx);
    this.drawProjectiles(ctx);
    this.drawParticles(ctx);
    this.drawPopups(ctx);
  }

  private drawFallingSnow(ctx: CanvasRenderingContext2D) {
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${f.opacity.toFixed(2)})`;
      ctx.fill();
    }
  }

  private drawDockSnowDrifts(ctx: CanvasRenderingContext2D) {
    const left = this.dockBounds.left;
    const right = this.dockBounds.right;
    const top = this.dockBounds.top;
    const dockW = right - left;
    const n = this.driftBins.length;
    if (dockW <= 0 || n < 2) return;

    const grad = ctx.createLinearGradient(0, top - DockSnowballEngine.maxDriftHeight, 0, top + 4);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(1, 'rgba(218, 235, 252, 0.95)');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(left + 4, top + 2);
    for (let i = 0; i < n; i++) {
      const px = left + ((i + 0.5) / n) * dockW;
      const py = top - this.driftBins[i];
      if (i === 0) {
        ctx.lineTo(left + 4, top - this.driftBins[0] * 0.55);
      } else {
        const prevX = left + ((i - 0.5) / n) * dockW;
        const prevY = top - this.driftBins[i - 1];
        ctx.quadraticCurveTo(prevX, prevY, (prevX + px) / 2, (prevY + py) / 2);
      }
      if (i === n - 1) {
        ctx.lineTo(right - 4, top - this.driftBins[n - 1] * 0.55);
      }
    }
    ctx.lineTo(right - 4, top + 2);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  private drawCompletedGiants(ctx: CanvasRenderingContext2D) {
    for (const g of this.completedGiants) {
      const offset = 56 + g.slotIndex * 76;
      const gx = g.side === 'left' ? this.dockBounds.left - offset : this.dockBounds.right + offset;
      if (gx < 36 || gx > this.width - 36) continue;
      const hopOffset = Math.sin(g.hopProgress * Math.PI) * 18;
      const sway = Math.sin(g.swayPhase) * 0.02;

      ctx.save();
      ctx.translate(gx, this.height - 6 - hopOffset);
      ctx.rotate(sway);
      ctx.scale(g.scale, g.scale);
      this.drawSnowGiantFigure(ctx, 1.0, g.hatColor, g.scarfColor, 1.0);
      ctx.restore();
    }
  }

  private drawActiveSnowGiant(ctx: CanvasRenderingContext2D) {
    const x = this.giantBuildX;
    const y = this.dockBounds.top + 1;
    const bounceScale = 1 + this.activeGiantPulse * 0.065;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(bounceScale, 1 / Math.sqrt(bounceScale));
    this.drawSnowGiantFigure(
      ctx,
      Math.min(1, this.giantProgress),
      HAT_COLORS[this.giantsBuilt % HAT_COLORS.length],
      SCARF_COLORS[this.giantsBuilt % SCARF_COLORS.length],
      this.giantVisualScale
    );
    ctx.restore();

    // Clean tiny progress readout tucked directly underneath/above build spot
    const pct = Math.min(100, Math.round(this.giantProgress * 100));
    const labelY = y - (this.giantProgress < 0.42 ? 54 : this.giantProgress < 0.74 ? 92 : 136);
    ctx.save();
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 4;
    ctx.fillText(`${pct}%`, x, Math.max(this.menuBarHeight + 18, labelY));
    ctx.restore();
  }

  private drawSnowGiantFigure(
    ctx: CanvasRenderingContext2D,
    progress: number,
    hatColor: string,
    scarfColor: string,
    overallScale: number
  ) {
    ctx.save();
    ctx.scale(overallScale, overallScale);

    // Subtle ground contact shadow
    ctx.beginPath();
    ctx.ellipse(0, 1, 24 + progress * 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fill();

    // Tier 1: Base giant snowball (0 -> 0.42)
    const baseP = Math.min(1, progress / 0.42);
    if (baseP > 0.01) {
      const baseR = 8 + baseP * 20; // grows up to r=28 (56px wide base!)
      const baseY = -baseR + 2;
      this.drawShadedSnowball(ctx, 0, baseY, baseR);

      // Tier 2: Middle torso snowball (0.42 -> 0.74)
      if (progress > 0.42) {
        const torsoP = Math.min(1, (progress - 0.42) / 0.32);
        const torsoR = 5 + torsoP * 16; // grows up to r=21
        const torsoY = baseY - baseR * 0.78 - torsoR * 0.68;
        this.drawShadedSnowball(ctx, 0, torsoY, torsoR);

        // Stick arms sprout as torso reaches 50%+
        if (torsoP > 0.45) {
          const armScale = Math.min(1, (torsoP - 0.45) / 0.55);
          ctx.strokeStyle = '#6b4226';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          // Left arm
          ctx.beginPath();
          ctx.moveTo(-torsoR + 3, torsoY);
          ctx.lineTo(-torsoR - 20 * armScale, torsoY - 12 * armScale);
          ctx.stroke();
          // Right arm
          ctx.beginPath();
          ctx.moveTo(torsoR - 3, torsoY);
          ctx.lineTo(torsoR + 20 * armScale, torsoY - 14 * armScale);
          ctx.stroke();
        }

        // Coal buttons
        if (torsoP > 0.6) {
          this.fillCircle(ctx, 0, torsoY - 5, 2.2, '#1f2937');
          this.fillCircle(ctx, 0, torsoY + 3, 2.2, '#1f2937');
          this.fillCircle(ctx, 0, torsoY + 11, 2.2, '#1f2937');
        }

        // Tier 3: Giant Head & Details (0.74 -> 1.0)
        if (progress > 0.74) {
          const headP = Math.min(1, (progress - 0.74) / 0.26);
          const headR = 4 + headP * 12.5; // grows up to r=16.5
          const headY = torsoY - torsoR * 0.78 - headR * 0.72;

          // Cozy scarf
          if (headP > 0.25) {
            ctx.fillStyle = scarfColor;
            ctx.beginPath();
            ctx.roundRect(-headR * 0.95, headY + headR * 0.65, headR * 1.9, 6.5, 3);
            ctx.fill();
            ctx.beginPath();
            ctx.roundRect(headR * 0.35, headY + headR * 0.9, 6, 13 * headP, 2.5);
            ctx.fill();
          }

          this.drawShadedSnowball(ctx, 0, headY, headR);

          // Eyes & carrot nose
          if (headP > 0.55) {
            this.fillCircle(ctx, -5, headY - 3, 2.1, '#0f172a');
            this.fillCircle(ctx, 5, headY - 3, 2.1, '#0f172a');
            ctx.beginPath();
            ctx.moveTo(0, headY + 0.5);
            ctx.lineTo(13 * headP, headY + 3);
            ctx.lineTo(0, headY + 5);
            ctx.closePath();
            ctx.fillStyle = '#f97316';
            ctx.fill();
          }

          // Top hat on completion!
          if (headP > 0.8) {
            const hatLift = (1 - headP) * 18;
            ctx.fillStyle = hatColor;
            ctx.beginPath();
            ctx.roundRect(-16, headY - headR - 1 - hatLift, 32, 4.5, 2);
            ctx.fill();
            ctx.beginPath();
            ctx.roundRect(-10, headY - headR - 18 - hatLift, 20, 18, 2.5);
            ctx.fill();
            ctx.fillStyle = scarfColor;
            ctx.fillRect(-10, headY - headR - 6 - hatLift, 20, 3.2);
          }
        }
      }
    }

    ctx.restore();
  }

  private drawShadedSnowball(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.12, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.72, '#edf4fc');
    grad.addColorStop(1, '#c3d9ef');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  private drawDeliveryClods(ctx: CanvasRenderingContext2D) {
    for (const c of this.deliveryClods) {
      this.drawShadedSnowball(ctx, c.x, c.y, c.radius);
    }
  }

  private drawAimPreview(ctx: CanvasRenderingContext2D) {
    const vel = this.currentAimVelocity();
    if (!vel) return;
    const origin = this.launcherOrigin;
    const opacityScale = this.isDragging ? 1 : 0.45;

    for (let i = 1; i <= 16; i++) {
      const t = i * 0.052;
      const x = origin.x + vel.x * t;
      const y = origin.y + vel.y * t + 0.5 * DockSnowballEngine.gravity * t * t;
      if (y > this.dockBounds.top || x < -10 || x > this.width + 10) break;
      const fade = 1 - i / 17;
      const r = 1.9 + fade * 2.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${(fade * 0.78 * opacityScale).toFixed(2)})`;
      ctx.fill();
    }

    if (this.isDragging) {
      const pullDx = this.dragCurrent.x - this.dragStart.x;
      const pullDy = this.dragCurrent.y - this.dragStart.y;
      const d = Math.hypot(pullDx, pullDy);
      if (d >= 10) {
        const cap = Math.min(d, 72);
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(origin.x + (pullDx / d) * cap, origin.y + (pullDy / d) * cap);
        ctx.strokeStyle = 'rgba(255, 198, 92, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
  }

  private drawVehicle(ctx: CanvasRenderingContext2D) {
    const x = this.vehicleX;
    const y = this.dockBounds.top;
    const f = this.vehicleFacing;

    ctx.save();
    ctx.translate(x, y);

    ctx.beginPath();
    ctx.ellipse(0, 1, 41, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();

    ctx.scale(f, 1);

    // Headlight beam
    const beam = ctx.createLinearGradient(34, -18, 124, -4);
    beam.addColorStop(0, 'rgba(255, 240, 184, 0.32)');
    beam.addColorStop(1, 'rgba(255, 240, 184, 0)');
    ctx.beginPath();
    ctx.moveTo(32, -21);
    ctx.lineTo(120, -28);
    ctx.lineTo(120, 2);
    ctx.lineTo(32, -13);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();

    // Carried little snow load sitting visibly inside the front scoop!
    if (this.carrySnow > 0.04) {
      const moundR = 4 + Math.min(1, this.carrySnow) * 8.5;
      this.drawShadedSnowball(ctx, 37, -10 - moundR * 0.45, moundR);
    }

    // Front curved snowplow scoop
    ctx.beginPath();
    ctx.moveTo(32, -14);
    ctx.lineTo(44, -2);
    ctx.quadraticCurveTo(49, -1, 47, -8);
    ctx.quadraticCurveTo(44, -18, 36, -22);
    ctx.closePath();
    ctx.fillStyle = '#d1d5db';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(43, -5, 4, 3);

    // Rear flatbed carrying throwable snowballs
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-36, -18, 38, 6, 2);
    ctx.fill();

    const positions = [
      { bx: -26, by: -22 },
      { bx: -14, by: -22 },
      { bx: -2, by: -22 },
      { bx: -20, by: -31 },
      { bx: -8, by: -31 },
      { bx: -14, by: -40 },
    ];
    for (let i = 0; i < Math.min(this.packedSnowballs, positions.length); i++) {
      this.drawShadedSnowball(ctx, positions[i].bx, positions[i].by, 5.5);
    }

    // Alpine Snowcat main chassis
    ctx.fillStyle = '#e05334';
    ctx.beginPath();
    ctx.roundRect(-34, -18, 67, 11, 3);
    ctx.fill();

    // Cab housing
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(0, -35);
    ctx.lineTo(20, -35);
    ctx.lineTo(31, -24);
    ctx.lineTo(31, -18);
    ctx.closePath();
    ctx.fillStyle = '#d94826';
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(0, -20, 31, 2.2);

    ctx.beginPath();
    ctx.moveTo(14, -32);
    ctx.lineTo(19, -32);
    ctx.lineTo(28, -24);
    ctx.lineTo(14, -24);
    ctx.closePath();
    ctx.fillStyle = '#bae6fd';
    ctx.fill();

    // Built-in side scoop carry bar (shows the little snow load going to the Snow Giant!)
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-24, -15, 22, 5, 2);
    ctx.fill();
    const fillVal = Math.min(1, this.carrySnow / 0.48);
    if (fillVal > 0.03) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-23, -14, Math.max(2, 20 * fillVal), 3, 1.5);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(31, -19, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();

    // Top launcher ring
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(4, -39, 10, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(9, -40, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Rubber tread track
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(-36, -11, 68, 12, 6);
    ctx.fill();
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(-27 + i * 16.5, -5);
      ctx.rotate(this.wheelAngle);
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-2.8, 0);
      ctx.lineTo(2.8, 0);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawTargets(ctx: CanvasRenderingContext2D) {
    for (const t of this.targets) {
      const bobY = t.y + Math.sin(t.bobPhase) * 4;
      const r = t.radius * t.popScale;
      if (r <= 0.6) continue;

      ctx.beginPath();
      ctx.arc(t.x, bobY, r + 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fill();

      if (t.style === 'bullseye') {
        this.fillCircle(ctx, t.x, bobY, r, '#e03d3d');
        this.fillCircle(ctx, t.x, bobY, r * 0.68, '#ffffff');
        this.fillCircle(ctx, t.x, bobY, r * 0.38, '#e03d3d');
        this.fillCircle(ctx, t.x, bobY, r * 0.16, '#ffd647');
      } else if (t.style === 'snowman') {
        this.fillCircle(ctx, t.x, bobY + r * 0.28, r * 0.78, '#ffffff');
        const headY = bobY - r * 0.42;
        this.fillCircle(ctx, t.x, headY, r * 0.52, '#ffffff');
        ctx.fillStyle = '#db3d42';
        ctx.beginPath();
        ctx.roundRect(t.x - r * 0.48, bobY - r * 0.12, r * 0.96, r * 0.24, 3);
        ctx.fill();
        this.fillCircle(ctx, t.x - r * 0.16, headY - r * 0.08, Math.max(1.5, r * 0.09), '#111827');
        this.fillCircle(ctx, t.x + r * 0.16, headY - r * 0.08, Math.max(1.5, r * 0.09), '#111827');
        ctx.beginPath();
        ctx.moveTo(t.x, headY + r * 0.04);
        ctx.lineTo(t.x + r * 0.44, headY + r * 0.14);
        ctx.lineTo(t.x, headY + r * 0.2);
        ctx.closePath();
        ctx.fillStyle = '#f97316';
        ctx.fill();
      } else {
        this.fillCircle(ctx, t.x, bobY, r * 0.95, '#2e9e7a');
        this.fillCircle(ctx, t.x, bobY, r * 0.66, '#f0c747');
        this.fillCircle(ctx, t.x, bobY, r * 0.36, '#e04247');
        ctx.fillStyle = '#ebd16b';
        ctx.beginPath();
        ctx.roundRect(t.x - r * 0.26, bobY - r * 1.15, r * 0.52, r * 0.28, 2);
        ctx.fill();
      }
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D) {
    const r = DockSnowballEngine.snowballRadius;
    for (const p of this.projectiles) {
      p.trail.forEach((pt, idx) => {
        const progress = idx / Math.max(p.trail.length, 1);
        const tr = r * (0.22 + 0.52 * progress);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, tr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(progress * 0.36).toFixed(2)})`;
        ctx.fill();
      });

      this.drawShadedSnowball(ctx, p.x, p.y, r);
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle =
        p.kind === 'accent'
          ? `rgba(255, 212, 82, ${p.alpha.toFixed(2)})`
          : `rgba(255, 255, 255, ${p.alpha.toFixed(2)})`;
      ctx.fill();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D) {
    ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const pop of this.popups) {
      ctx.fillStyle = `rgba(255, 236, 128, ${pop.alpha.toFixed(2)})`;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
  }

  private fillCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}
