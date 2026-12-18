import React, { useEffect, useRef } from 'react';
import { WEAPON_ORDER, WEAPON_SPECS } from '../game/combat';
import { LEVEL_BOXES, MALL_BOUNDS } from '../game/levelData';
import type { HudSnapshot, WeaponId } from '../game/types';

interface PlayingHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSelectWeapon: (id: WeaponId) => void;
}

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PlayingHud: React.FC<PlayingHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onSelectWeapon,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const ghostHpRef = useRef<number>(hud.hp);
  const prevHpRef = useRef<number>(hud.hp);

  // Delayed trailing damage ghost bar
  if (hud.hp > ghostHpRef.current) {
    ghostHpRef.current = hud.hp;
  } else if (hud.hp < prevHpRef.current) {
    // Keep ghost lagging smoothly when taking damage
  }
  prevHpRef.current = hud.hp;

  useEffect(() => {
    if (ghostHpRef.current > hud.hp) {
      const id = window.setTimeout(() => {
        ghostHpRef.current = Math.max(hud.hp, ghostHpRef.current - 6);
      }, 90);
      return () => window.clearTimeout(id);
    }
  }, [hud.hp]);

  // Draw live top-down architectural mall minimap
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(12, 16, 22, 0.9)';
    ctx.fillRect(0, 0, size, size);

    const mapW = MALL_BOUNDS.maxX - MALL_BOUNDS.minX;
    const mapD = MALL_BOUNDS.maxZ - MALL_BOUNDS.minZ;
    const pad = 8;
    const scale = Math.min((size - pad * 2) / mapW, (size - pad * 2) / mapD);
    const ox = size * 0.5;
    const oy = size * 0.5;

    const toMapX = (wx: number) => ox + wx * scale;
    const toMapY = (wz: number) => oy + wz * scale;

    // Draw architectural walls, pillars, and cover
    for (const b of LEVEL_BOXES) {
      if (!b.collidable || b.role === 'skylight_frame') continue;
      if (b.role === 'mezzanine') {
        ctx.fillStyle = 'rgba(71, 85, 105, 0.25)';
      } else if (b.role === 'accent_cover') {
        ctx.fillStyle = 'rgba(234, 108, 30, 0.72)';
      } else if (b.role === 'railing') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      }
      const x = toMapX(b.x - b.w * 0.5);
      const y = toMapY(b.z - b.d * 0.5);
      ctx.fillRect(x, y, Math.max(1.5, b.w * scale), Math.max(1.5, b.d * scale));
    }

    // Enemy blips
    for (const e of hud.enemyBlips) {
      ctx.fillStyle =
        e.archetype === 'rusher' ? '#ef4444' : e.archetype === 'sentinel' ? '#38bdf8' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(toMapX(e.x), toMapY(e.z), 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron
    const px = toMapX(hud.playerX);
    const py = toMapY(hud.playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.6, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-3.6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.enemyBlips]);

  const activeSpec = WEAPON_SPECS[hud.activeWeapon];
  const activeRuntime = hud.weapons[hud.activeWeapon];
  const lowHp = hud.hp <= 30;
  const vignetteAlpha = Math.max(hud.damageFlash * 0.5, lowHp ? 0.25 : 0);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Peripheral Damage / Low-HP Vignette */}
      {vignetteAlpha > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 95px rgba(220, 38, 38, ${vignetteAlpha.toFixed(2)})`,
          }}
        />
      )}

      {/* Exact Center Crosshair & Hitmarkers */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        <svg width="48" height="48" viewBox="0 0 48 48">
          {/* Dark outer silhouette for visibility over bright terrazzo */}
          <circle cx="24" cy="24" r="2.6" fill="#0f172a" />
          <line x1="24" y1="9" x2="24" y2="18" stroke="#0f172a" strokeWidth="3.6" strokeLinecap="square" />
          <line x1="24" y1="30" x2="24" y2="39" stroke="#0f172a" strokeWidth="3.6" strokeLinecap="square" />
          <line x1="9" y1="24" x2="18" y2="24" stroke="#0f172a" strokeWidth="3.6" strokeLinecap="square" />
          <line x1="30" y1="24" x2="39" y2="24" stroke="#0f172a" strokeWidth="3.6" strokeLinecap="square" />

          <circle cx="24" cy="24" r="1.5" fill="#f8fafc" />
          <line x1="24" y1="10" x2="24" y2="17" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="square" />
          <line x1="24" y1="31" x2="24" y2="38" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="square" />
          <line x1="10" y1="24" x2="17" y2="24" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="square" />
          <line x1="31" y1="24" x2="38" y2="24" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="square" />

          {/* Hitmarker X */}
          {hud.hitMarkerKind !== 'none' && (
            <g
              stroke={
                hud.hitMarkerKind === 'head'
                  ? '#facc15'
                  : hud.hitMarkerKind === 'kill'
                    ? '#ef4444'
                    : '#ffffff'
              }
              strokeWidth="2.2"
            >
              <line x1="15" y1="15" x2="20" y2="20" />
              <line x1="33" y1="15" x2="28" y2="20" />
              <line x1="15" y1="33" x2="20" y2="28" />
              <line x1="33" y1="33" x2="28" y2="28" />
            </g>
          )}

          {/* Reload Progress Ring */}
          {hud.isReloading && (
            <circle
              cx="24"
              cy="24"
              r="18"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.2"
              strokeDasharray={113.1}
              strokeDashoffset={113.1 * (1 - hud.reloadProgress)}
              transform="rotate(-90 24 24)"
            />
          )}
        </svg>
        {hud.isReloading && (
          <div className="text-[10px] font-mono tracking-[0.2em] text-amber-400 text-center -mt-1">
            RELOADING
          </div>
        )}
      </div>

      {/* Wave / Sector Banner (Brief top-center notification) */}
      {hud.waveBannerText && (
        <div className="fixed top-20 sm:top-6 left-1/2 -translate-x-1/2 px-4 sm:px-5 py-1.5 sm:py-2 bg-[rgba(15,20,27,0.88)] border-l-4 border-amber-500 whitespace-nowrap">
          <div className="text-[11px] sm:text-xs font-mono font-bold tracking-[0.18em] sm:tracking-[0.22em] text-amber-400 uppercase">
            {hud.waveBannerText}
          </div>
        </div>
      )}

      {/* TOP-LEFT CLUSTER: Minimap + Wave / Hostiles / Score */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 flex items-start gap-3">
        <div className="hidden sm:block p-1 bg-[rgba(15,20,27,0.86)] border border-slate-700/80 shadow-md">
          <canvas
            ref={minimapRef}
            width={116}
            height={116}
            className="block w-[116px] h-[116px]"
          />
          <div className="mt-1 px-1 text-[10px] font-mono tracking-[0.12em] text-slate-300 truncate max-w-[116px]">
            {hud.zoneName}
          </div>
        </div>

        <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 bg-[rgba(15,20,27,0.86)] border-l-2 border-amber-500 flex flex-col gap-1 sm:gap-1.5 shadow-md">
          <div className="flex items-baseline gap-3 sm:gap-4">
            <div>
              <div className="text-[9px] sm:text-[10px] font-mono tracking-[0.16em] text-slate-400 uppercase">WAVE</div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-50 tabular-nums leading-none">
                {hud.wave}
                <span className="text-xs font-mono text-slate-400">/{hud.maxWaves}</span>
              </div>
            </div>
            <div>
              <div className="text-[9px] sm:text-[10px] font-mono tracking-[0.16em] text-slate-400 uppercase">HOSTILES</div>
              <div className="text-lg sm:text-xl font-extrabold text-amber-400 tabular-nums leading-none">
                {hud.enemiesRemaining}
              </div>
            </div>
            <div>
              <div className="text-[9px] sm:text-[10px] font-mono tracking-[0.16em] text-slate-400 uppercase">SCORE</div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-50 tabular-nums leading-none">
                {hud.score}
              </div>
            </div>
          </div>
          <div className="text-[10px] font-mono tracking-[0.12em] text-slate-400 tabular-nums">
            {formatClock(hud.elapsedSec)} · {hud.kills} KILLS
          </div>
        </div>
      </div>

      {/* TOP-RIGHT CLUSTER: Compact Square Icon Utility Buttons */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        {!hud.pointerLocked && (
          <div className="hidden sm:block px-2.5 py-1.5 bg-[rgba(15,20,27,0.82)] text-[10px] font-mono tracking-[0.14em] text-slate-300 uppercase">
            CLICK VIEWPORT TO LOCK AIM
          </div>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute audio [M]' : 'Mute audio [M]'}
          title={muted ? 'Unmute [M]' : 'Mute [M]'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-9 h-9 bg-[rgba(15,20,27,0.86)] hover:bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            {muted ? (
              <path d="M22 9l-6 6M16 9l6 6" />
            ) : (
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
            )}
          </svg>
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Restart run [R]"
          title="Restart"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="w-9 h-9 bg-[rgba(15,20,27,0.86)] hover:bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause game [P]"
          title="Pause [P / Esc]"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-9 h-9 bg-[rgba(15,20,27,0.86)] hover:bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" />
            <rect x="14" y="5" width="4" height="14" />
          </svg>
        </button>
      </div>

      {/* BOTTOM-LEFT CLUSTER: Vitality & Stamina */}
      <div className="fixed bottom-4 left-3 sm:left-4 px-3 py-2.5 sm:px-4 sm:py-3 bg-[rgba(15,20,27,0.88)] border-l-4 border-amber-500 min-w-[152px] sm:min-w-[220px] shadow-md">
        <div className="flex items-end justify-between gap-4 mb-1.5">
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-amber-400" fill="none">
              <rect x="3" y="3" width="18" height="18" stroke="#0f172a" strokeWidth="2" fill="currentColor" />
              <path d="M12 7v10M7 12h10" stroke="#0f172a" strokeWidth="2.8" />
            </svg>
            <span className="text-[11px] font-mono tracking-[0.2em] text-slate-400 uppercase">HP</span>
          </div>
          <div
            className={`text-3xl font-black tabular-nums leading-none ${
              lowHp ? 'text-red-400' : 'text-slate-50'
            }`}
          >
            {hud.hp}
          </div>
        </div>

        {/* Continuous HP Bar with Trailing Damage Ghost */}
        <div className="relative h-2.5 bg-slate-800 overflow-hidden mb-2">
          <div
            className="absolute inset-y-0 left-0 bg-amber-300/60 transition-all duration-200"
            style={{ width: `${Math.max(0, Math.min(100, (ghostHpRef.current / hud.maxHp) * 100))}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-75 ${
              lowHp ? 'bg-red-500' : 'bg-emerald-400'
            }`}
            style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
          />
        </div>

        {/* Stamina & Stance Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 h-1 bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-75"
              style={{ width: `${hud.stamina}%` }}
            />
          </div>
          <span className="text-[10px] font-mono tracking-[0.14em] text-slate-400 uppercase">
            {hud.crouching ? 'CROUCH' : hud.sprinting ? 'SPRINT' : 'READY'}
          </span>
        </div>
      </div>

      {/* BOTTOM-RIGHT CLUSTER: Active Weapon & Selector Strip */}
      <div className="fixed bottom-4 right-3 sm:right-4 flex flex-col items-end gap-2">
        {/* Compact Weapon Selector Strip */}
        <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
          {WEAPON_ORDER.map((wid) => {
            const spec = WEAPON_SPECS[wid];
            const st = hud.weapons[wid];
            const active = hud.activeWeapon === wid;
            return (
              <button
                key={wid}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectWeapon(wid);
                }}
                className={`px-2 py-1 sm:px-2.5 sm:py-1.5 text-left border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[rgba(24,30,40,0.95)] border-amber-500 text-slate-50'
                    : 'bg-[rgba(15,20,27,0.78)] border-slate-700/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-[10px] font-mono tracking-[0.12em]">
                  <span className={active ? 'text-amber-400 font-bold' : ''}>
                    [{spec.key}]<span className="hidden sm:inline"> {spec.name.split(' ')[0]}</span>
                  </span>
                  <span className="tabular-nums">{st.mag}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Hero Ammo Readout */}
        <div className="px-3 py-2.5 sm:px-4 sm:py-3 bg-[rgba(15,20,27,0.88)] border-r-4 border-amber-500 min-w-[164px] sm:min-w-[235px] text-right shadow-md">
          <div className="text-[11px] font-mono tracking-[0.16em] text-amber-400 uppercase">
            {activeSpec.name}
          </div>
          <div className="text-[10px] font-mono tracking-[0.12em] text-slate-400 mb-1">
            {activeSpec.role}
          </div>
          <div className="flex items-baseline justify-end gap-2">
            <span
              className={`text-3xl font-black tabular-nums leading-none ${
                activeRuntime.mag === 0 ? 'text-red-400' : 'text-slate-50'
              }`}
            >
              {activeRuntime.mag}
            </span>
            <span className="text-sm font-mono text-slate-400 tabular-nums">/ {activeRuntime.reserve}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
