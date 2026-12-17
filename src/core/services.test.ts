import { brandIcons } from '../components/brandIcons';
import { matchService, services } from './services';

test('a typed name picks its service', () => {
  expect(matchService('Netflix')).toBe('netflix');
  expect(matchService('netflix premium')).toBe('netflix');
  expect(matchService('YouTube Music')).toBe('youtubemusic');
  expect(matchService('YouTube Premium')).toBe('youtube');
  expect(matchService('ChatGPT Plus')).toBe('openai');
  expect(matchService('Codex')).toBe('codex');
  expect(matchService('Claude Pro')).toBe('claude');
  expect(matchService('Gemini Advanced')).toBe('googlegemini');
  expect(matchService('Spotify')).toBe('spotify');
  expect(matchService('Vodafone Cash')).toBe('vodafone');
  expect(matchService('Etisalat')).toBe('etisalat');
  expect(matchService('اتصالات')).toBe('etisalat');
  expect(matchService('e& internet')).toBe('etisalat');
  expect(matchService('Anghami Plus')).toBe('music');
  expect(matchService('نتفليكس')).toBe('netflix');
  expect(matchService('X Premium')).toBe('x');
  expect(matchService('WE internet')).toBe('internet');
});

test('short names never match inside other words', () => {
  // "x" is inside Netflix and Dropbox, "ai" inside Gmail, "tv" inside nothing here.
  expect(matchService('Dropbox')).toBe('dropbox');
  expect(matchService('Gmail storage')).toBe('cloud');
  expect(matchService('Something new')).toBeNull();
  expect(matchService('')).toBeNull();
});

test('every logo in the list has its drawing', () => {
  for (const s of services.filter((s) => s.kind === 'brand')) expect(brandIcons[s.key]).toBeDefined();
});
