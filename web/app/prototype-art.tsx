import { ReactNode, useEffect, useRef } from "react";

const paths = {
  book:"M4 5.5C4 4.7 4.7 4 5.5 4H12v16H5.5c-.8 0-1.5-.7-1.5-1.5zM20 5.5c0-.8-.7-1.5-1.5-1.5H12v16h6.5c.8 0 1.5-.7 1.5-1.5z",
  game:"M6 9h12a3 3 0 013 3v2a3 3 0 01-5.2 2L14 14h-4l-1.8 2A3 3 0 013 14v-2a3 3 0 013-3zM8 11v3M6.5 12.5h3M16 12h.01M18 13.5h.01",
  arch:"M5 21V11a7 7 0 0114 0v10M9 21v-8a3 3 0 016 0v8M3 21h18",
  ppl:"M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 2.7-5 6-5s6 2 6 5M16 11a2.5 2.5 0 100-5M17 15c2.5 0 4 1.7 4 4",
  me:"M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  chk:"M5 12.5l4.5 4.5L19 7.5", x:"M6 6l12 12M18 6L6 18", chev:"M9 6l6 6-6 6",
  lock:"M8 11V8a4 4 0 018 0v3M6 11h12v9H6zM12 14v3",
  chest:"M4 10a8 8 0 0116 0v9H4zM4 14h16M12 12v4",
  goal:"M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z",
  kolam:"M12 3l9 9-9 9-9-9zM12 8l4 4-4 4-4-4z",
  lamp:"M12 3c2 3 3 4.5 3 6.5a3 3 0 01-6 0C9 7.5 10 6 12 3zM5 14h14l-2 6H7z",
  star8:"M12 2l2.2 4.8 4.8-2.2-2.2 4.8L22 12l-5.2 2.6 2.2 4.8-4.8-2.2L12 22l-2.2-4.8-4.8 2.2 2.2-4.8L2 12l5.2-2.6L5 4.6l4.8 2.2z",
  heart:"M12 20s-7-4.4-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.6-7 10-7 10z",
  flame:"M12 2c3 4 5 6.5 5 10a5 5 0 01-10 0c0-3.5 2-6 5-10z",
  coin:"M12 21a9 9 0 100-18 9 9 0 000 18zM12 17a5 5 0 100-10 5 5 0 000 10z",
};
export type IconName = keyof typeof paths;

export function Icon({name,size=24}:{name:IconName;size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

export function Peacock() {
  return <svg className="peacock" viewBox="0 0 120 120" aria-hidden="true">
    {Array.from({length:7},(_,index)=>{
      const degrees=-60+index*20;
      const angle=degrees*Math.PI/180;
      const x=60+Math.sin(angle)*46;
      const y=70-Math.cos(angle)*46;
      return <g key={index}><line x1="60" y1="70" x2={x} y2={y} stroke="var(--green)" strokeWidth="1.5"/>
        <ellipse cx={x} cy={y} rx="8" ry="11" fill="var(--green)" transform={`rotate(${degrees} ${x} ${y})`}/>
        <circle cx={x} cy={y} r="4.5" fill="var(--gold)"/><circle cx={x} cy={y} r="2.2" fill="var(--peacock)"/></g>;
    })}
    <ellipse cx="60" cy="88" rx="17" ry="21" fill="var(--peacock)"/><path d="M53 72C51 58 55 48 60 42C65 48 69 58 67 72Z" fill="var(--peacock)"/>
    <circle cx="60" cy="40" r="8" fill="var(--peacock)"/><path d="M65 38l9 3-9 3z" fill="var(--gold)"/><circle cx="63" cy="38" r="2" fill="#fff"/>
  </svg>;
}

export function SplashMark(){
  return <div className="splash-mark" aria-hidden="true">
    <svg className="splash-kolam" viewBox="0 0 120 120" fill="none">
      <path pathLength="1" d="M60 14C80 34 80 34 106 60C80 86 80 86 60 106C40 86 40 86 14 60C40 34 40 34 60 14Z"/>
      <path pathLength="1" d="M60 34C70 44 70 44 86 60C70 76 70 76 60 86C50 76 50 76 34 60C50 44 50 44 60 34Z"/>
      <path pathLength="1" d="M60 48l12 12-12 12-12-12z"/>
    </svg>
    <Peacock/>
  </div>;
}

export function Jharokha({title, children}:{title:string;children:ReactNode}) {
  return <section className="jharokha">
    <svg viewBox="0 0 300 160" preserveAspectRatio="none" aria-hidden="true">
      <path d="M20 160V84Q20 60 40 56Q60 52 70 34Q82 12 150 6Q218 12 230 34Q240 52 260 56Q280 60 280 84V160Z" fill="var(--sand)" stroke="var(--gold)" strokeWidth="2.5"/>
      <path d="M32 160V86Q32 68 48 64Q68 58 80 40Q92 22 150 16Q208 22 220 40Q232 58 252 64Q268 68 268 86V160" fill="none" stroke="var(--gold)"/>
    </svg>
    <div className="jharokha-text"><h2>{title}</h2><p>{children}</p></div>
  </section>;
}

export function Sheet({title, close, children}:{title:string;close:()=>void;children:ReactNode}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const element=dialog.current;
    element?.showModal();
    return ()=>{if(element?.open)element.close();};
  },[]);
  return <dialog className="app-sheet" ref={dialog} aria-labelledby="sheet-title" onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="sheet-content">
      <div className="sheet-heading"><h2 id="sheet-title">{title}</h2><button className="icon-button" onClick={close} aria-label="Close"><Icon name="x"/></button></div>
      {children}
    </div>
  </dialog>;
}
