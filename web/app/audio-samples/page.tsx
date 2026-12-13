"use client";

import Link from "next/link";
import {useEffect, useRef, useState} from "react";
import styles from "./samples.module.css";

const languages = [["ta", "Tamil", "தமிழ்"], ["te", "Telugu", "తెలుగు"], ["kn", "Kannada", "ಕನ್ನಡ"]] as const;
const preview = process.env.NEXT_PUBLIC_PAGES_PREVIEW === "1";
const mediaBase = preview ? process.env.NEXT_PUBLIC_BASE_PATH || "" : "/service";
type Language = typeof languages[number][0];
type Clip = {
  id: string;
  course: Language;
  native: string;
  roman: string;
  meaning: [string, string];
  neural: string | null;
  fallback: string;
};

export default function AudioSamples(){
  const [language, setLanguage] = useState<Language>("ta");
  const [samples, setSamples] = useState<Clip[]>();
  const [error, setError] = useState(false);
  const playing = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    const path = preview ? "/seed-audio/manifest.json" : "/audio-samples";
    fetch(mediaBase + path, {signal: abort.signal})
      .then(response => {
        if (!response.ok) throw new Error("manifest unavailable");
        return response.json() as Promise<{samples: Clip[]}>;
      })
      .then(manifest => setSamples(manifest.samples))
      .catch(() => {if (!abort.signal.aborted) setError(true);});
    return () => abort.abort();
  }, []);

  function play(audio: HTMLAudioElement){
    if (audio !== playing.current) playing.current?.pause();
    playing.current = audio;
  }

  const clips = samples?.filter(clip => clip.course === language);

  return <main className={styles.page}>
    <header className={styles.header}>
      <Link href="/">← Bharat Yatra</Link>
      <h1>Audio samples</h1>
      <p>Listen to the same phrases in each voice. AI-generated, pending native review.</p>
      {preview && <p>Browser preview</p>}
    </header>
    <div className={styles.tabs} role="group" aria-label="Sample language">
      {languages.map(([id, label, native]) => <button key={id} type="button" aria-pressed={language === id}
        onClick={() => {playing.current?.pause(); setLanguage(id);}}>{label} <span lang={id}>{native}</span></button>)}
    </div>
    {error ? <p role="alert">The audio samples could not be loaded.</p> :
      !clips ? <p role="status">Loading audio samples…</p> :
      <>
        {!clips.some(clip => clip.neural) && <p role="status">Bulbul audio is unavailable in this build. eSpeak NG samples are ready to play.</p>}
        <ul className={styles.list}>
          {clips.map(clip => <li key={clip.id} className={styles.card}>
            <div>
              <h2 lang={clip.course}>{clip.native}</h2>
              <p>{clip.roman} · {clip.meaning[0]}</p>
            </div>
            <div className={styles.players}>
              {clip.neural && <div className={styles.provider}><span>Sarvam Bulbul v3</span>
                <audio controls preload="none" aria-label={`Sarvam Bulbul: ${clip.roman}`}
                  src={mediaBase + clip.neural} onPlay={event => play(event.currentTarget)}/>
              </div>}
              <div className={styles.provider}><span>eSpeak NG fallback</span>
                <audio controls preload="none" aria-label={`eSpeak NG: ${clip.roman}`}
                  src={mediaBase + clip.fallback} onPlay={event => play(event.currentTarget)}/>
              </div>
            </div>
          </li>)}
        </ul>
      </>}
  </main>;
}
