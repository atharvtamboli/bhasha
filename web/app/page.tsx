"use client";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {playLessonSound, prepareLessonSound} from "./lesson-sound";
import {GuidedSession, JourneyPath, Passport, type Feedback, type Journey} from "./guided";
import {hindi, type Activity, type Mode} from "./journey";
import { copy, Key } from "./strings";
import { Icon, Jharokha, Peacock, Sheet, SplashMark } from "./prototype-art";

type Pair = [string, string];
type Course = {id:string; label:Pair; name:string; locale:string; preview?:boolean; script?:string[]};
type Profile = {source:"hi"|"en"; course:string; reason:string; mode:string; goal:number; gender:"f"|"m"|"neutral"};
type Entry = {id:string; native?:string; speech?:string; roman:string; familiar:string; meaning:Pair; hindiVariants?:string; status:Key; usage:Pair; audio?:string; audioKind?:string};
type Learner = {profile:Partial<Profile>; stats:{xp:number; streak:number; coins:number; minutes:number; achievement:Key|null}};
type Word = {native:string; familiar:string; roman:string};
const defaultProfile:Profile = {source:"hi", course:"ta", reason:"work", mode:"speak", goal:10, gender:"neutral"};
const pagesPreview = process.env.NEXT_PUBLIC_PAGES_PREVIEW === "1";
const tabs = [
  {screen:"map", label:"bhasha_tab", icon:"book"},
  {screen:"play", label:"khel", icon:"game"},
  {screen:"culture", label:"virasat", icon:"arch"},
  {screen:"community", label:"mandli", icon:"ppl"},
  {screen:"me", label:"main_tab", icon:"me"},
] as const;
const cultureSections = [
  {label:"kahani", entries:[["The Thirsty Crow","प्यासा कौआ"],["Birbal’s Khichdi","बीरबल की खिचड़ी"],["Mor and the Monsoon","मोर और मानसून"]]},
  {label:"tyohar", entries:[["Teej","तीज"],["Pongal","पोंगल"],["Ugadi","उगादि"]]},
  {label:"kahavat", entries:[["Slow and steady","धीरे और लगातार"],["Many hands","कई हाथ"],["Small drops","छोटी बूँदें"]]},
] as const;
const gamePreviews = [
  {name:["Kathputli Quest","कठपुतली क्वेस्ट"],icon:"game"},
  {name:["Bazaar Roleplay","बाज़ार रोलप्ले"],icon:"ppl"},
  {name:["Antakshari Duel","अंताक्षरी"],icon:"lamp"},
  {name:["Rangoli Trace","रंगोली ट्रेस"],icon:"kolam"},
] as const;
let authClient: Promise<SupabaseClient> | undefined;
function loadAuth() {
  if(pagesPreview)return undefined;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return undefined;
  authClient??=import("@supabase/supabase-js").then(({createClient})=>createClient(url,key));
  return authClient;
}

async function request<T>(path:string, token?:string, method="GET", data?:unknown):Promise<T> {
  if(pagesPreview){
    const {demoRequest}=await import("./demo");
    return await demoRequest(path,method,data) as T;
  }
  let response:Response;
  try {
    response = await fetch("/service"+path, {method, headers:{...(token ? {Authorization:"Bearer "+token} : {}),
      ...(data ? {"Content-Type":"application/json"} : {})}, body:data ? JSON.stringify(data) : undefined});
  } catch { throw new Error("network"); }
  if (!response.ok) {
    const payload = await response.json().catch(()=>({}));
    throw new Error(typeof payload.detail === "string" ? payload.detail : "failed");
  }
  return response.json();
}

