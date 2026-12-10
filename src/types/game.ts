export type Language = 'ru' | 'en';

export interface LocalizedText {
  ru: string;
  en: string;
}

export interface HitZone {
  id: 'head' | 'chest' | 'hips';
  label: LocalizedText;
  bounds: { top: number; left: number; width: number; height: number }; // % 0..100
  critBonus: number;
  corruptionGain: number;
  emoji: string;
  sfxPool: string[];
  reactions: LocalizedText[];
}

export interface DayStage {
  day: number;
  image: string;
  fallbackImage: string;
  roomBg: string;
  chairAsset?: string;
  foregroundRig?: string;
  avatar: string;
  category: LocalizedText;
  tags: LocalizedText[];
  streamTitle: LocalizedText;
  subGoalTitle: LocalizedText;
  subGoalTargetSubs: number;
  corruptionRequired: number; // 0..100 for this day's unlock
  giftSubCostBits: number; // cost of gifting 1 sub on this day
  viewerBase: number;
  moodBadge: LocalizedText;
  vipMode?: boolean;
  streamerIntro: LocalizedText;
  unlockPopupQuote: LocalizedText;
  tapQuotes: LocalizedText[];
  chatPool: LocalizedText[];
  donatePool: { user: string; amount: number; msg: LocalizedText }[];
  hitZones: HitZone[];
}

export interface UpgradeItem {
  id: string;
  icon: string;
  propImage?: string;
  category: 'room' | 'stream' | 'spice';
  name: LocalizedText;
  description: LocalizedText;
  baseCost: number;
  costScale: number;
  unlockDay: number;
  bitsPerClick?: number;
  bitsPerSec?: number;
  subsPerMin?: number;
  corruptionMult?: number;
  critChanceBonus?: number;
}

export interface TeaseAction {
  id: string;
  icon: string;
  label: LocalizedText;
  chatSpamText: LocalizedText;
  costBits: number;
  corruptionGain: number;
  subsBonus: number;
  hypeGain: number;
  cooldownSec: number;
  minDay: number;
  streamerReaction: LocalizedText;
  sfx: string;
}

export interface WhaleQuest {
  id: string;
  donorName: string;
  title: LocalizedText;
  targetZone: 'any' | 'chest' | 'hips' | 'head';
  targetTaps: number;
  durationSec: number;
  rewardSubs: number;
  rewardBits: number;
  rewardCorruption: number;
}

export interface ChatMessage {
  id: string;
  username: string;
  color: string;
  badges: ('mod' | 'vip' | 'sub' | 'founder' | 'whale' | 'player')[];
  text: string;
  emoteImg?: string;
  isDonation?: boolean;
  donationAmount?: number;
  isSubEvent?: boolean;
  isSystem?: boolean;
}

export interface FloatingTap {
  id: number;
  x: number;
  y: number;
  valueText: string;
  subText?: string;
  emoji: string;
  isCrit: boolean;
  isMegaCrit?: boolean;
}
