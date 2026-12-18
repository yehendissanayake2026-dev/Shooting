import { useCallback, useEffect, useRef, useState } from 'react';
import { PlayingHud } from './components/PlayingHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { MallEngine } from './game/MallEngine';
import { createInitialWeaponStates } from './game/combat';
import { PLAYER_SPAWN } from './game/levelData';
import type { GameState, HudSnapshot, RunSummary, WeaponId } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  score: 0,
  bestScore: 0,
  wave: 1,
  maxWaves: 5,
  enemiesRemaining: 0,
  kills: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  elapsedSec: 0,
  activeWeapon: 'carbine',
  weapons: createInitialWeaponStates(),
  isReloading: false,
  reloadProgress: 0,
  crouching: false,
  sprinting: false,
  pointerLocked: false,
  waveBannerText: null,
  hitMarkerKind: 'none',
  damageFlash: 0,
  playerX: PLAYER_SPAWN.x,
  playerY: PLAYER_SPAWN.y,
  playerZ: PLAYER_SPAWN.z,
  playerYaw: PLAYER_SPAWN.yaw,
  enemyBlips: [],
  zoneName: 'SOUTH LOBBY',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MallEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [muted, setMuted] = useState(false);

  // Sync body dataset state for state machine & verification
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new MallEngine(container, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        if (engineRef.current) {
          setMuted(engineRef.current.sound.isMuted());
        }
      },
      onGameStateChange: (nextState, summary) => {
        setGameState(nextState);
        if (summary) setRunSummary(summary);
      },
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setRunSummary(null);
    engineRef.current?.startNewGame();
  }, []);

  const handleResume = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setRunSummary(null);
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    const nextMuted = engineRef.current.sound.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleSelectWeapon = useCallback((id: WeaponId) => {
    engineRef.current?.switchWeapon(id);
  }, []);

  // Enter / Space starts game on Title Screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, handleStart]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0f141b]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        data-testid="mall-viewport"
        className="fixed inset-0 w-full h-full"
      />

      {gameState === 'title' && (
        <TitleOverlay bestScore={hud.bestScore} onStart={handleStart} />
      )}

      {gameState === 'playing' && (
        <PlayingHud
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleStart}
          onSelectWeapon={handleSelectWeapon}
        />
      )}

      {(gameState === 'paused' || gameState === 'gameover') && (
        <StatusModal
          mode={gameState}
          hud={hud}
          summary={runSummary}
          onResume={handleResume}
          onRestart={handleStart}
          onTitle={handleReturnToTitle}
        />
      )}
    </main>
  );
}
