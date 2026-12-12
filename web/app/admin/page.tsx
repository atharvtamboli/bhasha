"use client";
import { useState } from "react";
import Link from "next/link";

const labels={
  title:"Content review", key:"Reviewer key", queue:"Load review queue", save:"Save item", remove:"Delete item",
  item:"Lexical item JSON", new:"New item", csv:"Import CSV", tts:"Generate synthetic audio", upload:"Upload audio",
  record:"Record", stop:"Stop recording", consent:"I have permission to publish this recording.", saved:"Saved", removeAudio:"Remove published audio",
  failed:"Action failed", review:"Pending review only", confirm:"Delete this item and its learning progress?",
  status:"Review status",
};
const blank={id:"",course:"ta",unit:1,order:1,meaning:["",""],native:"",roman:"",familiar:"",usage:["",""],status:"draft", register:"spoken"};
type Item=typeof blank & {audio?:string};
export default function Admin(){
  if(process.env.NEXT_PUBLIC_PAGES_PREVIEW === "1"){
    return <main><h1>Content review</h1><p>Content review is available in the hosted application.</p>
      <Link href="/">Open the learner preview</Link></main>;
  }
  return <Editor/>;
}

function Editor(){
  const [key,setKey]=useState("");
  const [items,setItems]=useState<Item[]>([]);
  const [source,setSource]=useState("");
  const [selected,setSelected]=useState<Item>();
  const [message,setMessage]=useState("");
  const [pending,setPending]=useState(true);
  const [permission,setPermission]=useState(false);
  const [recorder,setRecorder]=useState<MediaRecorder>();
  async function api(path:string,method="GET",body?:FormData|string){
    const result=await fetch("/service/admin"+path,{method,headers:{"x-editor-key":key,...(typeof body==="string"?{"Content-Type":"application/json"}:{})},body});
    if(!result.ok)throw new Error(String(result.status));
    return result.json();
  }
  const refresh=async()=>setItems(await api("/items"));
  async function task(fn:()=>Promise<void>){try{await fn();setMessage(labels.saved);}catch{setMessage(labels.failed);}}
  function choose(item:Item){setSelected(item);setSource(JSON.stringify(item,null,2));setPermission(false);}
  async function upload(item:Item,file?:Blob){
    const body=new FormData();
    if(file){body.set("recording",file,"recording");body.set("consent","true");}
    await task(async()=>{choose(await api("/audio/"+item.id,"POST",body));await refresh();});
  }
  async function record(item:Item){
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    try{
      const media=new MediaRecorder(stream);const parts:Blob[]=[];
      media.ondataavailable=event=>parts.push(event.data);
      media.onstop=()=>{stream.getTracks().forEach(track=>track.stop());setRecorder(undefined);void upload(item,new Blob(parts,{type:media.mimeType}));};
      media.start();setRecorder(media);
      setTimeout(()=>{if(media.state==="recording")media.stop();},30000);
    }catch(error){stream.getTracks().forEach(track=>track.stop());throw error;}
  }
  return <main><h1>{labels.title}</h1>
    <form className="controls" onSubmit={e=>{e.preventDefault();void task(refresh);}}>
      <label>{labels.key}<input type="password" value={key} onChange={e=>setKey(e.target.value)} required/></label><button>{labels.queue}</button>
    </form><p role="status">{message}</p>
    <div className="controls"><button disabled={!!recorder} onClick={()=>choose(blank)}>{labels.new}</button>
      <label><span><input type="checkbox" checked={pending} onChange={e=>setPending(e.target.checked)}/> {labels.review}</span></label>
      <label>{labels.csv}<input type="file" accept=".csv" onChange={e=>{const file=e.target.files?.[0];if(!file)return;
        void task(async()=>{const body=new FormData();body.set("data",file);await api("/import","POST",body);await refresh();});}}/></label></div>
    <div className="choices">{items.filter(item=>!pending||item.status!=="native_verified").map(item=><button key={item.id}
      disabled={!!recorder} onClick={()=>choose(item)}>{item.id} · {item.roman} · {item.status}</button>)}</div>
    {selected&&<section className="panel"><label>{labels.item}<textarea rows={16} value={source} onChange={e=>setSource(e.target.value)}/></label>
      <label>{labels.status}<select key={selected.id} defaultValue={selected.status} onChange={e=>{
        try {setSource(JSON.stringify({...JSON.parse(source),status:e.target.value},null,2));}
        catch {setMessage(labels.failed);}
      }}>
        {["draft","ai_generated","linguist_reviewed","native_verified"].map(status=><option key={status}>{status}</option>)}
      </select></label>
      <div className="controls"><button disabled={!!recorder} onClick={()=>void task(async()=>{choose(await api("/items","PUT",source));await refresh();})}>{labels.save}</button>
        {selected.id&&<><button disabled={!!recorder} onClick={()=>{if(confirm(labels.confirm))void task(async()=>{await api("/items/"+selected.id,"DELETE");await refresh();setSelected(undefined);});}}>{labels.remove}</button>
        <button disabled={!!recorder} onClick={()=>void upload(selected)}>{labels.tts}</button></>}</div>
      {selected.audio&&<div className="controls"><audio controls src={"/service"+selected.audio}/>
        <button disabled={!!recorder} onClick={()=>void task(async()=>{choose(await api("/audio/"+selected.id,"DELETE"));await refresh();})}>{labels.removeAudio}</button></div>}
      {selected.id&&<><label><span><input type="checkbox" disabled={!!recorder} checked={permission} onChange={e=>setPermission(e.target.checked)}/> {labels.consent}</span></label>
        <button disabled={!permission} onClick={()=>recorder?recorder.stop():void task(()=>record(selected))}>{recorder?labels.stop:labels.record}</button>
        <label>{labels.upload}<input type="file" accept="audio/*" disabled={!permission||!!recorder}
          onChange={e=>{const file=e.target.files?.[0];if(file)void upload(selected,file);}}/></label></>}
    </section>}
  </main>;
}

