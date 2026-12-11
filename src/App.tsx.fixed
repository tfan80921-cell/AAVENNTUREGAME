import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  KidsDrivingEngine,
  ControlState,
  SteerMode,
  WeatherMode,
  TrackId,
  NitroStatus,
  QualityMode,
} from './game/engine';
import { VehicleType } from './game/audio';

interface ScorePopup {
  id: number;
  text: string;
}

const TRACK_OPTIONS: { id: TrackId; icon: string; label: string; toast: string }[] = [
  { id: 'pradera', icon: '🌿', label: 'Pradera', toast: '🌿 ¡Pista Pradera!' },
  { id: 'guajira', icon: '🌵', label: 'La Guajira', toast: '🌵 ¡La Guajira Wayuu!' },
  { id: 'costa', icon: '🌴', label: 'Costa', toast: '🌴 ¡Costa Palmeras!' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KidsDrivingEngine | null>(null);

  const [vehicle, setVehicle] = useState<VehicleType>('car');
  const [track, setTrack] = useState<TrackId>('pradera');
  const [steerMode, setSteerMode] = useState<SteerMode>('auto');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [gear, setGear] = useState<string>('1ª');
  const [score, setScore] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [nitro, setNitro] = useState<NitroStatus>({ active: false, ready: true, progress: 1 });
  const [soundOn, setSoundOn] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [quality, setQuality] = useState<QualityMode>('auto');
  const [popup, setPopup] = useState<ScorePopup | null>(null);
  const [activeKeys, setActiveKeys] = useState<ControlState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  const popupIdRef = useRef(0);
  const popupTimerRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pressedCodesRef = useRef<Set<string>>(new Set());
  const touchStateRef = useRef<ControlState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  const showQuickToast = useCallback((text: string) => {
    popupIdRef.current += 1;
    setPopup({ id: popupIdRef.current, text });
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    popupTimerRef.current = window.setTimeout(() => setPopup(null), 1050);
  }, []);

  const syncControls = useCallback(() => {
    const codes = pressedCodesRef.current;
    const touch = touchStateRef.current;
    let fwd = touch.forward;
    let bwd = touch.backward;
    let lft = touch.left;
    let rgt = touch.right;
    codes.forEach((entry) => {
      if (entry.startsWith('forward:')) fwd = true;
      else if (entry.startsWith('backward:')) bwd = true;
      else if (entry.startsWith('left:')) lft = true;
      else if (entry.startsWith('right:')) rgt = true;
    });
    const next: ControlState = {
      forward: fwd,
      backward: bwd,
      left: lft,
      right: rgt,
    };

    const engine = engineRef.current;
    if (engine) {
      engine.setControl('forward', next.forward);
      engine.setControl('backward', next.backward);
      engine.setControl('left', next.left);
      engine.setControl('right', next.right);
    }
    setActiveKeys((prev) =>
      prev.forward === next.forward &&
      prev.backward === next.backward &&
      prev.left === next.left &&
      prev.right === next.right
        ? prev
        : next
    );
  }, []);

  const updateTouchControl = useCallback(
    (key: keyof ControlState, isDown: boolean) => {
      if (touchStateRef.current[key] === isDown) return;
      touchStateRef.current[key] = isDown;
      syncControls();
    },
    [syncControls]
  );

  const handleSelectVehicle = useCallback((next: VehicleType, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.setVehicle(next);
    setVehicle(next);
  }, []);

  const handleSelectTrack = useCallback(
    (next: TrackId, e?: React.MouseEvent<HTMLButtonElement>) => {
      e?.currentTarget.blur();
      if (next === track) return;
      engineRef.current?.setTrack(next);
      setTrack(next);
      const found = TRACK_OPTIONS.find((t) => t.id === next);
      if (found) showQuickToast(found.toast);
    },
    [track, showQuickToast]
  );

  const handleCycleTrack = useCallback(() => {
    setTrack((prev) => {
      const idx = TRACK_OPTIONS.findIndex((t) => t.id === prev);
      const nextOpt = TRACK_OPTIONS[(idx + 1) % TRACK_OPTIONS.length];
      engineRef.current?.setTrack(nextOpt.id);
      showQuickToast(nextOpt.toast);
      return nextOpt.id;
    });
  }, [showQuickToast]);

  const lastNitroClickRef = useRef(0);

  const handleActivateNitro = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement> | React.PointerEvent<HTMLButtonElement>) => {
      e?.currentTarget.blur();
      const nowMs = performance.now();
      if (nowMs - lastNitroClickRef.current < 140) return;
      lastNitroClickRef.current = nowMs;
      const launched = engineRef.current?.activateNitro();
      if (launched) {
        showQuickToast('🔥 ¡TURBO NITRO!');
      }
    },
    [showQuickToast]
  );

  const handleReset = useCallback((e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.resetPosition();
  }, []);

  const handleToggleSound = useCallback((e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setSoundOn((prev) => {
      const next = !prev;
      engineRef.current?.unlockAudio();
      engineRef.current?.setSoundEnabled(next);
      return next;
    });
  }, []);

  const handleToggleMusic = useCallback((e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setMusicOn((prev) => {
      const next = !prev;
      engineRef.current?.unlockAudio();
      engineRef.current?.setMusicEnabled(next);
      return next;
    });
  }, []);

  const handleToggleSteerMode = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      e?.currentTarget.blur();
      setSteerMode((prev) => {
        const next: SteerMode = prev === 'auto' ? 'manual' : 'auto';
        engineRef.current?.setSteerMode(next);
        showQuickToast(next === 'auto' ? '🧭 ¡Auto-curva!' : '🎮 ¡Giro manual!');
        return next;
      });
    },
    [showQuickToast]
  );

  const handleCycleWeather = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      e?.currentTarget.blur();
      setWeather((prev) => {
        const next: WeatherMode =
          prev === 'clear' ? 'snow' : prev === 'snow' ? 'bubbles' : 'clear';
        engineRef.current?.setWeatherMode(next);
        showQuickToast(
          next === 'snow'
            ? '❄️ ¡Nieve suave!'
            : next === 'bubbles'
              ? '🫧 ¡Burbujas mágicas!'
              : '🌤️ ¡Día despejado!'
        );
        return next;
      });
    },
    [showQuickToast]
  );

  const handleToggleQuality = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      e?.currentTarget.blur();
      setQuality((prev) => {
        // Cycle: auto → performance → high → auto
        const next: QualityMode =
          prev === 'auto' ? 'performance' : prev === 'performance' ? 'high' : 'auto';
        engineRef.current?.setQualityMode(next);
        showQuickToast(
          next === 'performance'
            ? '⚡ ¡Modo rendimiento!'
            : next === 'high'
              ? '✨ ¡Calidad alta!'
              : '🤖 ¡Calidad automática!'
        );
        return next;
      });
    },
    [showQuickToast]
  );

  // Mount Three.js engine once inside isolated container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new KidsDrivingEngine(container, {
      onScoreChange: (newScore, _delta, label) => {
        setScore(newScore);
        popupIdRef.current += 1;
        setPopup({ id: popupIdRef.current, text: label });
        if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
        popupTimerRef.current = window.setTimeout(() => setPopup(null), 920);
      },
      onVehicleChange: (v) => setVehicle(v),
      onSpeedChange: (kmh) => setSpeedKmh(kmh),
      onSteerModeChange: (m) => setSteerMode(m),
      onWeatherChange: (w) => setWeather(w),
      onGearChange: (g) => setGear(g),
      onTrackChange: (t) => setTrack(t),
      onNitroChange: (status) => setNitro(status),
      onQualityChange: (mode) => setQuality(mode),
    });
    engineRef.current = engine;
    // Sync UI with auto-detected quality (mobile/software → performance)
    setQuality(engine.getQualityMode());

    const focusGame = () => {
      try {
        window.focus();
        rootRef.current?.focus({ preventScroll: true });
      } catch {
        // ignore focus restrictions
      }
      engine.unlockAudio();
    };
    focusGame();

    window.addEventListener('pointerdown', focusGame, { passive: true, capture: true });
    window.addEventListener('touchstart', focusGame, { passive: true, capture: true });
    window.addEventListener('click', focusGame, { passive: true, capture: true });

    return () => {
      window.removeEventListener('pointerdown', focusGame, { capture: true });
      window.removeEventListener('touchstart', focusGame, { capture: true });
      window.removeEventListener('click', focusGame, { capture: true });
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Bulletproof keyboard controls (capture phase, code + key fallback)
  useEffect(() => {
    const mapKeyToControl = (code: string, key: string): keyof ControlState | null => {
      const k = (key || '').toLowerCase();
      if (
        code === 'ArrowUp' ||
        code === 'KeyW' ||
        code === 'Numpad8' ||
        code === 'Enter' ||
        code === 'NumpadEnter' ||
        k === 'w' ||
        k === 'enter'
      ) {
        return 'forward';
      }
      if (code === 'ArrowDown' || code === 'KeyS' || code === 'Numpad2' || k === 's') return 'backward';
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'Numpad4' || k === 'a') return 'left';
      if (code === 'ArrowRight' || code === 'KeyD' || code === 'Numpad6' || k === 'd') return 'right';
      return null;
    };

    const isSpaceKey = (e: KeyboardEvent): boolean =>
      e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar';

    const getKeyToken = (e: KeyboardEvent): string => e.code || e.key.toLowerCase();

    const onKeyDown = (e: KeyboardEvent) => {
      engineRef.current?.unlockAudio();
      const active = document.activeElement as HTMLElement | null;
      if (active && active.tagName === 'BUTTON') {
        active.blur();
      }

      if (isSpaceKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) {
          handleActivateNitro();
        }
        return;
      }

      const ctrl = mapKeyToControl(e.code, e.key);
      if (ctrl) {
        e.preventDefault();
        const entry = `${ctrl}:${getKeyToken(e)}`;
        if (!pressedCodesRef.current.has(entry)) {
          pressedCodesRef.current.add(entry);
          syncControls();
        }
        return;
      }

      const k = (e.key || '').toLowerCase();
      if (e.code === 'Digit1' || e.code === 'Numpad1' || k === '1') {
        e.preventDefault();
        handleSelectVehicle('car');
      } else if (e.code === 'Digit2' || e.code === 'Numpad2' || k === '2') {
        e.preventDefault();
        handleSelectVehicle('moto');
      } else if (e.code === 'KeyP' || k === 'p') {
        e.preventDefault();
        handleCycleTrack();
      } else if (e.code === 'KeyR' || k === 'r') {
        e.preventDefault();
        handleReset();
      } else if (e.code === 'KeyM' || k === 'm') {
        e.preventDefault();
        handleToggleSound();
      } else if (e.code === 'KeyC' || k === 'c') {
        e.preventDefault();
        handleToggleSteerMode();
      } else if (e.code === 'KeyV' || k === 'v') {
        e.preventDefault();
        handleCycleWeather();
      } else if (e.code === 'KeyQ' || k === 'q') {
        e.preventDefault();
        handleToggleQuality();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isSpaceKey(e)) {
        e.preventDefault();
        return;
      }
      const token = getKeyToken(e);
      const ctrl = mapKeyToControl(e.code, e.key);
      let changed = false;
      if (ctrl) {
        e.preventDefault();
        const exact = `${ctrl}:${token}`;
        if (pressedCodesRef.current.delete(exact)) changed = true;
      }
      pressedCodesRef.current.forEach((entry) => {
        if (entry.endsWith(`:${token}`) || (ctrl && entry.startsWith(`${ctrl}:`) && e.code === '')) {
          pressedCodesRef.current.delete(entry);
          changed = true;
        }
      });
      if (changed) syncControls();
    };

    const clearAllKeys = () => {
      if (pressedCodesRef.current.size > 0) {
        pressedCodesRef.current.clear();
        syncControls();
      }
    };

    const onVisibility = () => {
      if (document.hidden) clearAllKeys();
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('blur', clearAllKeys);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('blur', clearAllKeys);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    syncControls,
    handleSelectVehicle,
    handleCycleTrack,
    handleActivateNitro,
    handleReset,
    handleToggleSound,
    handleToggleSteerMode,
    handleCycleWeather,
    handleToggleQuality,
  ]);

  // Multi-touch friendly pointer helper for on-screen buttons
  const bindTouchControl = (ctrl: keyof ControlState) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      updateTouchControl(ctrl, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      updateTouchControl(ctrl, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      updateTouchControl(ctrl, false);
    },
    onLostPointerCapture: () => {
      updateTouchControl(ctrl, false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const nitroPercent = Math.round(nitro.progress * 100);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className="relative w-screen h-screen overflow-hidden bg-[#5F8C6F] outline-none"
    >
      {/* Isolated 3D WebGL Canvas Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-10 flex flex-col items-stretch gap-2 p-3 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left: Score + Speed + Gear */}
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-[rgba(241,245,249,0.92)] px-4 py-2.5 shadow-[0_6px_18px_rgba(15,23,42,0.16)] border-2 border-[#EAB308]">
            <div className="flex items-center gap-1.5">
              <span className="text-2xl leading-none" aria-hidden="true">⭐</span>
              <span className="text-2xl font-extrabold text-[#1E293B] tabular-nums leading-none">
                {score}
              </span>
            </div>
            <span className="h-6 w-[2px] bg-[#CBD5E1]" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#475569] tabular-nums whitespace-nowrap">
              <span>{speedKmh} km/h</span>
              <span
                aria-label={`Marcha ${gear}`}
                className="rounded-lg bg-[#E2E8F0] px-1.5 py-0.5 text-xs font-black text-[#1E293B]"
              >
                {gear}
              </span>
            </div>
          </div>

          {/* Top-Center: Vehicle Switcher + Track Switcher */}
          <div className="pointer-events-auto flex flex-col items-center gap-1.5">
            <div
              className="flex items-center gap-2 rounded-2xl bg-[rgba(241,245,249,0.92)] p-1.5 shadow-[0_6px_20px_rgba(15,23,42,0.18)] border-2 border-[#E2E8F0]"
              role="group"
              aria-label="Elegir vehículo"
            >
              <button
                type="button"
                onClick={(e) => handleSelectVehicle('car', e)}
                aria-pressed={vehicle === 'car'}
                className={`flex items-center gap-2 rounded-xl px-4 sm:px-5 py-2 text-base sm:text-lg font-extrabold whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E04343] ${
                  vehicle === 'car'
                    ? 'bg-[#E04343] text-white shadow-[0_4px_0_#A62424]'
                    : 'bg-[#E2E8F0] text-[#334155] hover:bg-[#CBD5E1]'
                }`}
              >
                <span className="text-xl sm:text-2xl leading-none" aria-hidden="true">🚗</span>
                <span>Carro</span>
                <span className={`hidden sm:inline text-xs font-bold opacity-80 ${vehicle === 'car' ? 'text-white' : 'text-[#64748B]'}`}>
                  (1)
                </span>
              </button>

              <button
                type="button"
                onClick={(e) => handleSelectVehicle('moto', e)}
                aria-pressed={vehicle === 'moto'}
                className={`flex items-center gap-2 rounded-xl px-4 sm:px-5 py-2 text-base sm:text-lg font-extrabold whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0891B2] ${
                  vehicle === 'moto'
                    ? 'bg-[#0891B2] text-white shadow-[0_4px_0_#155E75]'
                    : 'bg-[#E2E8F0] text-[#334155] hover:bg-[#CBD5E1]'
                }`}
              >
                <span className="text-xl sm:text-2xl leading-none" aria-hidden="true">🏍️</span>
                <span>Moto</span>
                <span className={`hidden sm:inline text-xs font-bold opacity-80 ${vehicle === 'moto' ? 'text-white' : 'text-[#64748B]'}`}>
                  (2)
                </span>
              </button>
            </div>

            {/* Track Selector Bar (Pradera · La Guajira · Costa) */}
            <div
              className="flex items-center gap-1.5 rounded-xl bg-[rgba(241,245,249,0.9)] p-1 shadow-[0_4px_14px_rgba(15,23,42,0.14)] border border-[#CBD5E1]"
              role="group"
              aria-label="Elegir pista"
            >
              {TRACK_OPTIONS.map((t) => {
                const active = track === t.id;
                const activeClass =
                  t.id === 'guajira'
                    ? 'bg-[#C96B27] text-white shadow-[0_2px_0_#8B4513]'
                    : t.id === 'costa'
                      ? 'bg-[#0E8BA3] text-white shadow-[0_2px_0_#095F70]'
                      : 'bg-[#2E8540] text-white shadow-[0_2px_0_#1D5929]';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={(e) => handleSelectTrack(t.id, e)}
                    aria-pressed={active}
                    className={`flex items-center gap-1 rounded-lg px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-extrabold whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 ${
                      active ? activeClass : 'text-[#334155] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    <span aria-hidden="true">{t.icon}</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top-Right: Quality, Weather, Auto-Curve Mode, Reset Position, Music & Sound */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => handleToggleQuality(e)}
              aria-pressed={quality === 'performance'}
              title="Calidad gráfica: Auto / Rendimiento / Alta (Tecla Q)"
              className={`flex items-center gap-1.5 rounded-2xl font-extrabold text-sm sm:text-base px-3 sm:px-3.5 py-2.5 whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] ${
                quality === 'performance'
                  ? 'bg-[#F59E0B] hover:bg-[#D97706] text-white shadow-[0_4px_0_#B45309,0_6px_16px_rgba(15,23,42,0.16)]'
                  : quality === 'high'
                    ? 'bg-[#6366F1] hover:bg-[#4F46E5] text-white shadow-[0_4px_0_#3730A3,0_6px_16px_rgba(15,23,42,0.16)]'
                    : 'bg-[rgba(241,245,249,0.95)] hover:bg-[#F8FAFC] text-[#334155] shadow-[0_4px_0_#94A3B8,0_6px_14px_rgba(15,23,42,0.14)]'
              }`}
            >
              <span className="text-lg leading-none" aria-hidden="true">
                {quality === 'performance' ? '⚡' : quality === 'high' ? '✨' : '🤖'}
              </span>
              <span className="hidden md:inline">
                {quality === 'performance' ? 'Rápido' : quality === 'high' ? 'Alta' : 'Auto'}
              </span>
              <span className="hidden lg:inline text-xs font-bold opacity-80">(Q)</span>
            </button>

            <button
              type="button"
              onClick={(e) => handleCycleWeather(e)}
              title="Cambiar clima: Normal, Nieve suave o Burbujas (Tecla V)"
              className={`flex items-center gap-1.5 rounded-2xl font-extrabold text-sm sm:text-base px-3 sm:px-3.5 py-2.5 whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
                weather === 'snow'
                  ? 'bg-[#3B82F6] hover:bg-[#2563EB] text-white shadow-[0_4px_0_#1D4ED8,0_6px_16px_rgba(15,23,42,0.16)]'
                  : weather === 'bubbles'
                    ? 'bg-[#8B5CF6] hover:bg-[#7C3AED] text-white shadow-[0_4px_0_#5B21B6,0_6px_16px_rgba(15,23,42,0.16)]'
                    : 'bg-[rgba(241,245,249,0.95)] hover:bg-[#F8FAFC] text-[#334155] shadow-[0_4px_0_#94A3B8,0_6px_14px_rgba(15,23,42,0.14)]'
              }`}
            >
              <span className="text-lg leading-none" aria-hidden="true">
                {weather === 'snow' ? '❄️' : weather === 'bubbles' ? '🫧' : '🌤️'}
              </span>
              <span className="hidden md:inline">
                {weather === 'snow' ? 'Nieve' : weather === 'bubbles' ? 'Burbujas' : 'Clima'}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => handleToggleSteerMode(e)}
              aria-pressed={steerMode === 'auto'}
              title="Cambiar entre curvas automáticas y giro libre (Tecla C)"
              className={`flex items-center gap-1.5 rounded-2xl font-extrabold text-sm sm:text-base px-3.5 sm:px-4 py-2.5 whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E9F6E] ${
                steerMode === 'auto'
                  ? 'bg-[#0E9F6E] hover:bg-[#057A55] text-white shadow-[0_4px_0_#046C4E,0_6px_16px_rgba(15,23,42,0.16)]'
                  : 'bg-[rgba(241,245,249,0.95)] hover:bg-[#F8FAFC] text-[#334155] shadow-[0_4px_0_#94A3B8,0_6px_14px_rgba(15,23,42,0.14)]'
              }`}
            >
              <span className="text-lg leading-none" aria-hidden="true">{steerMode === 'auto' ? '🧭' : '🎮'}</span>
              <span className="hidden sm:inline">{steerMode === 'auto' ? 'Auto-curva' : 'Giro libre'}</span>
              <span className="hidden md:inline text-xs font-bold opacity-80">(C)</span>
            </button>

            <button
              type="button"
              onClick={(e) => handleReset(e)}
              title="Reiniciar posición (Tecla R)"
              className="flex items-center gap-1.5 rounded-2xl bg-[#E07A22] hover:bg-[#C96816] text-white font-extrabold text-sm sm:text-base px-3.5 sm:px-4 py-2.5 shadow-[0_4px_0_#9A4A0B,0_6px_16px_rgba(15,23,42,0.16)] whitespace-nowrap transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E07A22]"
            >
              <span className="text-lg leading-none" aria-hidden="true">↺</span>
              <span className="hidden md:inline">Reiniciar posición</span>
              <span className="md:hidden">Reiniciar</span>
            </button>

            <button
              type="button"
              onClick={(e) => handleToggleMusic(e)}
              aria-label={musicOn ? 'Apagar música' : 'Encender música'}
              title={musicOn ? 'Apagar música' : 'Encender música'}
              className={`flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl text-xl shadow-[0_4px_0_#94A3B8,0_6px_14px_rgba(15,23,42,0.14)] transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] ${
                musicOn && soundOn
                  ? 'bg-[rgba(241,245,249,0.95)] text-[#0F172A]'
                  : 'bg-[rgba(203,213,225,0.88)] text-[#64748B] opacity-75'
              }`}
            >
              {musicOn ? '🎵' : '🎶'}
            </button>

            <button
              type="button"
              onClick={(e) => handleToggleSound(e)}
              aria-label={soundOn ? 'Silenciar sonido' : 'Activar sonido'}
              title={soundOn ? 'Silenciar sonido (Tecla M)' : 'Activar sonido (Tecla M)'}
              className="flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[rgba(241,245,249,0.95)] hover:bg-[#F8FAFC] text-xl shadow-[0_4px_0_#94A3B8,0_6px_14px_rgba(15,23,42,0.14)] transition-transform duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
          </div>
        </div>
      </header>

      {/* Celebratory Floating Score / Mode Popup */}
      {popup && (
        <div
          key={popup.id}
          className="pointer-events-none fixed top-28 left-1/2 z-20 animate-pop-float rounded-2xl bg-[#E2B93B] text-[#1E293B] font-extrabold text-xl sm:text-2xl px-5 py-2 shadow-[0_6px_18px_rgba(15,23,42,0.2)] border-2 border-[#F1F5F9] whitespace-nowrap"
        >
          {popup.text}
        </div>
      )}

      {/* Bottom Touch Controls + Prominent Center Nitro Button */}
      <div className="pointer-events-none fixed bottom-0 left-0 right-0 z-10 flex items-end justify-between p-3 sm:p-6">
        {steerMode === 'auto' ? (
          <>
            {/* Bottom-Left: Brake / Reverse Pedal */}
            <div className="pointer-events-auto">
              <button
                type="button"
                aria-label="Frenar o reversa"
                {...bindTouchControl('backward')}
                className={`flex flex-col items-center justify-center w-20 h-22 sm:w-22 sm:h-24 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#9A3412,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none ${
                  activeKeys.backward
                    ? 'bg-[#C2410C] scale-95 translate-y-1'
                    : 'bg-[#EA580C] hover:bg-[#C2410C]'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">▼</span>
                <span className="text-xs mt-1 tracking-tight">Frenar</span>
              </button>
            </div>

            {/* Bottom-Center: Prominent Nitro/Turbo Button + Keyboard Hint */}
            <div className="pointer-events-auto flex flex-col items-center gap-2">
              <button
                type="button"
                aria-label="Nitro Turbo (Tecla Espacio)"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleActivateNitro(e);
                }}
                onClick={(e) => handleActivateNitro(e)}
                disabled={!nitro.ready && !nitro.active}
                className={`relative overflow-hidden flex items-center justify-center gap-2.5 min-w-[136px] sm:min-w-[196px] h-14 sm:h-16 px-4 sm:px-6 rounded-2xl border-3 border-[#FEF08A] font-extrabold text-white shadow-[0_6px_0_#9A3412,0_10px_24px_rgba(15,23,42,0.28)] transition-transform duration-100 select-none ${
                  nitro.active
                    ? 'bg-[#E11D48] scale-105 cursor-pointer'
                    : nitro.ready
                      ? 'bg-[#EA580C] hover:bg-[#DC2626] cursor-pointer active:scale-95'
                      : 'bg-[#64748B] opacity-90 cursor-not-allowed'
                }`}
              >
                <span
                  className="absolute left-0 top-0 bottom-0 bg-[rgba(255,255,255,0.26)] transition-[width] duration-75 pointer-events-none"
                  style={{ width: `${nitroPercent}%` }}
                />
                <span className="relative z-10 text-2xl sm:text-3xl leading-none" aria-hidden="true">
                  {nitro.active ? '⚡' : '🔥'}
                </span>
                <span className="relative z-10 flex flex-col items-start leading-tight text-left">
                  <span className="text-sm sm:text-base font-black tracking-wide uppercase">
                    {nitro.active ? '¡TURBO!' : nitro.ready ? 'NITRO' : `${nitroPercent}%`}
                  </span>
                  <span className="text-[10px] sm:text-xs font-bold opacity-95">
                    Tecla Espacio
                  </span>
                </span>
              </button>

              <div className="hidden lg:block rounded-xl bg-[rgba(15,23,42,0.68)] text-[#F1F5F9] text-xs font-bold px-4 py-1 tracking-wide whitespace-nowrap">
                ⬆️ / Enter / W acelerar · ⬇️ / S frenar · Espacio 🔥 Nitro · P pista · C giro libre
              </div>
            </div>

            {/* Bottom-Right: Accelerate Pedal */}
            <div className="pointer-events-auto">
              <button
                type="button"
                aria-label="Acelerar"
                {...bindTouchControl('forward')}
                className={`flex flex-col items-center justify-center w-22 h-24 sm:w-24 sm:h-26 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#14532D,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none ${
                  activeKeys.forward
                    ? 'bg-[#15803D] scale-95 translate-y-1'
                    : 'bg-[#16A34A] hover:bg-[#15803D]'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">▲</span>
                <span className="text-xs mt-1 tracking-tight">Acelerar</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Bottom-Left: Steering Controls */}
            <div className="pointer-events-auto flex items-center gap-3 sm:gap-4">
              <button
                type="button"
                aria-label="Girar a la izquierda"
                {...bindTouchControl('left')}
                className={`flex flex-col items-center justify-center w-18 h-18 sm:w-20 sm:h-20 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#075985,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none ${
                  activeKeys.left
                    ? 'bg-[#0369A1] scale-95 translate-y-1'
                    : 'bg-[#0284C7] hover:bg-[#0369A1]'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">◀</span>
                <span className="text-[11px] mt-0.5 tracking-tight">Izq.</span>
              </button>

              <button
                type="button"
                aria-label="Girar a la derecha"
                {...bindTouchControl('right')}
                className={`flex flex-col items-center justify-center w-18 h-18 sm:w-20 sm:h-20 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#075985,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none ${
                  activeKeys.right
                    ? 'bg-[#0369A1] scale-95 translate-y-1'
                    : 'bg-[#0284C7] hover:bg-[#0369A1]'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">▶</span>
                <span className="text-[11px] mt-0.5 tracking-tight">Der.</span>
              </button>
            </div>

            {/* Bottom-Center: Prominent Nitro/Turbo Button + Keyboard Hint */}
            <div className="pointer-events-auto fixed bottom-24 left-1/2 -translate-x-1/2 sm:static sm:translate-x-0 flex flex-col items-center gap-2">
              <button
                type="button"
                aria-label="Nitro Turbo (Tecla Espacio)"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleActivateNitro(e);
                }}
                onClick={(e) => handleActivateNitro(e)}
                disabled={!nitro.ready && !nitro.active}
                className={`relative overflow-hidden flex items-center justify-center gap-2.5 min-w-[136px] sm:min-w-[180px] h-14 sm:h-16 px-4 sm:px-5 rounded-2xl border-3 border-[#FEF08A] font-extrabold text-white shadow-[0_6px_0_#9A3412,0_10px_24px_rgba(15,23,42,0.28)] transition-transform duration-100 select-none ${
                  nitro.active
                    ? 'bg-[#E11D48] scale-105 cursor-pointer'
                    : nitro.ready
                      ? 'bg-[#EA580C] hover:bg-[#DC2626] cursor-pointer active:scale-95'
                      : 'bg-[#64748B] opacity-90 cursor-not-allowed'
                }`}
              >
                <span
                  className="absolute left-0 top-0 bottom-0 bg-[rgba(255,255,255,0.26)] transition-[width] duration-75 pointer-events-none"
                  style={{ width: `${nitroPercent}%` }}
                />
                <span className="relative z-10 text-xl sm:text-2xl leading-none" aria-hidden="true">
                  {nitro.active ? '⚡' : '🔥'}
                </span>
                <span className="relative z-10 flex flex-col items-start leading-tight text-left">
                  <span className="text-sm sm:text-base font-black tracking-wide uppercase">
                    {nitro.active ? '¡TURBO!' : nitro.ready ? 'NITRO' : `${nitroPercent}%`}
                  </span>
                  <span className="text-[10px] sm:text-xs font-bold opacity-95">
                    Tecla Espacio
                  </span>
                </span>
              </button>

              <div className="hidden lg:block rounded-xl bg-[rgba(15,23,42,0.68)] text-[#F1F5F9] text-xs font-bold px-4 py-1 tracking-wide whitespace-nowrap">
                Flechas / Enter / WASD · Espacio 🔥 Nitro · P pista · C auto-curva
              </div>
            </div>

            {/* Bottom-Right: Brake/Reverse & Accelerate Pedals */}
            <div className="pointer-events-auto flex items-end gap-3 sm:gap-3.5">
              <button
                type="button"
                aria-label="Frenar o reversa"
                {...bindTouchControl('backward')}
                className={`flex flex-col items-center justify-center w-18 h-18 sm:w-20 sm:h-20 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#9A3412,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none ${
                  activeKeys.backward
                    ? 'bg-[#C2410C] scale-95 translate-y-1'
                    : 'bg-[#EA580C] hover:bg-[#C2410C]'
                }`}
              >
                <span className="text-2xl leading-none" aria-hidden="true">▼</span>
                <span className="text-[11px] mt-1 tracking-tight">Frenar</span>
              </button>

              <button
                type="button"
                aria-label="Acelerar"
                {...bindTouchControl('forward')}
                className={`flex flex-col items-center justify-center w-20 h-22 sm:w-22 sm:h-24 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#14532D,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none ${
                  activeKeys.forward
                    ? 'bg-[#15803D] scale-95 translate-y-1'
                    : 'bg-[#16A34A] hover:bg-[#15803D]'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">▲</span>
                <span className="text-xs mt-1 tracking-tight">Acelerar</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>


/* controles táctiles on-screen */
<div
  className="pointer-events-auto fixed bottom-0 left-0 right-0 z-10 flex items-end justify-between p-3 sm:p-6"
>
  <div className="pointer-events-auto absolute bottom-0 left-0 right-0 sm:w-1/2 sm:top-1/2 -translate-y-1/2 flex flex-col items-center gap-2">
    <div className="pointer-events-auto w-24 h-24 rounded-2xl bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] flex items-center justify-center -rotate-6 sm:w-28 sm:h-28">
      <span className="text-4xl" aria-hidden="true">🎮</span>
      <span className="text-xs sm:text-base font-bold opacity-80">Joystick</span>
    </div>
    <div className="pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute -bottom-4 -left-4 flex items-center justify-center text-[20px]">
      <span>W</span>
    </div>
    <div className="pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute bottom-4 right-4 flex items-center justify-center text-[20px]">
      <span>S</span>
    </div>
    <div className="pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute top-4 -left-4 flex items-center justify-center text-[20px]">
      <span>A</span>
    </div>
    <div className="pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute top-4 right-4 flex items-center justify-center text-[20px]">
      <span>D</span>
    </div>
  </div>
  <div className="pointer-events-auto flex flex-col items-end gap-2 sm:gap-3">
    <button
      type="button"
      aria-label="Acelerar"
      className="flex flex-col items-center justify-center w-14 h-16 sm:w-14 sm:h-16 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#14532D,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none {        activeKeys.forward
          ? 'bg-[#15803D] scale-95 translate-y-1'
          : 'bg-[#16A34A] hover:bg-[#15803D]'"
      >
        <span className="text-3xl leading-none" aria-hidden="true">▲</span>
        <span className="text-xs mt-0.5 tracking-tight">Acelerar</span>
      </button>
    <button
      type="button"
      aria-label="Frenar"
      className="flex flex-col items-center justify-center w-14 h-16 sm:w-14 sm:h-16 rounded-2xl border-3 border-[#E2E8F0] font-extrabold text-white shadow-[0_6px_0_#9A3412,0_10px_22px_rgba(15,23,42,0.22)] transition-transform duration-100 cursor-pointer select-none {        activeKeys.backward
          ? 'bg-[#C2410C] scale-95 translate-y-1'
          : 'bg-[#EA580C] hover:bg-[#C2410C]'"
      >
        <span className="text-2xl leading-none" aria-hidden="true">▼</span>
        <span className="text-[11px] mt-1 tracking-tight">Frenar</span>
      </button>
    </div>
  </div>
</div>
  );
}
