import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BatteryFull, CloudSnow, Search, SlidersHorizontal, Volume2, VolumeX, Wifi } from 'lucide-react';
import {
  FinderIcon,
  NotesIcon,
  SafariIcon,
  SettingsIcon,
  SnowballAppIcon,
  TerminalIcon,
  TrashIcon,
} from './components/MacIcons';
import { NotesWindow, TerminalWindow } from './components/SecondaryWindow';
import { DockBounds, DockSnowballEngine, ScreenGameSnapshot } from './game/dockSnowballEngine';
import { snowballSound } from './game/sound';

const WALLPAPER_URL = '/src/assets/images/macbook_default_wallpaper_1798531027020.jpg';
const MENU_BAR_HEIGHT = 28;

type OpenMenu = null | 'game' | 'window';
type FocusedWindow = 'notes' | 'terminal';

function formatMacClock(date: Date): string {
  const day = date.toLocaleDateString('en-US', { weekday: 'short' });
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const dayNum = date.getDate();
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} ${month} ${dayNum}  ${time}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DockSnowballEngine | null>(null);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const [dockVisible, setDockVisible] = useState(true);
  const [gameEnabled, setGameEnabled] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [muted, setMuted] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [focused, setFocused] = useState<FocusedWindow>('terminal');
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [hoveredDockId, setHoveredDockId] = useState<string | null>(null);
  const [clockText, setClockText] = useState(() => formatMacClock(new Date()));
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [dockRect, setDockRect] = useState<DockBounds>({ left: 460, right: 980, top: 822 });

  const [snap, setSnap] = useState<ScreenGameSnapshot>({
    score: 0,
    throwsCount: 0,
    hitsCount: 0,
    streak: 0,
    bestStreak: 0,
    packedSnowballs: 3,
    maxSnowballs: 6,
    scoopProgress: 0.35,
    giantsBuilt: 0,
    giantProgress: 0.14,
    giantStageLabel: 'Base',
    dockSnowRemaining: 0.85,
    vehicleTask: 'scooping',
    autoDrive: true,
    lastEventText: 'Vehicle sweeps every flake on the Dock to build Snow Giants little by little',
  });

  const [logs, setLogs] = useState<string[]>([]);

  const appendLog = useCallback((line: string) => {
    setLogs((prev) => [...prev.slice(-14), line]);
  }, []);

  const measureDock = useCallback(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    setViewport({ width: w, height: h });

    if (!dockVisible) {
      const dockW = Math.min(540, Math.max(300, w - 48));
      const left = (w - dockW) / 2;
      setDockRect({ left, right: left + dockW, top: h - 4 });
      return;
    }

    const el = dockRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setDockRect({ left: r.left, right: r.right, top: r.top });
    }
  }, [dockVisible]);

  // Measure dock immediately & on window resize
  useEffect(() => {
    const raf = requestAnimationFrame(measureDock);
    const timer = window.setTimeout(measureDock, 240);
    window.addEventListener('resize', measureDock);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measureDock);
    };
  }, [measureDock]);

  // Clock refresh
  useEffect(() => {
    const id = window.setInterval(() => setClockText(formatMacClock(new Date())), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Close menu dropdowns on outside pointer down
  useEffect(() => {
    if (!openMenu) return;
    const onDocDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-menu-zone]')) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('pointerdown', onDocDown);
    return () => window.removeEventListener('pointerdown', onDocDown);
  }, [openMenu]);

  // Initialize full-screen DockSnowballEngine & animation loop
  useEffect(() => {
    const engine = new DockSnowballEngine({
      onSnapshot: (next) => {
        setSnap(next);
      },
      onThrow: () => snowballSound.playThrow(),
      onBounce: () => snowballSound.playBounce(),
      onSplat: () => snowballSound.playSplat(),
      onPack: () => snowballSound.playPack(),
      onDeposit: () => snowballSound.playDeposit(),
      onGiantComplete: () => {
        snowballSound.playGiantComplete();
        appendLog('[SnowballScreenGame] Completed a Snow Giant!');
      },
      onHit: (streak) => {
        snowballSound.playHit(streak);
        appendLog(`[SnowballScreenGame] Direct hit! Streak=${streak}x`);
      },
    });
    engineRef.current = engine;
    appendLog('[SnowballScreenGame] Full-screen transparent overlay mounted above Dock (.floating)');

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      let liveDock: DockBounds;
      if (dockVisible && dockRef.current) {
        const r = dockRef.current.getBoundingClientRect();
        liveDock = { left: r.left, right: r.right, top: r.top };
      } else {
        const dw = Math.min(540, Math.max(300, w - 48));
        const left = (w - dw) / 2;
        liveDock = { left, right: left + dw, top: h - 4 };
      }

      engine.setLayout(w, h, MENU_BAR_HEIGHT, liveDock);
      engine.step(dt);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          engine.render(ctx);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      engineRef.current = null;
    };
  }, [appendLog, dockVisible]);

  // Keyboard controls: Left/Right or A/D drive the vehicle, Up/Down tilt aim, Space throws, R resets
  useEffect(() => {
    const syncDir = () => {
      const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
      engineRef.current?.setMoveInput(dir);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          keysRef.current.left = true;
          syncDir();
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          keysRef.current.right = true;
          syncDir();
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          engineRef.current?.adjustAimAngle(0.06);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          engineRef.current?.adjustAimAngle(-0.06);
          break;
        case ' ':
        case 'Enter':
          e.preventDefault();
          engineRef.current?.throwFromKeyboard();
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          engineRef.current?.resetGame();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          keysRef.current.left = false;
          syncDir();
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          keysRef.current.right = false;
          syncDir();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const toggleMute = () => {
    const next = !muted;
    snowballSound.muted = next;
    setMuted(next);
  };

  const handleToggleDock = () => {
    setDockVisible((v) => !v);
    setOpenMenu(null);
  };

  const macLogLine = useMemo(() => {
    const dockW = Math.round(dockRect.right - dockRect.left);
    const originY = Math.round(viewport.height - dockRect.top);
    return `[SnowballScreenGame] overlay=(0,0,${viewport.width},${viewport.height}) dockTopY=${originY}pt dockWidth=${dockW}pt hopper=${snap.packedSnowballs}/${snap.maxSnowballs} level=floating`;
  }, [dockRect, viewport, snap.packedSnowballs, snap.maxSnowballs]);

  const dockItems = [
    {
      id: 'finder',
      label: 'Finder',
      active: notesOpen,
      icon: <FinderIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />,
      onClick: () => {
        setNotesOpen((prev) => {
          const next = !prev;
          if (next) setFocused('notes');
          return next;
        });
      },
    },
    {
      id: 'safari',
      label: 'Screen Guides',
      active: showGuides,
      icon: <SafariIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />,
      onClick: () => setShowGuides((v) => !v),
    },
    {
      id: 'notes',
      label: 'Notes',
      active: notesOpen,
      icon: <NotesIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />,
      onClick: () => {
        setNotesOpen((prev) => {
          const next = !prev;
          if (next) setFocused('notes');
          return next;
        });
      },
    },
    {
      id: 'terminal',
      label: 'Terminal',
      active: terminalOpen,
      icon: <TerminalIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />,
      onClick: () => {
        setTerminalOpen((prev) => {
          const next = !prev;
          if (next) setFocused('terminal');
          return next;
        });
      },
    },
    {
      id: 'settings',
      label: dockVisible ? 'Auto-Hide Dock' : 'Show Dock',
      active: !dockVisible,
      icon: <SettingsIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />,
      onClick: handleToggleDock,
    },
  ];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1326] text-white">
      {/* MacBook Default Wallpaper */}
      {!wallpaperFailed ? (
        <img
          src={WALLPAPER_URL}
          alt="MacBook default dusk alpine wallpaper"
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          className="absolute inset-0 h-full w-full object-cover pointer-events-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_65%,#e2a97f_0%,#3b5a8a_38%,#142341_72%,#0b1326_100%)]"
        />
      )}

      {/* Optional subtle Dock-top & visibleFrame alignment guide */}
      {showGuides && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
          <div
            className="absolute border-t border-dashed border-[#ffd873]/80"
            style={{
              left: dockRect.left,
              width: dockRect.right - dockRect.left,
              top: dockRect.top,
            }}
          />
          <div
            className="absolute font-mono text-[10px] text-[#ffd873] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
            style={{
              left: dockRect.left,
              top: dockRect.top - 58,
            }}
          >
            Dock top track · x={Math.round(dockRect.left)}..{Math.round(dockRect.right)} · y=
            {Math.round(viewport.height - dockRect.top)}pt
          </div>
        </div>
      )}

      {/* Optional Background Windows (sit underneath the full-screen game overlay) */}
      {notesOpen && (
        <NotesWindow
          zIndex={focused === 'notes' ? 18 : 14}
          isFocused={focused === 'notes'}
          onFocus={() => setFocused('notes')}
          onClose={() => setNotesOpen(false)}
        />
      )}
      {terminalOpen && (
        <TerminalWindow
          logs={[...logs, macLogLine]}
          zIndex={focused === 'terminal' ? 19 : 15}
          isFocused={focused === 'terminal'}
          onFocus={() => setFocused('terminal')}
          onClose={() => setTerminalOpen(false)}
        />
      )}

      {/* Full-Screen Transparent Snowball Game Layer (no separate window box) */}
      {gameEnabled && (
        <canvas
          ref={canvasRef}
          onPointerMove={(e) => {
            engineRef.current?.updateHover({ x: e.clientX, y: e.clientY });
            engineRef.current?.updateDrag({ x: e.clientX, y: e.clientY });
          }}
          onPointerLeave={() => {
            engineRef.current?.updateHover(null);
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            engineRef.current?.beginDrag({ x: e.clientX, y: e.clientY });
          }}
          onPointerUp={(e) => {
            engineRef.current?.endDrag({ x: e.clientX, y: e.clientY });
          }}
          onPointerCancel={() => {
            engineRef.current?.cancelDrag();
          }}
          className="absolute inset-0 z-30 h-full w-full cursor-crosshair touch-none"
        />
      )}

      {/* macOS Top Menu Bar */}
      <header
        data-menu-zone
        className="relative z-50 flex h-[28px] w-full items-center justify-between border-b border-white/10 bg-[#0f172a]/52 px-4 text-[12px] text-white/95 backdrop-blur-xl"
      >
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 18 18" className="h-[14px] w-[14px] fill-white" aria-hidden="true">
            <path d="M9 2.2c.6-1 1.6-1.5 2.7-1.5-.1 1.1-.6 2.1-1.4 2.7-.6.5-1.4.8-2.2.7-.1-1 .3-1.4.9-1.9Z" />
            <path d="M12.9 9.5c0-1.6.9-2.7 1.8-3.2-.7-1-1.8-1.5-2.9-1.5-1.2 0-2 .6-2.8.6-.8 0-1.7-.6-2.7-.6-1.9 0-3.8 1.6-3.8 4.6 0 2 .8 4.1 1.9 5.5.7.9 1.4 1.6 2.3 1.6.9 0 1.3-.5 2.4-.5s1.4.5 2.4.5c1 0 1.6-.8 2.2-1.6.7-1 1-2 1-2.1-.1 0-1.8-.8-1.8-3.3Z" />
          </svg>

          <span className="font-semibold tracking-[0.01em] whitespace-nowrap">Snowball Game</span>

          {/* Game Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'game' ? null : 'game'))}
              className={`rounded px-2 py-0.5 whitespace-nowrap transition-colors ${
                openMenu === 'game' ? 'bg-white/20' : 'hover:bg-white/12'
              }`}
            >
              Game
            </button>
            {openMenu === 'game' && (
              <div className="absolute left-0 top-[26px] w-56 overflow-hidden rounded-lg border border-white/15 bg-[#1b2436]/92 py-1 text-[12px] shadow-[0_14px_34px_rgba(0,0,0,0.48)] backdrop-blur-xl">
                <MenuItem
                  label="Drop Snow Burst"
                  onClick={() => {
                    setGameEnabled(true);
                    engineRef.current?.dropSnowBurst();
                    setOpenMenu(null);
                  }}
                />
                <MenuItem
                  label={snap.autoDrive ? '✓ Auto-Scoop Vehicle' : 'Auto-Scoop Vehicle'}
                  onClick={() => {
                    engineRef.current?.setAutoDrive(!snap.autoDrive);
                    setOpenMenu(null);
                  }}
                />
                <MenuItem
                  label="Reset Score & Snow"
                  shortcut="R"
                  onClick={() => {
                    setGameEnabled(true);
                    engineRef.current?.resetGame();
                    setOpenMenu(null);
                  }}
                />
                <div className="my-1 border-t border-white/10" />
                <MenuItem
                  label={gameEnabled ? 'Hide Screen Game' : 'Show Screen Game'}
                  onClick={() => {
                    setGameEnabled((v) => !v);
                    setOpenMenu(null);
                  }}
                />
              </div>
            )}
          </div>

          {/* Window / Desktop Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'window' ? null : 'window'))}
              className={`rounded px-2 py-0.5 whitespace-nowrap transition-colors ${
                openMenu === 'window' ? 'bg-white/20' : 'hover:bg-white/12'
              }`}
            >
              Desktop
            </button>
            {openMenu === 'window' && (
              <div className="absolute left-0 top-[26px] w-56 overflow-hidden rounded-lg border border-white/15 bg-[#1b2436]/92 py-1 text-[12px] shadow-[0_14px_34px_rgba(0,0,0,0.48)] backdrop-blur-xl">
                <MenuItem
                  label={showGuides ? '✓ Show Dock Track Guide' : 'Show Dock Track Guide'}
                  onClick={() => {
                    setShowGuides((v) => !v);
                    setOpenMenu(null);
                  }}
                />
                <MenuItem
                  label={dockVisible ? 'Hide Dock (Test Bottom Edge)' : 'Show Dock'}
                  onClick={handleToggleDock}
                />
                <div className="my-1 border-t border-white/10" />
                <MenuItem
                  label={notesOpen ? 'Hide Notes Window' : 'Open Notes Behind Game'}
                  onClick={() => {
                    setNotesOpen((v) => !v);
                    setFocused('notes');
                    setOpenMenu(null);
                  }}
                />
                <MenuItem
                  label={terminalOpen ? 'Hide Console Logs' : 'Show Console Logs'}
                  onClick={() => {
                    setTerminalOpen((v) => !v);
                    setFocused('terminal');
                    setOpenMenu(null);
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Right System Tray */}
        <div className="flex items-center gap-3.5 text-white/90 whitespace-nowrap">
          <Wifi className="h-[13px] w-[13px]" aria-hidden="true" />
          <div className="hidden sm:flex items-center gap-1">
            <span className="text-[11px] tabular-nums">92%</span>
            <BatteryFull className="h-[14px] w-[14px]" aria-hidden="true" />
          </div>
          <Search className="hidden sm:block h-[12.5px] w-[12.5px]" aria-hidden="true" />
          <SlidersHorizontal className="hidden sm:block h-[12.5px] w-[12.5px]" aria-hidden="true" />
          <span className="text-[12px] font-medium tabular-nums">{clockText}</span>
        </div>
      </header>

      {/* Lightweight Desktop HUD Overlay (unboxed translucent strip, no window box) */}
      <div className="absolute left-5 top-[44px] z-40 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#0f172a]/55 px-3.5 py-2 text-[12px] backdrop-blur-xl">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-white/70">Giants</span>
            <span className="font-mono text-[13px] font-bold text-white tabular-nums">{snap.giantsBuilt}</span>
          </div>
          <span aria-hidden="true" className="text-white/25">·</span>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-white/70">{snap.giantStageLabel}</span>
            <span className="font-mono text-[13px] font-bold text-white tabular-nums">
              {Math.min(100, Math.round(snap.giantProgress * 100))}%
            </span>
          </div>
          <span aria-hidden="true" className="text-white/25">·</span>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-white/70">Score</span>
            <span className="font-mono text-[13px] font-bold text-white tabular-nums">{snap.score}</span>
          </div>
          <span aria-hidden="true" className="text-white/25">·</span>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-white/70">Snowballs</span>
            <span className="font-mono text-[13px] font-bold text-white tabular-nums">
              {snap.packedSnowballs}/{snap.maxSnowballs}
            </span>
          </div>
          {snap.streak > 1 && (
            <>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="font-semibold text-[#ffd873] whitespace-nowrap tabular-nums">
                {snap.streak}x streak
              </span>
            </>
          )}

          <div className="mx-0.5 h-3.5 w-[1px] bg-white/18" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              setGameEnabled(true);
              engineRef.current?.dropSnowBurst();
            }}
            className="flex items-center gap-1.5 rounded-md bg-white/14 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/22 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CloudSnow className="h-3.5 w-3.5" aria-hidden="true" />
            Add Snow
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.setAutoDrive(!snap.autoDrive)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              snap.autoDrive
                ? 'bg-[#2f7ee6] text-white hover:bg-[#3f8df2]'
                : 'bg-white/14 text-white/90 hover:bg-white/22'
            }`}
          >
            {snap.autoDrive ? 'Auto-Scoop On' : 'Manual Drive'}
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.resetGame()}
            className="rounded-md bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white/90 hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="flex h-6 w-6 items-center justify-center rounded-md text-white/75 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        <p className="pl-1 text-[11px] text-white/78 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          {snap.lastEventText} · ←/→ drive vehicle · Click or drag to throw
        </p>
      </div>

      {/* Desktop Shortcut Icon (Top Right) */}
      <button
        type="button"
        onClick={() => {
          setGameEnabled(true);
          engineRef.current?.dropSnowBurst();
        }}
        className="absolute right-6 top-12 z-40 flex w-[88px] flex-col items-center gap-1.5 rounded-lg p-2 hover:bg-white/12 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#60a5fa] cursor-pointer"
      >
        <SnowballAppIcon className="h-12 w-12 drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]" />
        <span className="text-center text-[11px] font-medium leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
          SnowballGame
        </span>
      </button>

      {/* Authentic macOS Dock (snow drifts & vehicle ride directly across its top edge!) */}
      <div
        ref={dockRef}
        className={`fixed bottom-[8px] left-1/2 z-50 -translate-x-1/2 transition-transform duration-200 ease-out ${
          dockVisible ? 'translate-y-0' : 'translate-y-[84px]'
        }`}
      >
        <div className="flex items-end gap-2 rounded-[18px] border border-white/22 bg-white/16 px-2.5 py-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.42)] backdrop-blur-2xl">
          {dockItems.map((item) => (
            <DockButton
              key={item.id}
              label={item.label}
              active={item.active}
              hovered={hoveredDockId === item.id}
              onHover={(h) => setHoveredDockId(h ? item.id : null)}
              onClick={item.onClick}
            >
              {item.icon}
            </DockButton>
          ))}

          <div className="mx-1 mb-2 h-9 w-[1px] bg-white/24" aria-hidden="true" />

          <DockButton
            label="Snowball Game"
            active={gameEnabled}
            hovered={hoveredDockId === 'snowball'}
            onHover={(h) => setHoveredDockId(h ? 'snowball' : null)}
            onClick={() => {
              setGameEnabled(true);
              engineRef.current?.dropSnowBurst();
            }}
          >
            <SnowballAppIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />
          </DockButton>

          <DockButton
            label="Trash"
            active={false}
            hovered={hoveredDockId === 'trash'}
            onHover={(h) => setHoveredDockId(h ? 'trash' : null)}
            onClick={() => {
              appendLog('[Finder] Trash is empty');
              setTerminalOpen(true);
              setFocused('terminal');
            }}
          >
            <TrashIcon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]" />
          </DockButton>
        </div>
      </div>
    </div>
  );
}

function MenuItem({
  label,
  shortcut,
  onClick,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-white/90 hover:bg-[#2f7ee6] hover:text-white transition-colors"
    >
      <span className="whitespace-nowrap">{label}</span>
      {shortcut && <span className="text-[11px] text-white/55">{shortcut}</span>}
    </button>
  );
}

function DockButton({
  label,
  active,
  hovered,
  onHover,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  hovered: boolean;
  onHover: (hovered: boolean) => void;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      aria-label={label}
      className="group relative flex flex-col items-center pb-0.5 focus-visible:outline-none cursor-pointer"
    >
      <span
        className={`pointer-events-none absolute -top-8 rounded-md bg-[#181e2c]/90 px-2 py-0.5 text-[11px] font-medium text-white whitespace-nowrap shadow-md transition-opacity duration-150 ${
          hovered ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {label}
      </span>
      <div
        className={`transition-transform duration-150 ease-out ${
          hovered ? '-translate-y-2 scale-[1.18]' : 'translate-y-0 scale-100'
        }`}
      >
        {children}
      </div>
      <span
        className={`mt-0.5 h-1 w-1 rounded-full bg-white/85 transition-opacity ${
          active ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </button>
  );
}
