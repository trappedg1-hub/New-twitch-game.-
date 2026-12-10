import React, { useEffect, useRef, useState } from 'react';
import { Gift, MessageSquare, Send, Sparkles, Zap } from 'lucide-react';
import { ChatMessage, Language, TeaseAction } from '../types/game';
import { formatCompact } from '../lib/format';

interface TwitchChatProps {
  lang: Language;
  messages: ChatMessage[];
  teaseActions: TeaseAction[];
  cooldowns: Record<string, number>;
  currentDay: number;
  bits: number;
  vipMode: boolean;
  onUseTease: (action: TeaseAction) => void;
  onSendUserMessage: (text: string) => void;
  onGiftSubPack: (count: number) => void;
  giftSubCost: number;
}

const EMOTE_MAP: Record<string, string> = {
  BOOBA: '/assets/emotes/booba.png',
  SHY: '/assets/emotes/shy.png',
  HYPE: '/assets/emotes/hype.png',
  LOVE: '/assets/emotes/love.png',
  RICH: '/assets/emotes/rich.png',
};

function renderMessageWithEmotes(text: string) {
  const parts = text.split(/\b(BOOBA|SHY|HYPE|LOVE|RICH)\b/g);
  return parts.map((part, i) => {
    if (EMOTE_MAP[part]) {
      return (
        <img
          key={i}
          src={EMOTE_MAP[part]}
          alt={part}
          title={part}
          className="inline-block w-6 h-6 mx-0.5 -my-1 align-middle object-contain"
        />
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const TwitchChat: React.FC<TwitchChatProps> = ({
  lang,
  messages,
  teaseActions,
  cooldowns,
  currentDay,
  bits,
  vipMode,
  onUseTease,
  onSendUserMessage,
  onGiftSubPack,
  giftSubCost,
}) => {
  const [inputVal, setInputVal] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputVal.trim();
    if (!trimmed) return;
    onSendUserMessage(trimmed);
    setInputVal('');
  };

  const availableTeases = teaseActions.filter((a) => a.minDay <= currentDay);

  return (
    <aside
      className={`w-full lg:w-[340px] xl:w-[365px] shrink-0 flex flex-col border-l h-full select-none ${
        vipMode ? 'bg-[#140d17] border-[#ff2a7a]/30' : 'bg-[#18181b] border-[#2f2f35]'
      }`}
    >
      {/* Chat Header */}
      <div className="h-10 px-3 border-b border-[#2f2f35] flex items-center justify-between shrink-0">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#efeff1] flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-[#bf94ff]" />
          {lang === 'ru' ? 'Чат трансляции' : 'Stream Chat'}
        </span>
        <button
          onClick={() => onGiftSubPack(5)}
          disabled={bits < giftSubCost * 5}
          className={`text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
            bits >= giftSubCost * 5
              ? 'bg-gradient-to-r from-[#9147ff] to-[#ff388c] text-white hover:opacity-90'
              : 'bg-[#26262c] text-[#787882] cursor-not-allowed'
          }`}
        >
          <Gift className="w-3 h-3" />
          <span>x5 Сабок ({formatCompact(giftSubCost * 5)})</span>
        </button>
      </div>

      {/* Live Messages Feed */}
      <div
        ref={listRef}
        className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 text-[13px] leading-snug min-h-[160px]"
      >
        {messages.map((m) => {
          if (m.isDonation) {
            return (
              <div
                key={m.id}
                className="bg-gradient-to-r from-[#9147ff]/25 to-[#ff388c]/20 border-l-4 border-[#ff9f0a] rounded px-2.5 py-1.5 my-1"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-[#ffcf70]">
                  <span>💎 {m.username}</span>
                  <span>+{formatCompact(m.donationAmount || 0)} Bits</span>
                </div>
                <p className="text-xs text-white mt-0.5">{renderMessageWithEmotes(m.text)}</p>
              </div>
            );
          }

          if (m.isSubEvent) {
            return (
              <div
                key={m.id}
                className="bg-[#9147ff]/20 border border-[#9147ff]/50 rounded px-2.5 py-1 text-xs font-semibold text-[#dfd1ff]"
              >
                🎉 <span className="font-extrabold text-white">{m.username}</span> {m.text}
              </div>
            );
          }

          return (
            <div key={m.id} className="break-words hover:bg-white/[0.03] px-1 py-0.5 rounded">
              {m.badges.includes('mod') && (
                <span className="inline-block bg-[#00ad03] text-white text-[9px] font-black px-1 rounded mr-1 align-middle">
                  MOD
                </span>
              )}
              {m.badges.includes('vip') && (
                <span className="inline-block bg-[#e005b9] text-white text-[9px] font-black px-1 rounded mr-1 align-middle">
                  VIP
                </span>
              )}
              {m.badges.includes('whale') && (
                <span className="inline-block bg-[#ff9f0a] text-black text-[9px] font-black px-1 rounded mr-1 align-middle">
                  👑 TOP
                </span>
              )}
              {m.badges.includes('player') && (
                <span className="inline-block bg-[#ff2a7a] text-white text-[9px] font-black px-1 rounded mr-1 align-middle">
                  YOU
                </span>
              )}
              <span className="font-bold mr-1.5" style={{ color: m.color }}>
                {m.username}:
              </span>
              <span className="text-[#efeff1]">{renderMessageWithEmotes(m.text)}</span>
            </div>
          );
        })}
      </div>

      {/* Tease & Provoke Streamer Panel (Core Gameplay Mechanic!) */}
      <div className="border-t border-[#2f2f35] bg-[#121216] p-2.5 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between text-[11px] font-extrabold text-[#ff85b8] uppercase tracking-wider">
          <span className="flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-[#ff388c]" />
            {lang === 'ru' ? 'Подначить стримершу' : 'Tease & Dare Her'}
          </span>
          <span className="text-[10px] text-[#adadb8] font-normal">
            {lang === 'ru' ? '+Раскрепощение & Сабы' : '+Boldness & Subs'}
          </span>
        </div>

        <div className="space-y-1.5 max-h-[168px] overflow-y-auto pr-0.5">
          {availableTeases.map((act) => {
            const cd = cooldowns[act.id] || 0;
            const canAfford = bits >= act.costBits && cd <= 0;
            return (
              <button
                key={act.id}
                onClick={() => onUseTease(act)}
                disabled={!canAfford}
                className={`w-full text-left px-2.5 py-1.5 rounded-md border text-xs transition-all flex items-center justify-between gap-2 ${
                  canAfford
                    ? 'bg-[#1f1f26] hover:bg-[#2a2338] border-[#9147ff]/50 hover:border-[#ff388c] text-white'
                    : 'bg-[#16161a] border-[#26262c] text-[#6d6d78] cursor-not-allowed'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate flex items-center gap-1">
                    <span>{act.icon}</span>
                    <span className="truncate">{act.label[lang]}</span>
                  </div>
                  <div className="text-[10px] text-[#ff85b8] font-semibold">
                    +{act.corruptionGain}% 🔥 • +{act.subsBonus} Subs
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {cd > 0 ? (
                    <span className="text-[11px] font-mono text-[#ff9f0a] font-bold">
                      {cd.toFixed(0)}s
                    </span>
                  ) : (
                    <span className="bg-[#9147ff]/25 text-[#d4b8ff] px-2 py-0.5 rounded font-extrabold text-[11px] flex items-center gap-0.5">
                      <Zap className="w-3 h-3 fill-current" />
                      {formatCompact(act.costBits)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Input Box + Quick Emote Bar */}
      <form onSubmit={handleSend} className="p-2.5 border-t border-[#2f2f35] bg-[#18181b] shrink-0">
        <div className="flex items-center gap-1 mb-1.5 flex-wrap">
          {(['BOOBA', 'SHY', 'HYPE', 'LOVE', 'RICH'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onSendUserMessage(`${code} ${code} 🔥`)}
              className="flex items-center gap-1 bg-[#26262c] hover:bg-[#33333d] px-1.5 py-0.5 rounded text-[10px] font-bold text-[#efeff1] transition-colors"
            >
              <img src={EMOTE_MAP[code]} alt={code} className="w-4 h-4 object-contain" />
              <span>{code}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder={lang === 'ru' ? 'Написать в чат...' : 'Send a message...'}
            className="flex-1 bg-[#0e0e10] border border-[#3a3a44] focus:border-[#9147ff] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none"
          />
          <button
            type="submit"
            className="bg-[#9147ff] hover:bg-[#772ce8] text-white px-3 py-1.5 rounded text-xs font-bold flex items-center justify-center transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
};
