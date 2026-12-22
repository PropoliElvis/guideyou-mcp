"use strict";
const el=id=>document.getElementById(id);
const show=(id,visible)=>{el(id).hidden=!visible;};
const text=(id,value)=>{el(id).textContent=value;};
async function start() {
const {demo}=await (await fetch("/mode")).json();
if(demo){
  document.querySelector("header small").textContent="Synthetic demo";
  document.querySelector("#intro p").textContent="Try a fictional walk in Example Bay with one generated blue gate illustration. No Studio account or uploads.";
  document.querySelector("#intro ol + code + button + p").textContent="Save, then authenticate from your AI app. Keep the approval page open.";
  document.querySelector("#account h1").textContent="Connect the demo publisher";
  el("photos").parentElement.hidden=true;
  text("count","One generated blue gate illustration. No personal photos.");
  const notes=document.querySelectorAll("#choose p");
  notes[1].textContent="Your AI can use this synthetic publisher and picture to prepare a fictional walk. Use only sample data.";
  notes[2].textContent="Your demo draft disappears when you disconnect or the session expires.";
  text("save","Save temporary demo");
  text("draft","Review fictional walk →");
}
const key=location.hash.slice(1) || (location.pathname==="/connect" && sessionStorage.getItem("guideyou-flow"));
let timer,reviewId,urls=[];
const endpoint=location.origin+"/mcp";
text("endpoint",endpoint);
el("copy").onclick=async()=>{await navigator.clipboard.writeText(endpoint);text("copy","Copied");};
async function send(action,data={}){
  const photo=data instanceof File;
  const headers={"X-GuideYou-Flow":key,"Content-Type":photo?"application/octet-stream":"application/json"};
  if(photo)headers["X-Photo-Format"]=data.name.split(".").pop().toLowerCase();
  const res=await fetch("/control/"+action,{method:"POST",headers,body:photo?data:JSON.stringify(data)});
  if(!res.ok){
    if(res.status===410){clearInterval(timer);sessionStorage.removeItem("guideyou-flow");}
    throw new Error(({401:"Check your temporary Studio email and password.",410:"Session ended. Authenticate again from your AI app.",
      413:"Choose up to 250 pictures, under 48 MB each and 800 MB total.",429:"Too many attempts. Start a new connection."})[res.status]||
      "Connection interrupted. Cancel and authenticate again.");
  }
  return res.json();
}
function guarded(action){
  return async e=>{
    e?.preventDefault();
    text("error","");
    const button=e?.currentTarget?.querySelector("button")||e?.currentTarget;
    if(button)button.disabled=true;
    try{await action();}
    catch(err){text("error",err.message);}
    finally{if(button)button.disabled=false;}
  };
}
function files(){
  return [...el("photos").files].sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true}));
}
el("photos").onchange=()=>{
  urls.forEach(url=>URL.revokeObjectURL(url));
  urls=files().map(file=>URL.createObjectURL(file));
  el("preview").replaceChildren(...urls.map((url,i)=>{
    const img=new Image();img.src=url;img.alt="Photo "+(i+1);img.loading="lazy";return img;
  }));
  text("count",urls.length+" photos in filename order");
};
async function refresh(){
  const s=await send("status");
  show("account",!s.authorized);show("active",s.authorized);
  text("client","Request from "+s.client+" · "+s.callback+"\nContinue only if you started this connection.");
  show("signin",!s.profiles && !demo);show("choose",!!s.profiles);
  if(s.profiles)el("profile").replaceChildren(...s.profiles.map(p=>new Option(p.name,p.id)));
  if(!s.authorized)return;
  text("disconnect","Disconnect AI");
  if(s.connected){
    show("callback",false);
    text("heading",s.draft?"Draft saved":"Connected to "+s.profile);
    text("status",s.draft?(demo?"Your temporary demo is ready.":"Open Studio with the same publisher profile to review your tour."):
      s.count+" photos · Keep this tab open to approve your draft. Return to your AI app and ask it to build your tour.");
  }
  show("draft",!!s.draft);
  if(s.draft)el("draft").href=s.draft;
  show("decision",!!s.review);
  if(s.review){
    const r=s.review;
    reviewId=r.id;
    text("summary",r.title+" · $"+(r.priceUsdCents/100).toFixed(2)+" USD\n"+r.assigned+" photos · "+r.generated+" generated recordings\n"+
      r.stops.map(step=>step.number+". "+step.title).join("\n")+"\nExcluded photos: "+(r.approvedSkips.map(x=>x.photoId+" ("+x.reason+")").join(", ")||"None"));
  }
  if(!timer)timer=setInterval(guarded(refresh),1500);
}
el("signin").onsubmit=guarded(async()=>{
  const credentials={email:el("email").value,password:el("password").value};
  el("password").value="";
  await send("login",credentials);await refresh();
});
el("connect").onclick=guarded(async()=>{
  const photos=files(),profileId=el("profile").value;
  if(photos.length>250||photos.some(p=>p.size>48*1024**2)||photos.reduce((sum,p)=>sum+p.size,0)>800*1024**2)
    throw new Error("Choose up to 250 photos, 48 MB each and 800 MB total.");
  el("photos").disabled=el("profile").disabled=true;
  for(const [i,p] of photos.entries()){
    text("connect","Preparing photo "+(i+1)+" of "+photos.length);
    await send("photo",p);
  }
  const {callback}=await send("connect",{profileId,consent:true,count:photos.length});
  if(new URL(callback).origin===location.origin && new URL(callback).pathname==="/oauth/callback"){
    const response=await fetch(callback,{redirect:"error"});
    if(!response.ok)throw new Error("Connection expired. Ask Codex to reconnect.");
    await refresh();
    return;
  }
  el("callback").href=callback;show("callback",true);
  text("status","Click Return to the AI app within one minute. Keep this tab open to approve the draft.");
  await refresh();
});
for(const id of ["save","decline"])el(id).onclick=guarded(async()=>{
  await send("decide",{id:reviewId,save:id==="save"});show("decision",false);
});
el("disconnect").onclick=guarded(async()=>{
  await send("disconnect");sessionStorage.removeItem("guideyou-flow");location.replace("/");
});
if(key){
  sessionStorage.setItem("guideyou-flow",key);history.replaceState(null,"","/connect");
  show("intro",false);show("disconnect",true);guarded(refresh)();
}

}
start().catch(()=>{document.getElementById("error").textContent="Could not open GuideYou. Reconnect from your AI app.";});
