"use client";

import {useEffect, useRef, useState} from "react";
import {Speaking} from "./speaking";
import {Icon, Jharokha} from "./prototype-art";
import type {Activity, Item, Mode, Node, Pair, Profile, journeyPath} from "./journey";

type Translate = (english: string, hindi: string) => string;
type Stats = {xp: number; coins: number; streak: number; minutes: number; achievement: string | null};
export type Journey = ReturnType<typeof journeyPath> & {resume: {node: string; mode: Mode} | null; stats: Stats};
export type Feedback = {correct: boolean; answer: string};
const basePath = process.env.NEXT_PUBLIC_PAGES_PREVIEW === "1" ? process.env.NEXT_PUBLIC_BASE_PATH || "" : "/service";

export function nodeLabel(node: Node, local: Translate) {
  const position = node.number === 4 ? local("Checkpoint", "इकाई परीक्षा") : local(`Lesson ${node.number}`, `पाठ ${node.number}`);
  return local(`Unit ${node.unit}, ${position}`, `इकाई ${node.unit}, ${position}`);
}

export function JourneyPath({journey, index, dailyGoal, busy, open}: {
  journey: Journey; index: 0 | 1; dailyGoal: number; busy: boolean; open: (id: string, mode?: Mode) => void;
}) {
  const local: Translate = (e, h) => index ? h : e;
  const order = journey.legs.flatMap(leg => leg.units);
  const number = (unit: number) => order.indexOf(unit) + 1;
  const current = journey.current;
  const minutes = journey.stats.minutes;
  const progress = Math.min(minutes, dailyGoal);
  return <>
    <div className="journey-continue" data-current={current?.id || ""}>
      <div className="daily-goal">
        <div className="daily-goal-ring" role="progressbar" aria-label={local("Daily goal", "दैनिक लक्ष्य")}
          aria-valuemin={0} aria-valuemax={dailyGoal} aria-valuenow={progress}
          aria-valuetext={local(`${minutes} of ${dailyGoal} minutes`, `${dailyGoal} में से ${minutes} मिनट`)}>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" className="goal-track"/>
            <circle cx="20" cy="20" r="16" pathLength="100" className="goal-value"
              strokeDasharray={`${100 * progress / dailyGoal} 100`} transform="rotate(-90 20 20)"/>
          </svg><Icon name={minutes >= dailyGoal ? "chk" : "goal"} size={17}/>
        </div>
        <div><strong>{local("Daily goal", "दैनिक लक्ष्य")}</strong>
          <small>{local(`${minutes} / ${dailyGoal} min practiced`, `${minutes} / ${dailyGoal} मिनट अभ्यास`)}</small></div>
      </div>
      {current ? <button className="primary" disabled={busy} onClick={() => open(current.id, journey.resume?.mode)}>
        {local("Continue", "आगे बढ़ें")} · {nodeLabel({...current, unit: number(current.unit)}, local)}
      </button> : <p role="status">{local("Journey complete", "यात्रा पूरी हुई")}</p>}
    </div>
    <ol className="guided-path">
      {journey.legs.map((leg, indexInRoute) => <li key={leg.id} className="guided-leg">
        <Jharokha title={leg.place[index]}>
          <span className="leg-art"><Icon name={leg.art}/></span>
          <span>{leg.region[index]}</span>
          <span className="leg-story">{leg.story[index]}</span>
          <small>{local(`Leg ${indexInRoute + 1} of ${journey.legs.length} · ${leg.done} of ${leg.nodes.length} lessons done`,
            `पड़ाव ${indexInRoute + 1}/${journey.legs.length} · ${leg.nodes.length} में से ${leg.done} पाठ पूरे`)}</small>
        </Jharokha>
        {leg.units.map(unit => <section key={unit} className="guided-unit">
          <h2>{leg.nodes.find(node => node.unit === unit)?.title[index]}</h2>
          <ol>
            {leg.nodes.filter(node => node.unit === unit).map(node => <li key={node.id} className={`guided-node ${node.state} ${node.number === 4 ? "checkpoint" : ""}`}>
              <button id={node.state === "current" ? "current-lesson" : undefined}
                aria-current={node.state === "current" ? "step" : undefined}
                disabled={busy || node.state !== "current"}
                onClick={() => open(node.id, journey.resume?.mode)}>
                <Icon name={node.state === "completed" ? "chk" : node.state === "locked" ? "lock" : node.number === 4 ? "goal" : "book"}/>
                <span>{node.number === 4 ? local("Checkpoint", "इकाई परीक्षा") : local(`Lesson ${node.number}`, `पाठ ${node.number}`)}</span>
                <small>{node.state === "current" ? local("Start", "शुरू करें") : node.state === "locked"
                  ? local("Locked", "बंद") : local(`Completed · ${"★".repeat(node.stars)}`, `पूरा · ${"★".repeat(node.stars)}`)}</small>
              </button>
            </li>)}
          </ol>
          {current?.unit === unit && current.number !== 4 && <button className="test-out" disabled={busy}
            onClick={() => open(current.id, "placement")}>{local("Test out of this unit · 90% required", "इकाई छोड़ने की वैकल्पिक परीक्षा · 90% ज़रूरी")}</button>}
        </section>)}
      </li>)}
    </ol>
  </>;
}

