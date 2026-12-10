import React, { useState } from 'react';
import { Lock, Play, Sparkles, X } from 'lucide-react';
import { DAY_STAGES } from '../data/gameContent';
import { DayStage, Language } from '../types/game';

interface PoseGalleryModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  maxUnlockedDay: number;
  currentDay: number;
  onSelectDay: (day: number) => void;
}

export const PoseGalleryModal: React.FC<PoseGalleryModalProps> = ({
  open,
  onClose,
  lang,
  maxUnlockedDay,
  currentDay,
  onSelectDay,
}) => {
  const [modalTab, setModalTab] = useState<'poses' | 'assets'>('poses');

  if (!open) return null;

  const ROOM_ITEMS = [
    {
      img: '/assets/rooms/room_tier1_cis.webp',
      title: lang === 'ru' ? 'Комната Ур. 1: СНГ Хрущёвка' : 'Room Tier 1: CIS Bedroom',
      desc: lang === 'ru' ? 'Бабушкин ковёр, старый шкаф, чугунная батарея' : 'Vintage wallpaper, wall rug, radiator',
      unlock: 1,
    },
    {
      img: '/assets/rooms/room_tier2_rgb.webp',
      title: lang === 'ru' ? 'Комната Ур. 2: Неон + Гирлянды' : 'Room Tier 2: RGB Stream Setup',
      desc: lang === 'ru' ? 'Розово-бирюзовый LED-свет, неоновое сердце' : 'Pink/cyan LED strips & fairy lights',
      unlock: 5,
    },
    {
      img: '/assets/rooms/room_tier3_vip.webp',
      title: lang === 'ru' ? 'Комната Ур. 3: After Dark Студия' : 'Room Tier 3: After Dark Studio',
      desc: lang === 'ru' ? 'RTX-ПК, StreamDeck, неоновый зайка' : 'Custom RGB PC rig & moody magenta glow',
      unlock: 7,
    },
    {
      img: '/assets/rooms/room_tier4_bed.webp',
      title: lang === 'ru' ? 'Комната Ур. 4: Шёлковая VIP-кровать' : 'Room Tier 4: Silk VIP Bed',
      desc: lang === 'ru' ? 'Атласные подушки у ковра с гирляндами' : 'Crimson satin pillows & private cam angle',
      unlock: 9,
    },
  ];

  const FURNITURE_ITEMS = [
    {
      img: '/assets/furniture/chair_old_office.webp',
      title: lang === 'ru' ? 'Потёртый офисный стул' : 'Worn Office Chair',
      unlock: 1,
    },
    {
      img: '/assets/furniture/chair_pink_gamer.webp',
      title: lang === 'ru' ? 'Розовое кресло с ушками' : 'Pink Neko Gaming Chair',
      unlock: 5,
    },
    {
      img: '/assets/furniture/pool_hottub.webp',
      title: lang === 'ru' ? 'Надувной Hot-Tub бассейн' : 'Twitch Hot-Tub Pool',
      unlock: 6,
    },
    {
      img: '/assets/furniture/desk_asmr_rig.webp',
      title: lang === 'ru' ? 'ASMR-микрофон + StreamDeck' : 'ASMR Boom Mic + StreamDeck',
      unlock: 4,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#18181b] border border-[#3a3a44] rounded-xl max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-[#2f2f35] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#ff388c]" />
            <div className="flex items-center gap-1 bg-[#0e0e10] p-1 rounded-lg">
              <button
                onClick={() => setModalTab('poses')}
                className={`px-3 py-1 rounded text-xs font-extrabold transition-colors ${
                  modalTab === 'poses' ? 'bg-[#9147ff] text-white' : 'text-[#adadb8] hover:text-white'
                }`}
              >
                {lang === 'ru' ? `Позы Дней 1–10 (${maxUnlockedDay}/10)` : `Poses (${maxUnlockedDay}/10)`}
              </button>
              <button
                onClick={() => setModalTab('assets')}
                className={`px-3 py-1 rounded text-xs font-extrabold transition-colors ${
                  modalTab === 'assets' ? 'bg-[#ff388c] text-white' : 'text-[#adadb8] hover:text-white'
                }`}
              >
                {lang === 'ru' ? '🪑 Комнаты, Стулья & Эмоуты' : '🪑 Rooms, Chairs & Emotes'}
              </button>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#26262c] hover:bg-[#34343e] text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {modalTab === 'assets' ? (
          <div className="p-4 overflow-y-auto space-y-5">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#bf94ff] mb-2.5">
                {lang === 'ru' ? 'Этап 1: Чистые фоны комнат (4 тира)' : 'Stage 1: Room Background Plates'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {ROOM_ITEMS.map((r, idx) => (
                  <div key={idx} className="bg-[#1f1f24] border border-[#32323c] rounded-lg overflow-hidden">
                    <img src={r.img} alt={r.title} className="w-full aspect-video object-cover" />
                    <div className="p-2.5">
                      <div className="text-xs font-bold text-white">{r.title}</div>
                      <div className="text-[11px] text-[#adadb8] mt-0.5">{r.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#ff85b8] mb-2.5">
                {lang === 'ru' ? 'Этап 2: Стулья, Бассейн и Стрим-оборудование (Прозрачный слой)' : 'Stage 2: Chairs & Stream Rig Sprites'}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {FURNITURE_ITEMS.map((f, idx) => (
                  <div key={idx} className="bg-[#121216] border border-[#32323c] rounded-lg p-3 flex flex-col items-center">
                    <img src={f.img} alt={f.title} className="h-28 object-contain drop-shadow-[0_4px_12px_rgba(145,71,255,0.35)]" />
                    <div className="text-xs font-bold text-white text-center mt-2">{f.title}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#ffcf70] mb-2.5">
                {lang === 'ru' ? 'Этап 4: Набор кастомных Twitch-смайликов Алиши' : 'Stage 4: Custom Channel Sub Emotes'}
              </h3>
              <div className="flex flex-wrap gap-3">
                {(['booba', 'shy', 'hype', 'love', 'rich'] as const).map((code) => (
                  <div key={code} className="bg-[#1f1f24] border border-[#32323c] rounded-lg px-4 py-2.5 flex items-center gap-2.5">
                    <img src={`/assets/emotes/${code}.png`} alt={code} className="w-10 h-10 object-contain" />
                    <span className="text-xs font-black uppercase text-white">{code}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
        <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DAY_STAGES.map((s) => {
            const unlocked = s.day <= maxUnlockedDay;
            const active = s.day === currentDay;

            return (
              <div
                key={s.day}
                className={`rounded-lg overflow-hidden border transition-all flex flex-col ${
                  active
                    ? 'border-[#ff388c] ring-2 ring-[#ff388c]/50 bg-[#201926]'
                    : unlocked
                    ? 'border-[#383842] bg-[#1f1f24]'
                    : 'border-[#25252c] bg-[#121216] opacity-70'
                }`}
              >
                <div className="relative aspect-video bg-black overflow-hidden">
                  {unlocked ? (
                    <img
                      src={s.image}
                      alt={`Day ${s.day}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#777784]">
                      <Lock className="w-8 h-8" />
                      <span className="text-xs font-bold">
                        {lang === 'ru' ? `День ${s.day} закрыт` : `Day ${s.day} Locked`}
                      </span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 bg-black/80 text-white text-[10px] font-black px-2 py-0.5 rounded">
                    {lang === 'ru' ? `ДЕНЬ ${s.day}` : `DAY ${s.day}`}
                  </span>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#ff85b8]">{s.moodBadge[lang]}</div>
                    <p className="text-xs text-[#efeff1] line-clamp-2 mt-0.5">
                      {unlocked
                        ? s.streamTitle[lang]
                        : lang === 'ru'
                        ? `Набери ${s.subGoalTargetSubs} сабов на предыдущем стриме`
                        : `Reach previous Sub-Goal to unlock`}
                    </p>
                  </div>

                  {unlocked && (
                    <button
                      onClick={() => {
                        onSelectDay(s.day);
                        onClose();
                      }}
                      className={`w-full py-1.5 rounded text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                        active
                          ? 'bg-[#ff388c] text-white'
                          : 'bg-[#9147ff] hover:bg-[#772ce8] text-white'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {active
                          ? lang === 'ru'
                            ? 'Сейчас в эфире'
                            : 'Currently Live'
                          : lang === 'ru'
                          ? 'Включить эту сцену'
                          : 'Switch to Scene'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </div>
  );
};

interface UnlockCelebrationModalProps {
  stage: DayStage | null;
  lang: Language;
  onClose: () => void;
}

export const UnlockCelebrationModal: React.FC<UnlockCelebrationModalProps> = ({
  stage,
  lang,
  onClose,
}) => {
  if (!stage) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-gradient-to-b from-[#23152c] to-[#141118] border-2 border-[#ff388c] rounded-2xl max-w-xl w-full overflow-hidden shadow-[0_0_60px_rgba(255,56,140,0.5)]"
      >
        <div className="relative aspect-video bg-black">
          <img src={stage.image} alt={`Day ${stage.day}`} className="w-full h-full object-cover" />
          <div className="absolute top-3 left-3 bg-gradient-to-r from-[#ff2a7a] to-[#ff9f0a] text-white text-xs font-black px-3 py-1 rounded-full shadow">
            {lang === 'ru'
              ? `🎉 САБ-ГОЛ ВЫПОЛНЕН! ДЕНЬ ${stage.day}`
              : `🎉 SUB-GOAL UNLOCKED! DAY ${stage.day}`}
          </div>
        </div>

        <div className="p-5 text-center space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#ff85b8]">
            {stage.moodBadge[lang]}
          </div>
          <p className="text-sm sm:text-base font-bold text-white italic leading-relaxed">
            «{stage.streamerIntro[lang]}»
          </p>
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#9147ff] via-[#ff2a7a] to-[#ff9f0a] text-white font-black text-sm uppercase tracking-wider shadow-lg hover:opacity-95 transition-opacity"
          >
            {lang === 'ru' ? 'Смотреть стрим дальше 🔥' : 'Continue Watching 🔥'}
          </button>
        </div>
      </div>
    </div>
  );
};