export default function Home(){
  const [lang,setLang] = useState<0|1>(0);
  const [dark,setDark] = useState(false);
  const [skin,setSkin] = useState<"gulabi"|"kesariya">("gulabi");
  const [size,setSize] = useState(16);
  const [courses,setCourses] = useState<Course[]>([]);
  const [profile,setProfile] = useState(defaultProfile);
  const [learner,setLearner] = useState<Learner|null>(null);
  const [token,setToken] = useState<string>();
  const [client,setClient] = useState<SupabaseClient>();
  const [ready,setReady] = useState(false);
  const [screen,setScreen] = useState("start");
  const [journey,setJourney] = useState<Journey>();
  const [session,setSession] = useState<{node:string; mode:Mode}>();
  const [loanwords,setLoanwords] = useState<Word[]>([]);
  const [activity,setActivity] = useState<Activity>();
  const [feedback,setFeedback] = useState<Feedback>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [phone,setPhone] = useState("");
  const [otp,setOtp] = useState("");
  const [sent,setSent] = useState(false);
  const [words,setWords] = useState<Word[]>([]);
  const [wordIndex,setWordIndex] = useState(0);
  const [wordAnswer,setWordAnswer] = useState("");
  const [checkedWords,setCheckedWords] = useState<Record<number, boolean>>({});
  const [cards,setCards] = useState<{id:string; text:string}[]>([]);
  const [flipped,setFlipped] = useState<number[]>([]);
  const [found,setFound] = useState<string[]>([]);
  const [moves,setMoves] = useState(0);
  const [warmup,setWarmup] = useState<Entry[]>([]);
  const [sheet,setSheet] = useState<"course"|null>(null);
  const [cultureSection,setCultureSection] = useState(0);
  const [soundCues,setSoundCues] = useState(false);
  const [speaking,setSpeaking] = useState(false);
  const sound = useRef<AudioContext|null>(null);
  useEffect(()=>{
    setSoundCues(localStorage.getItem("bhasha.sound-cues")==="on");
    setSpeaking(localStorage.getItem("bhasha.speaking")==="on");
    return ()=>{if(sound.current)void sound.current.close().catch(()=>{}); sound.current=null;};
  },[]);
  const view = useRef<HTMLElement>(null);
  const t=(key:Key)=>copy[key][lang];
  const instruction=profile.source==="hi"?1:0;
  const meaning=(entry:Entry)=>instruction&&entry.hindiVariants ? hindi(entry.hindiVariants,profile.gender) : entry.meaning[instruction];
  const currentCourse=courses.find(course=>course.id===profile.course);
  const matchOptions=cards.length;
  const activeTab=Math.max(0,tabs.findIndex(tab=>tab.screen===(["game","warmup"].includes(screen)?"play":screen==="onboard"?"me":screen)));
  const hasTabs=ready&&!!learner?.profile.course&&["map","play","game","warmup","culture","community","me","onboard"].includes(screen);
  const run=async(task:()=>Promise<void>)=>{
    setBusy(true);setError("");
    try { await task(); } catch (e) {setError(e instanceof Error && e.message in copy ? e.message : "failed");}
    finally {setBusy(false);}
  };
  const restore=async(auth?:string)=>{
    try {
      const state=await request<Learner>("/me",auth);
      setLearner(state);
      if(state.profile.course){
        setProfile({...defaultProfile,...state.profile});
        const route=await request<Journey>("/journey",auth);
        setJourney(route);
        const resume=new URLSearchParams(location.search).get("session");
        if(resume){
          const [node,mode]=resume.split(":") as [string,Mode];
          if(/^\d+-[1-4]$/.test(node)&&["normal","placement"].includes(mode)){
            try{
              const next=await request<Activity>("/session/"+node+"/"+mode+"?view=1",auth);
              setSession({node,mode});setActivity(next);setFeedback(undefined);setScreen("lesson");return;
            }catch(e){if(!(e instanceof Error)||e.message!=="lesson_locked")throw e;}
          }
          clearSessionURL();
        }
        setScreen("map");
      }
      else setScreen("onboard");
    }catch(e){if(!(e instanceof Error)||e.message!=="sign_in")throw e;setLearner(null);setScreen("start");}
  };
  useEffect(()=>{
    let active=true;
    let unsubscribe:(()=>void)|undefined;
    async function init(){
      const authentication=loadAuth();
      const availableCourses=request<Course[]>("/courses");
      if(!authentication) {
        const [available]=await Promise.all([availableCourses,restore()]);
        if(active)setCourses(available);
        return;
      }
      const [available,auth]=await Promise.all([availableCourses,authentication]);
      if(!active)return;
      setCourses(available);
      setClient(auth);
      const session=(await auth?.auth.getSession())?.data.session;
      if(session){await request("/merge",session.access_token,"POST");setToken(session.access_token);}
      await restore(session?.access_token);
      const subscription=auth?.auth.onAuthStateChange((event, updated)=>{
        if(event==="TOKEN_REFRESHED")setToken(updated?.access_token);
      });
      unsubscribe=()=>subscription?.data.subscription.unsubscribe();
    }
    let firstFrame=0;
    const animation=new Promise<void>(resolve=>{
      firstFrame=window.setTimeout(resolve,window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:2200);
    });
    void Promise.all([run(init),animation]).then(()=>{if(active)setReady(true);});
    return ()=>{active=false;window.clearTimeout(firstFrame);unsubscribe?.();};
  },[]);
  useEffect(()=>{document.documentElement.lang=lang?"hi":"en";document.documentElement.dataset.theme=dark?"dark":"light";
    document.documentElement.style.fontSize=size+"px";},[lang,dark,size]);
  useEffect(()=>{
    view.current?.scrollTo({top:0});
    if(screen!=="map" || !journey?.current)return;
    const frame=requestAnimationFrame(()=>{
      const target=document.getElementById("current-lesson");
      const container=view.current;
      if(target&&container&&target.getBoundingClientRect().bottom>container.getBoundingClientRect().bottom){
        target.scrollIntoView({block:"center"});
      }
    });
    return ()=>cancelAnimationFrame(frame);
  },[screen,journey?.current?.id]);
  useEffect(()=>{
    if(flipped.length!==2)return;
    const timer=window.setTimeout(()=>setFlipped([]),740);
    return ()=>window.clearTimeout(timer);
  },[flipped]);
  function clearSessionURL(){
    const url=new URL(location.href);
    url.searchParams.delete("session");
    history.replaceState(null,"",url);
  }
  async function openSession(node:string,mode:Mode="normal"){
    const next=await request<Activity>("/session/"+node+"/"+mode,token);
    const url=new URL(location.href);
    url.searchParams.set("session",node+":"+mode);
    history.replaceState(null,"",url);
    setSession({node,mode});setActivity(next);setFeedback(undefined);setScreen("lesson");
    view.current?.scrollTo({top:0});
  }
  const advance=(value="")=>void run(async()=>{
    if(!session||!activity?.key)return;
    if(soundCues) sound.current=prepareLessonSound(sound.current);
    const result=await request<{next:Activity;feedback:Feedback|null}>("/session/"+session.node+"/"+session.mode,token,"POST",
      {key:activity.key,answer:value});
    setActivity(result.next);setFeedback(result.feedback||undefined);
    if(soundCues && result.feedback) playLessonSound(sound.current, result.feedback.correct ? "correct" : "wrong");
    if(soundCues && result.next.summary?.passed && !result.feedback) playLessonSound(sound.current, "complete");
    if(result.next.summary)setJourney(await request<Journey>("/journey",token));
  });
  const move=()=>void run(async()=>{
    if(!activity?.summary?.passed&&session){await openSession(session.node,session.mode);return;}
    if(journey?.current){await openSession(journey.current.id);return;}
    clearSessionURL();await restore(token);
  });
  const submitProfile=(event:FormEvent)=>{event.preventDefault();void run(async()=>{
    await request("/profile",token,"PUT",profile);
    const [known,english]=await Promise.all([request<Word[]>("/cognates/"+profile.course,token),request<Word[]>("/loanwords/"+profile.course,token)]);
    setLoanwords(english);
    if(known.length){setWords(known);setWordIndex(0);setWordAnswer("");setCheckedWords({});setScreen("cognates");}
    else await restore(token);
  });};
  function deal(learned:Entry[]){
    const tiles=learned.flatMap(item=>[{id:item.id,text:item.roman},{id:item.id,text:meaning(item)}]);
    for(let i=tiles.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[tiles[i],tiles[j]]=[tiles[j],tiles[i]];}
    setCards(tiles);setFlipped([]);setFound([]);setMoves(0);setScreen("game");
  }
  const startGame=()=>void run(async()=>{
    const learned=await request<Entry[]>("/game",token);
    if(learned.length){deal(learned);return;}
    const starter=await request<Entry[]>("/game/intro",token);
    if(!starter.length){deal([]);return;}
    setWarmup(starter);setScreen("warmup");
  });
  const flip=(index:number)=>{
    if(flipped.length>1)return;
    const previous=flipped.length===1?flipped[0]:undefined;
    if(previous===undefined){setFlipped([index]);return;}
    setMoves(moves+1);
    if(cards[previous].id===cards[index].id){
      setFound([...found,cards[index].id]);setFlipped([]);
    }else setFlipped([previous,index]);
  };
  const known=words[wordIndex];
  const goBack=()=>void run(async()=>{clearSessionURL();await restore(token);});
  return <div className={`phone-backdrop ${pagesPreview?"pages-showcase":""}`} data-skin={skin}>
    {pagesPreview&&<aside className="showcase-heritage" aria-label={t("browser_preview")}>
      <Peacock/><div className="showcase-brand">BHASHA</div><p className="showcase-tagline">{t("tagline")}</p>
      <div className="zig"/><p>{t("preview_courses")}</p>
    </aside>}
    <div className="phone-frame"><div className="bhasha-app">
    <main className={`app-view screen-${screen}`} ref={view} aria-busy={busy}>
      {ready&&pagesPreview&&<p className="preview-notice"><strong>{t("browser_preview")}</strong> · {t("local_progress")} · {lang?"AI से बना · मातृभाषी समीक्षा बाकी":"AI-generated, pending native review"}</p>}
      {ready&&pagesPreview&&screen==="start"&&<p><Link href="/audio-samples">{lang?"ऑडियो नमूने":"Audio samples"}</Link></p>}
      {error&&<p role="alert">{t(error as Key)}</p>}
      {!ready&&<section className="launch-splash">
        <SplashMark/><span className="brand">BHASHA</span><p>{t("splash_tagline")}</p>
        <p className="sr-only" role="status">{t("loading")}</p>
      </section>}
      {ready&&screen==="start"&&<section className="welcome"><Peacock/><span className="brand">BHASHA</span><h1>{t("tagline")}</h1><div className="zig"/>
      <button className="language-switch" aria-pressed={!!lang} onClick={()=>setLang(lang?0:1)}>{lang?"English":"हिन्दी"}</button><div className="controls">
        <button className="primary" disabled={busy} onClick={()=>void run(async()=>{await request("/guest",undefined,"POST");await restore();})}>{t("guest")}</button>
        {client&&<button disabled={busy} onClick={()=>void run(async()=>{const result=await client.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin}});if(result.error)throw result.error;})}>{t("google")}</button>}
      </div>{client?<form className="fields" onSubmit={e=>{e.preventDefault();void run(async()=>{
        if(!sent){const result=await client.auth.signInWithOtp({phone});if(result.error)throw result.error;setSent(true);return;}
        const result=await client.auth.verifyOtp({phone,token:otp,type:"sms"});
        if(result.error||!result.data.session)throw new Error("failed");
        const auth=result.data.session.access_token;await request("/merge",auth,"POST");setToken(auth);await restore(auth);
      });}}>
        <label>{t("phone")}<input type="tel" required value={phone} onChange={e=>{setPhone(e.target.value);setSent(false);}}/></label>
        {sent&&<label>{t("code")}<input inputMode="numeric" required value={otp} onChange={e=>setOtp(e.target.value)}/></label>}
        <button disabled={busy}>{t(sent?"verify":"send")}</button>
      </form>:<p className="muted">{t(pagesPreview?"preview_auth":"auth_unavailable")}</p>}</section>}
      {ready&&screen==="onboard"&&<section className="onboarding"><span className="brand">BHASHA</span><h1>{t("start")}</h1><div className="zig"/>
        {!hasTabs&&<button className="language-switch" aria-pressed={!!lang} onClick={()=>setLang(lang?0:1)}>{lang?"English":"हिन्दी"}</button>}
        <form onSubmit={submitProfile}>
        <div className="fields">
          <label>{lang?"हिन्दी में अपने लिए संबोधन":"Hindi gendered wording"}<select value={profile.gender}
            onChange={e=>setProfile({...profile,gender:e.target.value as Profile["gender"]})}>
            <option value="neutral">{lang?"लिंग-रहित":"Gender-neutral"}</option><option value="f">{lang?"स्त्रीलिंग":"Feminine"}</option>
            <option value="m">{lang?"पुल्लिंग":"Masculine"}</option></select></label>
          <label>{t("source")}<select value={profile.source} onChange={e=>setProfile({...profile,source:e.target.value as Profile["source"]})}>
            <option value="hi">{t("hi")}</option><option value="en">{t("en")}</option></select></label>
          <fieldset className="course-options"><legend>{t("course")}</legend>
            {courses.map(c=><label className="course-card" key={c.id}>
              <input type="radio" name="course" value={c.id} checked={profile.course===c.id} onChange={()=>setProfile({...profile,course:c.id})}/>
              <span className="native-course" lang={c.id}>{c.name}</span>
              <span>{c.label[lang]}{c.preview?" · "+t("preview"):""}</span>
              {profile.course===c.id&&<Icon name="chk" size={20}/>}
            </label>)}
          </fieldset>
          <label>{t("reason")}<select value={profile.reason} onChange={e=>setProfile({...profile,reason:e.target.value})}>
            {(["work","college","travel","family","other"] as const).map(k=><option key={k} value={k}>{t(k)}</option>)}</select></label>
          <label>{t("mode")}<select value={profile.mode} onChange={e=>setProfile({...profile,mode:e.target.value})}>
            {(["speak","read","complete"] as const).map(k=><option key={k} value={k}>{t(k)}</option>)}</select></label>
          <label>{t("goal")}<select value={profile.goal} onChange={e=>setProfile({...profile,goal:Number(e.target.value)})}>
            {[5,10,15,20].map(n=><option key={n}>{n}</option>)}</select></label>
        </div><div className="controls"><button className="primary" disabled={busy||!courses.length}>{t("start")}</button></div>
      </form></section>}
      {screen==="cognates"&&known&&<section className="panel narrow"><h1>{lang?"संस्कृत से आए साझा शब्द":"Shared Sanskrit-derived words"}</h1>
        <p>{lang?"साझा हिन्दी शब्द चुनें":"Choose the related Hindi word"}</p><p className="lessonPhrase">
          <span lang={profile.course}>{known.native}</span>

        </p>
        <div className="choices">{[words[(wordIndex+3)%words.length],known,words[(wordIndex+1)%words.length]].sort((a,b)=>a.roman.localeCompare(b.roman)).map(word=>
          <button key={word.roman} aria-pressed={wordAnswer===word.roman} onClick={()=>{
            setWordAnswer(word.roman);
            if(!(wordIndex in checkedWords))setCheckedWords({...checkedWords,[wordIndex]:word.roman===known.roman});
          }}>{word.familiar}</button>)}</div>
        {wordAnswer&&<p role="status">{wordAnswer===known.roman?t("correct"):t("wrong")+" "+known.familiar}</p>}
        {Object.keys(checkedWords).length>=5&&<p role="status">
          {t("familiar_score")} {Object.values(checkedWords).filter(Boolean).length}/{Object.keys(checkedWords).length}
        </p>}
        <div className="controls"><button onClick={()=>{setWordAnswer("");setWordIndex((wordIndex+1)%words.length);}}>{t("next")}</button>
        <button className="primary" disabled={busy} onClick={goBack}>{t("yatra")}</button></div>
        {loanwords.length>0&&<details><summary>{lang?"अंग्रेज़ी से लिए गए शब्द":"English loanwords"}</summary>
          <ul>{loanwords.map(word=><li key={word.roman}>{word.roman} · <span lang={profile.course}>{word.native}</span></li>)}</ul>
        </details>}</section>}
      {ready&&screen==="map"&&learner&&<>
        <h1>{t("yatra")}</h1>
        <div className="journey-chips">
          {([["streak","flame"],["coins","coin"]] as const).map(([key,icon])=>
            <div className={`status-chip ${icon}`} key={key}><Icon name={icon} size={19}/><span className="sr-only">{t(key)} </span>{(journey?.stats||learner.stats)[key]}</div>)}
          <button className="status-chip course-chip" onClick={()=>setSheet("course")} aria-label={t("change_course")}>
            <span lang={profile.course}>{currentCourse?.name||t("course")}</span><Icon name="chev" size={14}/>
          </button>
        </div>
        {journey&&<JourneyPath journey={journey} index={lang} dailyGoal={profile.goal} busy={busy}
          open={(node,mode)=>void run(()=>openSession(node,mode))}/>}
      </>}
      {screen==="play"&&<><h1>{t("khel")}</h1><Jharokha title={t("ghoomar")}>{t("gamePrompt")}</Jharokha>
        <button className="primary" onClick={startGame} disabled={busy}>{t("play_now")}</button>
        <h2 className="section-label">{t("more_games")}</h2>
        <div className="app-group">{gamePreviews.map(game=><div className="app-row" key={game.name[0]}>
          <span className="row-icon"><Icon name={game.icon}/></span>
          <span className="row-text"><strong>{game.name[lang]}</strong><small>{t("later")}</small></span>
        </div>)}</div>
      </>}
      {screen==="culture"&&<>
        <h1>{t("virasat")}</h1><Jharokha title={t("story_today")}>{cultureSections[0].entries[0][lang]}</Jharokha>
        <div className="app-segments">{cultureSections.map((section,index)=><button key={section.label}
          onClick={()=>setCultureSection(index)} aria-pressed={cultureSection===index}>{t(section.label)}</button>)}</div>
        <div className="app-group">{cultureSections[cultureSection].entries.map(title=><div className="app-row" key={title[0]}>
          <span className="row-icon"><Icon name="book"/></span><span className="row-text"><strong>{title[lang]}</strong><small>{t("later")}</small></span>
        </div>)}</div>
      </>}
      {screen==="community"&&<><h1>{t("mandli")}</h1>
        <Jharokha title={t("community_title")}>{t("later")}</Jharokha>
        <div className="app-group"><div className="app-row"><span className="row-icon"><Icon name="me"/></span>
          <span className="row-text"><strong>{t("you")}</strong><small>{learner?.stats.xp||0} {t("xp")}</small></span>
        </div></div>
      </>}
      {screen==="me"&&learner&&<><h1>{t("main_tab")}</h1>
        <div className="app-group app-profile">
          <div className="app-row"><span className="row-icon"><Icon name="me"/></span><div className="row-text"><strong>{t("you")}</strong>
            <small>{(journey?.stats||learner.stats).xp} {t("xp")} · {currentCourse?.label[lang]}{learner.stats.achievement?" · "+t(learner.stats.achievement):""}</small></div></div>
          <button className="app-row" onClick={()=>setScreen("onboard")}><span className="row-icon"><Icon name="goal"/></span>
            <span className="row-text"><strong>{t("settings")}</strong><small>{t("goal")} · {profile.goal}</small></span><Icon name="chev" size={19}/>
          </button>
        </div>
        <div className="app-group app-profile">
          <div className="app-row"><strong className="row-text">{t("theme")}</strong>
            <button className={`diya-switch ${dark?"lit":""}`} onClick={()=>setDark(!dark)} aria-pressed={dark} aria-label={t("theme")}><i/><b/></button></div>
          <label className="app-row"><strong className="row-text">{t("font")}</strong><select value={size} onChange={e=>setSize(Number(e.target.value))}>
            {[16,18,20,22].map(n=><option key={n}>{n}</option>)}</select></label>
          <label className="app-row"><strong className="row-text">{lang?"पाठ की ध्वनि":"Lesson sounds"}</strong>
            <input type="checkbox" checked={soundCues} onChange={e=>{
              const on=e.target.checked;
              localStorage.setItem("bhasha.sound-cues",on?"on":"off");setSoundCues(on);
              if(!on && sound.current)void sound.current.suspend().catch(()=>{});
            }}/></label>
          <label className="app-row"><strong className="row-text">{lang?"बोलने का अभ्यास":"Speaking practice"}</strong>
            <input type="checkbox" checked={speaking} onChange={e=>{
              const on=e.target.checked;
              localStorage.setItem("bhasha.speaking",on?"on":"off");setSpeaking(on);
            }}/></label>
          <div className="app-row"><strong className="row-text">{t("interface_language")}</strong>
            <button onClick={()=>setLang(lang?0:1)} aria-pressed={!!lang}>{lang?"English":"हिन्दी"}</button></div>
        </div>
        <h2 className="section-label">{t("app_colours")}</h2>
        <div className="app-segments">{(["gulabi","kesariya"] as const).map(option=><button key={option}
          onClick={()=>setSkin(option)} aria-pressed={skin===option}>{t(option)}</button>)}</div>
        <h2 className="section-label">{t("offline_packs")}</h2>
        <div className="app-group app-profile">{courses.filter(course=>!course.preview).map(course=><div className="app-row" key={course.id}>
          <span className="row-icon"><Icon name="book"/></span><span className="row-text"><strong>{course.label[lang]}</strong>
            <small>{t("later")}</small></span>
        </div>)}</div>
        <div className="controls">
          {!token&&client&&<button onClick={()=>setScreen("start")}>{t("sign_in_account")}</button>}
          {token&&client&&<button onClick={()=>void run(async()=>{await client.auth.signOut();setToken(undefined);setLearner(null);setScreen("start");})}>{t("signout")}</button>}
          <button onClick={()=>{if(confirm(t("confirmErase")))void run(async()=>{await request("/me",token,"DELETE");await client?.auth.signOut();setToken(undefined);setLearner(null);setScreen("start");});}}>{t("erase")}</button>
        </div>
        {journey&&<Passport stamps={journey.stamps} index={lang}/>}
      </>}
      {screen==="lesson"&&activity&&<GuidedSession
        key={activity.key||activity.node+"-"+activity.mode+"-summary"} activity={activity}
        index={instruction} ui={lang} course={profile.course} gender={profile.gender} streak={journey?.stats.streak||0} busy={busy}
        speaking={speaking} feedback={feedback} quit={goBack} send={advance} move={move} dismiss={()=>{
          if(soundCues&&activity.summary?.passed)playLessonSound(sound.current,"complete");
          setFeedback(undefined);
        }}/>}
      {screen==="warmup"&&<section><h1>{t("ghoomar")}</h1><p className="muted">{t("ghoomar_intro")}</p>
        <div className="app-group">{warmup.map(entry=><div className="app-row" key={entry.id}>
          <span className="row-icon"><Icon name="kolam"/></span><span className="row-text">
            <strong>{entry.roman} · {entry.meaning[instruction]}</strong><small>{t(entry.status)}</small>
          </span>
        </div>)}</div><div className="controls"><button className="primary" onClick={()=>deal(warmup)}>{t("ghoomar_ready")}</button></div>
      </section>}
      {screen==="game"&&<section><div className="game-heading"><h1>{t("ghoomar")}</h1><span className="status-chip">{t("moves")} {moves}</span></div>
        <p className="muted">{t(matchOptions?"gamePrompt":"gameEmpty")}</p>
        <div className="tiles memory-grid">{cards.map((card,index)=>{
          const matched=found.includes(card.id);
          const visible=matched||flipped.includes(index);
          return <button key={index} className={`memory-card ${visible?"flipped":""} ${matched?"matched":""}`}
            disabled={visible||flipped.length===2} onClick={()=>flip(index)} aria-label={visible?card.text:t("card")+" "+(index+1)}>
            <span className="memory-inner" aria-hidden="true">
              <span className="memory-back"><Icon name="kolam" size={31}/></span><span className="memory-front">{card.text}</span>
            </span>
          </button>;
        })}</div>
        {matchOptions>0&&found.length*2===matchOptions&&<p className="game-won" role="status"><Icon name="chk"/>{t("gameDone")}</p>}
        <div className="controls"><button onClick={()=>setScreen("play")}>{t("khel")}</button>
          {matchOptions>0&&<button className="primary" onClick={startGame} disabled={busy}>{t("restart")}</button>}</div>
      </section>}
    </main>
    {hasTabs&&<nav className="app-tabs" aria-label={t("main_tab")}>
      <span className="tab-indicator" style={{transform:`translateX(${activeTab*100}%)`}} aria-hidden="true"><svg viewBox="0 0 40 12"><path d="M2 12C2 5 10 1 20 1s18 4 18 11z"/></svg></span>
      {tabs.map((tab,index)=><button key={tab.screen} aria-current={activeTab===index?"page":undefined} disabled={busy}
        onClick={tab.screen==="map"?goBack:()=>setScreen(tab.screen)}><Icon name={tab.icon} size={25}/><span>{t(tab.label)}</span></button>)}
    </nav>}
    {sheet==="course"&&<Sheet title={t("change_course")} close={()=>setSheet(null)}><div className="app-group">
      {courses.map(course=><button className="app-row" key={course.id} onClick={()=>{
        setProfile({...profile,course:course.id});setSheet(null);setScreen("onboard");
      }}><span className="row-icon"><Icon name="book"/></span><strong className="row-text">{course.label[lang]}</strong>
        <span lang={course.id}>{course.name}</span>{profile.course===course.id&&<Icon name="chk" size={18}/>}</button>)}
    </div></Sheet>}
  </div></div></div>;
}