export function Passport({stamps, index}: {stamps: Journey["stamps"]; index: 0 | 1}) {
  return <section className="app-group app-profile passport">
    <h2>{index ? "भारत पासपोर्ट" : "Bharat Passport"}</h2>
    {stamps.length ? <ul>{stamps.map(stamp => <li key={stamp.label[0]}><Icon name={stamp.art}/>{stamp.label[index]}</li>)}</ul>
      : <p>{index ? "पहला पड़ाव पूरा करके मुहर पाएँ।" : "Finish a leg to earn your first stamp."}</p>}
  </section>;
}

export function GuidedSession({activity, index, ui, course, gender, streak, speaking, feedback, busy, quit, send, move, dismiss}: {
  activity: Activity; index: 0 | 1; ui: 0 | 1; course: string; gender: Profile["gender"]; streak: number; speaking: boolean; feedback?: Feedback; busy: boolean;
  quit: () => void; send: (value?: string) => void; move: () => void; dismiss: () => void;
}) {
  const local: Translate = (e, h) => index ? h : e;
  const chrome: Translate = (e, h) => ui ? h : e;
  const [scriptCopy, setScriptCopy] = useState("");
  const [revealed, reveal] = useState(false);
  const [record, setRecord] = useState(speaking);
  const [selected, select] = useState<number[]>([]);
  const [audioError, setAudioError] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => player.current?.pause(), []);
  function stopModel() {player.current?.pause();}
  function play(url: string, rate = 1) {
    player.current?.pause();
    const audio = new Audio(basePath + url);
    player.current = audio;
    audio.playbackRate = rate;
    setAudioError(false);
    void audio.play().catch(() => setAudioError(true));
  }
  function audioButtons(item: Pick<Item, "audio" | "audioKind" | "audioProvider">, slow = false) {
    const url = item.audio;
    if (!url) return <small>{chrome("Audio unavailable", "ऑडियो उपलब्ध नहीं है")}</small>;
    return <div className="controls">
      <button onClick={() => play(url)}>{chrome("Play audio", "ऑडियो सुनें")}</button>
      {slow && <button onClick={() => play(url, .72)}>{chrome("Slow audio", "धीरे सुनें")}</button>}
      {item.audioKind === "tts" && <small>{chrome("TTS · unreviewed", "कृत्रिम आवाज़ · समीक्षा बाकी")}</small>}
      {item.audioProvider === "sarvam-bulbul-v3" && <small>Sarvam Bulbul v3</small>}
      {item.audioProvider === "espeak-ng" && <small>{chrome("eSpeak NG fallback", "eSpeak NG वैकल्पिक आवाज़")}</small>}
    </div>;
  }
  const canDoHindi = gender === "f" ? activity.goal[1].replaceAll("सकते हैं", "सकती हैं") : activity.goal[1];
  const neutralHindi = canDoHindi.replaceAll(" सकते हैं", " सकें");
  const goal = activity.number === 4 || activity.mode === "placement" ? activity.goal[index]
    : local(`You can ${activity.goal[0]}.`, gender === "neutral" || !gender ? `लक्ष्य है कि आप ${neutralHindi}।` : `आप ${canDoHindi}।`);
  const headings: Record<string, Pair> = {meet: ["Meet", "नए शब्द"], recall: ["Try it from memory", "याद से बोलें"], revisit: ["See it again", "फिर से देखें"],
    warmup: ["Warm-up", "शुरुआती अभ्यास"], practice: ["Practice", "अभ्यास"], use: ["Use it", "बातचीत में बोलें"],
    assessment: activity.mode === "placement" ? ["Optional test out", "वैकल्पिक परीक्षा"] : ["Unit checkpoint", "इकाई परीक्षा"],
    retry: ["Try again", "फिर से कोशिश करें"]};
  const {item, quiz, summary} = activity;
  const stage = activity.stage || "";
  const recall = stage === "recall";
  const options = quiz?.options || [];
  const isBuild = quiz?.kind === "build";
  const isMatch = quiz?.kind === "match";
  const count = isBuild ? quiz.count : isMatch ? quiz?.pairs?.length : 1;
  const assembled = selected.map(i => options[i]).join(isMatch ? " | " : " ");
  return <section className="lesson-flow guided-session">
    <div className="guided-progress">
      <button className="icon-button" onClick={quit} disabled={busy} aria-label={chrome("Quit lesson", "पाठ छोड़ें")}><Icon name="x"/></button>
      <progress aria-label={chrome("Lesson progress", "पाठ की प्रगति")} value={activity.progress} max={activity.total}/>
      <span>{chrome(`${activity.progress} of ${activity.total}`, `${activity.total} में से ${activity.progress}`)}
        {activity.extra > 0 && <small> +{activity.extra} {chrome("retry", "दोबारा")}</small>}</span>
    </div>
    <h1>{goal}</h1>
    {!summary && <p className="muted">{chrome(`${activity.questionCount} questions`, `${activity.questionCount} सवाल`)}
      {activity.questionCount === 12 && chrome(" · 3–5 min", " · 3–5 मिनट")}</p>}
    {audioError && <p role="alert">{chrome("Audio could not play.", "ऑडियो नहीं चल पाया।")}</p>}
    {feedback ? <div className={`feedback ${feedback.correct ? "good" : "retry"}`} role="status">
      <strong>{feedback.correct ? chrome("Correct", "सही") : chrome("Correct answer", "सही उत्तर")}</strong>
      {!feedback.correct && <p>{feedback.answer}</p>}
      <button className="primary" onClick={dismiss}>{chrome("Next", "अगला")}</button>
    </div> : summary ? <div className={summary.passed ? "unit-done lesson-celebration" : "unit-done"}>
      <h2>{summary.passed ? chrome("Complete", "पूरा हुआ") : chrome("Try the assessment again", "परीक्षा फिर दें")}</h2>
      <p role="status">{summary.accuracy}% {chrome("accuracy", "सटीकता")} · +{summary.xp} XP · {chrome(`${streak} day streak`, `लगातार ${streak} दिन`)}</p>
      <p aria-label={chrome(`${summary.stars} stars`, `${summary.stars} तारे`)}>{"★".repeat(summary.stars)}{"☆".repeat(3 - summary.stars)}</p>
      {summary.items.length > 0 && <>
        <h3>{chrome("You can now say…", "अब इन वाक्यों को बोलकर देखें…")}</h3>
        <ul>{summary.items.map(word => <li key={word.id}><strong>{word.roman}</strong> · {word.meaning[index]}{audioButtons(word)}</li>)}</ul>
      </>}
      <button className="primary" onClick={move} disabled={busy}>{summary.passed ? chrome("Next", "अगला") : chrome("Try again", "फिर कोशिश करें")}</button>
    </div> : <>
      {headings[stage] && <h2>{headings[stage][ui]}</h2>}
      {item && <>
        {recall && activity.firstRecall && !record && <p className="muted">{chrome("Say it aloud, then reveal the answer and check your memory.", "पहले बोलें, फिर उत्तर देखें और खुद जाँचें।")}</p>}
        {stage === "revisit" && <p role="status">{chrome("Saved for early review.", "जल्दी दोहराने के लिए सहेजा गया।")}</p>}
        <div className="phrase-bubble">
          {(!recall || (revealed && !record)) && <>
            <p className="lessonPhrase">{item.roman}</p>
            {item.native && <p className="lessonPhrase" lang={course}>{item.native}</p>}
            {item.familiar && index === 1 && <p lang="hi">{item.familiar} · <small>अनुमानित उच्चारण</small></p>}
          </>}
          <p>{recall ? local(`How do you say: ${item.meaning[0].replace(/[?.!]$/, "")}?`, `इसे कैसे कहेंगे: ${item.meaning[1].replace(/[?।]$/, "")}?`) : item.meaning[index]}</p>
        </div>
        {!recall && item.native && <details className="panel">
          <summary>{chrome("Practise the script", "लिपि का अभ्यास करें")}</summary>
          <p lang={course}>{Array.from(new Intl.Segmenter(course,{granularity:"grapheme"}).segment(item.native),
            part=>part.segment).join(" · ")}</p>
          <label>{chrome("Copy the phrase", "वाक्य लिखें")}<input lang={course} value={scriptCopy}
            onChange={event=>setScriptCopy(event.target.value)} autoComplete="off"/></label>
          <small role="status">{scriptCopy.normalize() === item.native.normalize() ? chrome("Matches", "सही") : ""}</small>
        </details>}
        {!recall && <>
          {audioButtons(item, true)}
          <div className="panel">
            <h3>{chrome("Example", "उदाहरण")}</h3>
            {item.targetExample?.length ? <div className="example-turns" lang={course}>
              {item.targetExample.map((turn, i) => <p key={i}>{turn}</p>)}
            </div> : <p><strong>{item.roman}</strong></p>}
            <p className="muted">{item.example[index]}</p>
          </div>
          <small>{item.status === "native_verified" ? chrome("Native verified", "स्थानीय वक्ता से सत्यापित") : chrome("AI-generated, pending native review", "AI से बना · मातृभाषी समीक्षा बाकी")}</small>
        </>}
        <div className="lesson-actions">
          {!recall ? <button className="primary" disabled={busy} onClick={() => send()}>
            {stage === "revisit" ? chrome("Keep going", "आगे बढ़ें") : chrome("Try it from memory", "याद से बोलें")}
          </button> : <>
            {record ? <Speaking text={item.roman} busy={busy} t={chrome} modelAvailable={!!item.audio}
              stopModel={stopModel} playModel={() => {if (item.audio) play(item.audio);}} send={() => send("spoken")} fallback={() => setRecord(false)}/> :
              revealed ? <fieldset className="recall-grades" disabled={busy}>
                <legend>{chrome("Self-assessment", "स्व-मूल्यांकन")}</legend>
                <button className="primary" onClick={() => send("got-it")}>{chrome("Got it", "याद था")}</button>
                <button onClick={() => send("almost")}>{chrome("Almost", "लगभग याद था")}</button>
                <button onClick={() => send("forgot")}>{chrome("Forgot", "भूल गए")}</button>
              </fieldset> : <>
                <button className="primary" onClick={() => {reveal(true);if (item.audio) play(item.audio);}}>{chrome("Reveal", "उत्तर देखें")}</button>
                <button onClick={() => setRecord(true)}>{chrome("Practise speaking", "बोलने का अभ्यास करें")}</button>
              </>}
            <button disabled={busy} onClick={() => send("skip")}>{chrome("Skip", "छोड़ें")}</button>
          </>}
        </div>
      </>}
      {quiz && <>
        <p>{quiz.kind === "listen" ? chrome("Listen and choose the meaning", "सुनकर अर्थ चुनें")
          : isBuild ? chrome("Build the phrase", "शब्द जोड़कर वाक्य बनाएँ")
          : isMatch ? chrome("Match each phrase in order", "हर वाक्य का अर्थ क्रम से चुनें")
          : quiz.kind === "situation" ? chrome("When would you say this?", "आप यह कब कहेंगे?")
          : quiz.kind === "context" ? chrome("Choose the right reply", "सही जवाब चुनें")
          : quiz.kind === "produce" ? chrome("Choose the phrase", "सही वाक्य चुनें") : chrome("Choose the meaning", "अर्थ चुनें")}</p>
        {quiz.context && <blockquote>{quiz.context}</blockquote>}
        {quiz.prompt && <p className="lessonPhrase">{quiz.prompt}</p>}
        {quiz.audio && audioButtons(quiz)}
        {isMatch && <ol>{quiz.pairs?.map((pair, i) => <li key={pair}>{pair}{selected[i] !== undefined && ` → ${options[selected[i]]}`}</li>)}</ol>}
        {isBuild && <output className="built-phrase">{assembled || chrome("Tap the words below", "नीचे दिए शब्द चुनें")}</output>}
        <div className="quiz-answers">{options.map((option, i) => <button key={i} disabled={busy || ((isBuild || isMatch) && (selected.includes(i) || selected.length >= (count || 0)))}
          aria-pressed={selected.includes(i)} onClick={() => select(isBuild || isMatch ? [...selected, i] : [i])}>{option}</button>)}</div>
        <div className="lesson-actions">
          {selected.length > 0 && (isBuild || isMatch) && <button onClick={() => select(selected.slice(0, -1))}>{chrome("Undo", "पिछला हटाएँ")}</button>}
          <button className="primary" disabled={busy || selected.length !== count} onClick={() => send(assembled)}>{chrome("Check", "जाँचें")}</button>
        </div>
      </>}
    </>}
  </section>;
}
