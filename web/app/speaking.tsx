"use client";

import {useEffect, useRef, useState} from "react";

type Translate = (english: string, hindi: string) => string;

export function Speaking({text, playModel, stopModel, modelAvailable, send, fallback, busy, t}: {
  text: string; playModel: () => void; stopModel: () => void; modelAvailable: boolean; send: () => void;
  fallback: () => void; busy: boolean; t: Translate;
}) {
  const [status, setStatus] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [clip, setClip] = useState("");
  const [error, setError] = useState(false);
  const active = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const recording = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const url = useRef("");
  const audio = useRef<HTMLAudioElement>(null);

  function release() {
    window.clearTimeout(timer.current);
    recording.current?.getTracks().forEach(track => track.stop());
    recording.current = null;
  }

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  function stop() {
    if (recorder.current?.state !== "recording") return;
    setStatus("stopping");
    recorder.current.stop();
    release();
  }

  async function start() {
    stopModel();
    audio.current?.pause();
    setStatus("starting");
    setError(false);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error();
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (!active.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      recording.current = stream;
      const current = new MediaRecorder(stream);
      recorder.current = current;
      const parts: Blob[] = [];
      current.ondataavailable = event => {if (event.data.size) parts.push(event.data);};
      current.onstop = () => {
        if (!active.current || recorder.current !== current) return;
        release();
        setStatus("idle");
        const blob = new Blob(parts, {type: current.mimeType || parts[0]?.type});
        if (!blob.size) {setError(true); return;}
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        setClip(url.current);
      };
      current.onerror = () => {
        if (!active.current) return;
        recorder.current = null;
        release();
        setError(true);
        setStatus("idle");
      };
      current.start();
      setStatus("recording");
      timer.current = window.setTimeout(stop, 12000);
    } catch {
      release();
      if (active.current) {setError(true); setStatus("idle");}
    }
  }

  return <div className="speaking-panel">
    <p>{t("Record yourself saying the phrase. The recording stays on this screen.", "वाक्य बोलकर रिकॉर्ड करें। रिकॉर्डिंग इसी स्क्रीन पर रहती है।")}</p>
    {error && <p role="alert">{t("The microphone is unavailable. You can use self-assessment instead.", "माइक्रोफ़ोन उपलब्ध नहीं है। आप खुद जाँच सकते हैं।")}</p>}
    <div className="lesson-actions">
      {status === "recording" ? <button className="primary" onClick={stop}>{t("Stop recording", "रिकॉर्डिंग रोकें")}</button> :
        <button className="primary" disabled={busy || status !== "idle"} onClick={() => void start()}>
          {clip ? t("Record again", "फिर रिकॉर्ड करें") : t("Record", "रिकॉर्ड करें")}
        </button>}
    </div>
    {status === "recording" && <p role="status">{t("Recording · up to 12 seconds", "रिकॉर्डिंग · अधिकतम 12 सेकंड")}</p>}
    {clip && status === "idle" && <div className="speaking-playback">
      <strong>{text}</strong>
      <audio ref={audio} src={clip} />
      <div className="controls">
        {modelAvailable && <button onClick={() => {audio.current?.pause();playModel();}}>{t("Play example", "उदाहरण सुनें")}</button>}
        <button onClick={() => {stopModel();if (audio.current) {audio.current.currentTime = 0;void audio.current.play().catch(() => setError(true));}}}>
          {t("Play my recording", "मेरी रिकॉर्डिंग सुनें")}
        </button>
      </div>
      <button className="primary" onClick={send} disabled={busy}>{t("Continue", "आगे बढ़ें")}</button>
    </div>}
    <button type="button" disabled={busy} onClick={fallback}>{t("Use self-assessment", "खुद जाँचें")}</button>
  </div>;
}
