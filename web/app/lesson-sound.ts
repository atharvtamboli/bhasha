type Cue = "correct" | "wrong" | "complete";

const notes: Record<Cue, number[]> = {
  correct: [523, 659],
  wrong: [330, 262],
  complete: [523, 659, 784],
};

export function prepareLessonSound(existing: AudioContext | null) {
  try {
    const context = existing ?? new AudioContext();
    void context.resume().catch(() => {});
    return context;
  } catch {
    return null;
  }
}

export function playLessonSound(context: AudioContext | null, cue: Cue) {
  if (!context || context.state !== "running") return;
  notes[cue].forEach((note, i) => {
    const start = context.currentTime + i * .085;
    const voice = context.createOscillator();
    const volume = context.createGain();
    voice.type = "sine";
    voice.frequency.value = note;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(.055, start + .012);
    volume.gain.exponentialRampToValueAtTime(.001, start + .115);
    voice.connect(volume).connect(context.destination);
    voice.start(start);
    voice.stop(start + .12);
    voice.onended = () => {voice.disconnect();volume.disconnect();};
  });
}
