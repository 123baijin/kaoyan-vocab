let currentAudio: HTMLAudioElement | null = null;

export function speakWord(word: string, accent: 'us' | 'uk' = 'us') {
  const clean = word.trim();
  if (!clean) return;

  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  const fallbackSpeech = () => {
    if (!('speechSynthesis' in window)) return;
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = accent === 'uk' ? 'en-GB' : 'en-US';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  };

  try {
    const type = accent === 'uk' ? 1 : 2;
    const url = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(clean)}&type=${type}`;
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onerror = fallbackSpeech;
    audio.play().catch(fallbackSpeech);
  } catch {
    fallbackSpeech();
  }
}

export function speakSentence(text: string) {
  const clean = text.replace(/~/g, '').replace(/\*\*/g, '').trim();
  if (!clean || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'en-US';
  utter.rate = 0.95;
  window.speechSynthesis.speak(utter);
}
