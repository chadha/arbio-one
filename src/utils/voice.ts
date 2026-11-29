export interface VoicePlaybackResult {
  provider: 'gradium_live' | 'browser_speech';
}

let activeAudio: HTMLAudioElement | null = null;

export function stopActiveVoice(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakWithGradiumOrFallback(text: string): Promise<VoicePlaybackResult> {
  stopActiveVoice();

  try {
    const response = await fetch('/api/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('audio/')) {
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeAudio = audio;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        if (activeAudio === audio) activeAudio = null;
      };
      await audio.play();
      return { provider: 'gradium_live' };
    }
  } catch {
    // Fall back to browser speech synthesis seamlessly
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  }
  return { provider: 'browser_speech' };
}
