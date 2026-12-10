import React from 'react';
import {
  Search,
  Crown,
  Volume2,
  VolumeX,
  GalleryHorizontalEnd,
  RotateCcw,
  Sparkles,
  Diamond,
  Users,
} from 'lucide-react';
import { Language } from '../types/game';
import { formatCompact } from '../lib/format';

interface TwitchNavbarProps {
  lang: Language;
  setLang: (l: Language) => void;
  muted: boolean;
  onToggleMute: () => void;
  bits: number;
  subs: number;
  maxUnlockedDay: number;
  vipMode: boolean;
  onOpenGallery: () => void;
  onResetSave: () => void;
}

export const TwitchNavbar: React.FC<TwitchNavbarProps> = ({
  lang,
  setLang,
  muted,
  onToggleMute,
  bits,
  subs,
  maxUnlockedDay,
  vipMode,
  onOpenGallery,
  onResetSave,
}) => {
  return (
    <header
      className={`h-12 px-3 flex items-center justify-between border-b select-none z-30 transition-colors duration-500 ${
        vipMode
          ? 'bg-[#150b16] border-[#ff2a7a]/40 shadow-[0_0_20px_rgba(255,42,122,0.18)]'
          : 'bg-[#18181b] border-[#2f2f35]'
      }`}
    >
      {/* Left: Authentic Twitch Logo + Browse */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 cursor-pointer group">
          <div
            className={`w-7 h-7 rounded flex items-center justify-center font-black text-white shadow transition-transform group-hover:scale-105 ${
              vipMode ? 'bg-gradient-to-br from-[#ff2a7a] to-[#9147ff]' : 'bg-[#9147ff]'
            }`}
          >
            <svg viewBox="0 0 24 28" className="w-4 h-4 fill-current">
              <path d="M2.149 0L.537 4.119v19.63h6.72V28l4.123-4.25h3.29L22.463 16V0H2.149zm18.24 14.95l-3.29 3.388h-3.95l-2.885 2.976v-2.976H4.985V2.12h15.404v12.83zM15.46 5.95h-2.06v6.35h2.06V5.95zm-5.67 0H7.73v6.35h2.06V5.95z" />
            </svg>
          </div>
          <span className="font-bold tracking-tight text-sm sm:text-base flex items-center gap-1.5">
            {vipMode ? (
              <span className="bg-gradient-to-r from-[#ff4a8d] to-[#bf94ff] bg-clip-text text-transparent font-extrabold">
                TWITCH • AFTER DARK 18+
              </span>
            ) : (
              <span>twitch</span>
            )}
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-4 text-sm font-semibold text-[#efeff1]">
          <span className="text-[#bf94ff] border-b-2 border-[#9147ff] py-3">
            {lang === 'ru' ? 'Просмотр' : 'Browse'}
          </span>
          <button
            onClick={onOpenGallery}
            className="flex items-center gap-1.5 text-[#adadb8] hover:text-white transition-colors px-2 py-1 rounded hover:bg-[#26262c]"
          >
            <GalleryHorizontalEnd className="w-4 h-4 text-[#ff388c]" />
            <span>
              {lang === 'ru' ? `Архив поз (${maxUnlockedDay}/10)` : `Pose Archive (${maxUnlockedDay}/10)`}
            </span>
          </button>
        </nav>
      </div>

      {/* Center: Fake Twitch Search */}
      <div className="hidden lg:flex items-center w-80">
        <div className="flex w-full">
          <input
            readOnly
            value="alisha_fox"
            className="w-full bg-[#0e0e10] border border-[#3d3d44] rounded-l-md px-3 py-1 text-xs text-[#efeff1] focus:outline-none"
          />
          <div className="bg-[#2f2f35] px-2.5 flex items-center justify-center rounded-r-md text-[#efeff1]">
            <Search className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>

      {/* Right: Balances, Gallery (mobile), Sound, Language */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Bits Currency Pill */}
        <div className="flex items-center gap-1.5 bg-[#0e0e10] border border-[#3a3a42] px-2.5 py-1 rounded-full text-xs font-bold">
          <Diamond className="w-3.5 h-3.5 text-[#bf94ff] fill-[#bf94ff]" />
          <span className="text-white tabular-nums">{formatCompact(bits)}</span>
          <span className="text-[#adadb8] hidden sm:inline">{lang === 'ru' ? 'Битс' : 'Bits'}</span>
        </div>

        {/* Subscribers Pill */}
        <div className="flex items-center gap-1.5 bg-[#0e0e10] border border-[#9147ff]/50 px-2.5 py-1 rounded-full text-xs font-bold">
          <Crown className="w-3.5 h-3.5 text-[#ff9f0a] fill-[#ff9f0a]" />
          <span className="text-[#ffcf70] tabular-nums">{formatCompact(subs)}</span>
          <span className="text-[#adadb8] hidden sm:inline">{lang === 'ru' ? 'Сабов' : 'Subs'}</span>
        </div>

        <button
          onClick={onOpenGallery}
          title={lang === 'ru' ? 'Галерея дней 1-10' : 'Days 1-10 Gallery'}
          className="md:hidden p-1.5 rounded bg-[#26262c] hover:bg-[#32323a] text-[#ff388c]"
        >
          <Sparkles className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleMute}
          title={muted ? 'Unmute' : 'Mute'}
          className={`p-1.5 rounded transition-colors ${
            muted ? 'bg-red-500/20 text-red-400' : 'bg-[#26262c] hover:bg-[#32323a] text-[#efeff1]'
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
          className="px-2 py-1 rounded bg-[#26262c] hover:bg-[#32323a] text-xs font-bold uppercase tracking-wider"
        >
          {lang}
        </button>

        <button
          onClick={onResetSave}
          title={lang === 'ru' ? 'Сбросить прогресс' : 'Reset Save'}
          className="p-1.5 rounded bg-[#26262c] hover:bg-red-600/40 text-[#adadb8] hover:text-white transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
