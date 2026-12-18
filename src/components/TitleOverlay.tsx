import React from 'react';

interface TitleOverlayProps {
  bestScore: number;
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ bestScore, onStart }) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(12, 16, 22, 0.88) 0%, rgba(12, 16, 22, 0.56) 42%, rgba(12, 16, 22, 0.12) 100%)',
      }}
    >
      {/* Top Safe Margin Spacer */}
      <div className="px-8 pt-7 sm:px-12 sm:pt-10 flex items-center justify-between">
        <div className="text-xs font-mono tracking-[0.22em] uppercase text-slate-400">
          LEVEL BLOCKOUT // SECTOR 04
        </div>
        {bestScore > 0 && (
          <div className="text-xs font-mono tracking-[0.18em] uppercase text-amber-400 tabular-nums">
            BEST {bestScore}
          </div>
        )}
      </div>

      {/* Left-Third Focal Title Lockup & Start CTA */}
      <div className="px-8 sm:px-12 max-w-xl my-auto">
        <svg
          viewBox="0 0 460 132"
          className="w-full max-w-[440px] h-auto mb-5"
          role="img"
          aria-label="ATRIUM 04 Mall Greybox FPS"
        >
          {/* Architectural Grid Frame */}
          <rect
            x="2"
            y="8"
            width="456"
            height="116"
            fill="rgba(15, 20, 27, 0.72)"
            stroke="#334155"
            strokeWidth="2"
          />
          <rect x="2" y="8" width="10" height="116" fill="#f59e0b" />
          {/* Crosshair Emblem */}
          <circle cx="52" cy="66" r="24" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
          <line x1="52" y1="34" x2="52" y2="50" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="52" y1="82" x2="52" y2="98" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="20" y1="66" x2="36" y2="66" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="68" y1="66" x2="84" y2="66" stroke="#f8fafc" strokeWidth="2.5" />
          <circle cx="52" cy="66" r="4" fill="#f59e0b" />

          {/* Stencil Display Lockup */}
          <text
            x="98"
            y="66"
            fill="#f8fafc"
            fontSize="44"
            fontWeight="800"
            letterSpacing="4"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            ATRIUM // 04
          </text>
          <text
            x="100"
            y="98"
            fill="#cbd5e1"
            fontSize="14"
            fontWeight="600"
            letterSpacing="5.5"
            fontFamily="ui-monospace, monospace"
          >
            MALL GREYBOX TACTICAL FPS
          </text>
        </svg>

        <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-7 max-w-md">
          Clear five escalating waves across the central skylight court, dual escalator mezzanines,
          and storefront flanking lanes.
        </p>

        <div className="flex items-center gap-4 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-8 py-3.5 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-extrabold text-sm tracking-[0.2em] uppercase transition-colors cursor-pointer shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            DEPLOY [ENTER]
          </button>
        </div>
      </div>

      {/* Bottom Control Hint Strip */}
      <div className="px-8 pb-6 sm:px-12 sm:pb-8">
        <p className="text-xs font-mono tracking-[0.12em] text-slate-300/90 uppercase">
          WASD Move · Shift Sprint · C Crouch · Space Jump · Click / F Fire · 1–3 Weapons · R Reload · Esc Pause
        </p>
      </div>
    </div>
  );
};
