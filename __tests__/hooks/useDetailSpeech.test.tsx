import React from 'react';
import renderer from 'react-test-renderer';
import * as Speech from 'expo-speech';

import { getNativeSpeechRate, useDetailSpeech } from '../../src/hooks/useDetailSpeech';

const mockPauseAudio = jest.fn();
jest.mock('../../src/AudioPlayerProvider', () => ({
  useOptionalAudioPlayback: () => ({ pauseForReadAloud: mockPauseAudio })
}));

jest.mock('expo-speech', () => ({
  maxSpeechInputLength: 4000,
  speak: jest.fn(),
  stop: jest.fn(() => Promise.resolve())
}));

const items = [
  { id: 'title', text: 'Erster Abschnitt' },
  { id: 'description', text: 'Zweiter Abschnitt' }
];

describe('useDetailSpeech section navigation', () => {
  let currentHook: ReturnType<typeof useDetailSpeech>;
  let tree: renderer.ReactTestRenderer;

  const Harness = ({ speechItems = items }) => {
    currentHook = useDetailSpeech(speechItems, true, 1);
    return null;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    renderer.act(() => {
      tree = renderer.create(<Harness />);
    });
  });

  afterEach(() => {
    renderer.act(() => tree.unmount());
  });

  it('starts the next section and updates skip availability', async () => {
    await renderer.act(async () => {
      await currentHook.skipNext();
    });

    expect(Speech.speak).toHaveBeenCalledWith(
      'Zweiter Abschnitt',
      expect.objectContaining({ language: 'de-DE', rate: 0.9 })
    );
    expect(currentHook.currentItemIndex).toBe(1);
    expect(currentHook.canSkipPrevious).toBe(true);
    expect(currentHook.canSkipNext).toBe(false);
  });

  it('does not skip before the first section', async () => {
    await renderer.act(async () => {
      await currentHook.skipPrevious();
    });

    expect(Speech.speak).toHaveBeenCalledWith(
      'Erster Abschnitt',
      expect.objectContaining({ language: 'de-DE', rate: 0.9 })
    );
    expect(currentHook.currentItemIndex).toBe(0);
    expect(currentHook.canSkipPrevious).toBe(false);
  });

  it('takes over the media session before starting read aloud', async () => {
    await renderer.act(async () => {
      await currentHook.start();
    });

    expect(mockPauseAudio).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenCalled();
    expect(mockPauseAudio.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(Speech.speak).mock.invocationCallOrder[0]
    );
  });

  it('resets playback when the current narration is replaced and lets the new text start', async () => {
    await renderer.act(async () => {
      await currentHook.skipNext();
    });
    expect(currentHook.isSpeaking).toBe(true);
    expect(currentHook.currentItemIndex).toBe(1);

    const oldSpeech = jest.mocked(Speech.speak).mock.calls[0][1];
    await renderer.act(async () => {
      tree.update(<Harness speechItems={[{ id: 'title', text: 'Aktualisierter Inhalt' }]} />);
    });

    expect(currentHook.isSpeaking).toBe(false);
    expect(currentHook.isPaused).toBe(false);
    expect(currentHook.currentItemIndex).toBe(0);
    expect(currentHook.activeWordRange).toBeNull();

    await renderer.act(async () => {
      await currentHook.start();
    });
    renderer.act(() => oldSpeech?.onDone?.());

    expect(Speech.speak).toHaveBeenLastCalledWith(
      'Aktualisierter Inhalt',
      expect.objectContaining({ language: 'de-DE' })
    );
    expect(currentHook.isSpeaking).toBe(true);
  });

  it.each(['start', 'skipNext'] as const)(
    'cancels a pending %s when MP3 playback takes over',
    async (action) => {
      let finishNativeStop!: () => void;
      jest.mocked(Speech.stop).mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishNativeStop = resolve;
          })
      );

      await renderer.act(async () => {
        const pendingSpeech = currentHook[action]();
        expect(currentHook.isSpeaking).toBe(false);
        const waitForSpeechToPause = currentHook.pause();
        expect(Speech.stop).toHaveBeenCalledTimes(1);
        finishNativeStop();
        await Promise.all([pendingSpeech, waitForSpeechToPause]);
      });

      expect(Speech.speak).not.toHaveBeenCalled();
      expect(currentHook.isSpeaking).toBe(false);
      expect(currentHook.isPaused).toBe(true);
    }
  );
});

describe('getNativeSpeechRate', () => {
  it('uses a calmer device rate while preserving the displayed relative speed', () => {
    expect(getNativeSpeechRate(1)).toBeCloseTo(0.9);
    expect(getNativeSpeechRate(0.5)).toBeCloseTo(0.45);
  });
});
