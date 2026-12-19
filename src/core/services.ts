/**
 * Icons you can pick for a subscription: real logos for known services (drawn from brandIcons),
 * and general icons for everything else. `aliases` let a typed name pick its icon on its own.
 */
import { defineStrings } from '../i18n/lang';

/** Names of the general icons (brand names stay as they are). */
const names = defineStrings({
  en: {
    ai: 'AI assistant',
    tv: 'TV & films',
    music: 'Music',
    games: 'Games',
    internet: 'Internet',
    phone: 'Phone plan',
    cloud: 'Cloud storage',
    design: 'Design',
    work: 'Work',
    learning: 'Learning',
    gym: 'Gym',
    news: 'News',
    home: 'Home',
    power: 'Electricity',
    health: 'Health',
    car: 'Car',
    other: 'Other',
  },
  ar: {
    ai: 'مساعد ذكاء اصطناعي',
    tv: 'تلفزيون وأفلام',
    music: 'موسيقى',
    games: 'ألعاب',
    internet: 'إنترنت',
    phone: 'باقة موبايل',
    cloud: 'تخزين سحابي',
    design: 'تصميم',
    work: 'عمل',
    learning: 'تعلّم',
    gym: 'جيم',
    news: 'أخبار',
    home: 'المنزل',
    power: 'كهرباء',
    health: 'صحة',
    car: 'سيارة',
    other: 'أخرى',
  },
});

export type Service = { key: string; label: string; kind: 'brand' | 'general'; aliases: string[] };

const brand = (key: string, label: string, ...aliases: string[]): Service => ({
  key,
  label,
  kind: 'brand',
  aliases: [key, ...aliases],
});
const general = (key: string, label: string, ...aliases: string[]): Service => ({
  key,
  label,
  kind: 'general',
  aliases,
});

export const services: Service[] = [
  brand('claude', 'Claude', 'anthropic'),
  brand('openai', 'ChatGPT', 'chatgpt', 'gpt'),
  brand('codex', 'Codex'),
  brand('googlegemini', 'Gemini', 'gemini'),
  brand('spotify', 'Spotify', 'سبوتيفاي'),
  brand('netflix', 'Netflix', 'نتفليكس'),
  brand('youtube', 'YouTube', 'يوتيوب'),
  brand('vodafone', 'Vodafone', 'فودافون', 'vfcash'),
  brand('etisalat', 'Etisalat', 'e&', 'eand', 'اتصالات'),
  brand('orange', 'Orange', 'اورنج'),
  brand('youtubemusic', 'YouTube Music'),
  brand('applemusic', 'Apple Music'),
  brand('appletv', 'Apple TV'),
  brand('icloud', 'iCloud'),
  brand('googleplay', 'Google Play'),
  brand('googledrive', 'Google Drive', 'googleone'),
  brand('perplexity', 'Perplexity'),
  brand('notion', 'Notion'),
  brand('figma', 'Figma'),
  brand('github', 'GitHub'),
  brand('dropbox', 'Dropbox'),
  brand('duolingo', 'Duolingo'),
  brand('telegram', 'Telegram', 'تليجرام'),
  brand('discord', 'Discord', 'nitro'),
  brand('x', 'X', 'twitter'),
  brand('twitch', 'Twitch'),
  brand('crunchyroll', 'Crunchyroll'),
  brand('max', 'Max', 'hbomax', 'hbo'),
  brand('playstation', 'PlayStation', 'psplus', 'ps5', 'بلايستيشن'),
  brand('steam', 'Steam'),
  brand('epicgames', 'Epic Games'),
  brand('deezer', 'Deezer'),
  brand('soundcloud', 'SoundCloud'),
  brand('tidal', 'Tidal'),
  brand('zoom', 'Zoom'),
  brand('coursera', 'Coursera'),
  brand('udemy', 'Udemy'),
  brand('snapchat', 'Snapchat'),
  brand('tiktok', 'TikTok'),
  brand('protonvpn', 'Proton VPN', 'proton'),
  brand('nordvpn', 'NordVPN'),
  brand('surfshark', 'Surfshark'),
  brand('bitwarden', 'Bitwarden'),
  brand('1password', '1Password'),
  brand('grammarly', 'Grammarly'),
  brand('medium', 'Medium'),
  brand('patreon', 'Patreon'),
  brand('fawry', 'Fawry', 'myfawry', 'فوري'),
  brand('uber', 'Uber', 'uberone'),
  general('ai', names.ai, 'ai', 'copilot', 'assistant'),
  general('tv', names.tv, 'shahid', 'شاهد', 'osn', 'watchit', 'starz', 'primevideo', 'prime', 'disney', 'tv'),
  general('music', names.music, 'anghami', 'انغامي', 'أنغامي', 'music'),
  general('games', names.games, 'xbox', 'gamepass', 'nintendo', 'game'),
  general('internet', names.internet, 'internet', 'انترنت', 'wifi', 'adsl', 'fiber', 'وي', 'we'),
  general('phone', names.phone, 'phone', 'mobile', 'خط', 'باقة', 'plan'),
  general('cloud', names.cloud, 'cloud', 'storage', 'backup'),
  general('design', names.design, 'canva', 'adobe', 'photoshop'),
  general('work', names.work, 'linkedin', 'microsoft', 'office', 'slack'),
  general('learning', names.learning, 'course', 'school', 'class', 'كورس'),
  general('gym', names.gym, 'gym', 'fitness', 'جيم'),
  general('news', names.news, 'news', 'newspaper', 'magazine'),
  general('home', names.home, 'rent', 'ايجار', 'home'),
  general('power', names.power, 'electricity', 'power', 'كهرباء'),
  general('health', names.health, 'insurance', 'medical', 'health', 'تأمين'),
  general('car', names.car, 'car', 'parking', 'عربية'),
  general('other', names.other),
];

const byKey = new Map(services.map((s) => [s.key, s]));
export const serviceByKey = (key: string | null | undefined) => (key ? byKey.get(key) : undefined);

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '');
const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9؀-ۿ]+/)
    .filter(Boolean);

// A known service wins over a general category ("e& internet" is Etisalat, not Internet);
// within each, longest aliases first, so "YouTube Music" is YouTube Music and not YouTube.
const aliases = services
  .flatMap((s) => s.aliases.map((a) => ({ alias: normalize(a), key: s.key, brand: s.kind === 'brand' })))
  .filter((a) => a.alias)
  .sort((a, b) => Number(b.brand) - Number(a.brand) || b.alias.length - a.alias.length);

/** The icon a subscription's name points to, or null if nothing matches. */
export function matchService(name: string): string | null {
  const whole = normalize(name);
  if (!whole) return null;
  const nameWords = words(name);
  for (const { alias, key } of aliases) {
    // Very short aliases ("x", "ai", "tv", "we") only count as a whole word, never inside another word.
    if (alias.length <= 2 ? nameWords.includes(alias) : whole.includes(alias)) return key;
  }
  return null;
}
