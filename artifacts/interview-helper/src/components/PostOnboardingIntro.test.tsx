// @vitest-environment jsdom

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const { spokenTts } = vi.hoisted(() => ({
  spokenTts: [] as string[],
}));

vi.mock('@/lib/tts', () => ({
  speakWithTTS: (text: string) => {
    spokenTts.push(text);
    return { cancel: vi.fn() };
  },
}));
vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}));
vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

vi.mock('@/soundEngine', () => ({
  resumeAudioContext: vi.fn(),
  sfxElevatorChime: vi.fn(),
  sfxDoorSlide: vi.fn(),
  startOfficeAmbient: vi.fn(),
  stopOfficeAmbient: vi.fn(),
}));

vi.mock('@/lib/audio-settings', () => ({
  getMusicEnabled: () => true,
}));

import { PostOnboardingIntro } from './PostOnboardingIntro';
import { PabloVoicePreferenceProvider } from '@/lib/pablo-voice';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  spokenTts.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
  vi.useRealTimers();
});

describe('PostOnboardingIntro speech names', () => {
  it('keeps automatic TTS off by default', async () => {
    await act(async () => {
      root.render(
        <PabloVoicePreferenceProvider>
          <PostOnboardingIntro playerName="ALEX DUONG" onComplete={vi.fn()} />
        </PabloVoicePreferenceProvider>,
      );
    });

    await act(async () => {
      vi.advanceTimersByTime(650);
    });

    expect(spokenTts).toHaveLength(0);
  });

  it('speaks naturally named lines after the user turns voice on', async () => {
    await act(async () => {
      root.render(
        <PabloVoicePreferenceProvider>
          <PostOnboardingIntro playerName="ALEX DUONG" onComplete={vi.fn()} />
        </PabloVoicePreferenceProvider>,
      );
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="pablo-voice-toggle"]')?.click();
    });
    await act(async () => {
      vi.advanceTimersByTime(650);
    });

    expect(spokenTts[0]).toBe('Ah. Alex. You made it to Shadow Tower.');
    expect(spokenTts[0]).not.toContain('ALEX');
  });
});