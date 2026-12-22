import { randomUUID } from "node:crypto";
import sharp from "sharp";

export function demoSession(){
  return {profiles:[{id:randomUUID(),name:"Demo Publisher"}]};
}

function gate(){
  return sharp(Buffer.from(`<svg width="720" height="480" xmlns="http://www.w3.org/2000/svg">
    <rect width="720" height="480" fill="#bae6fa"/>
    <circle cx="135" cy="90" r="42" fill="#ffe693"/>
    <path fill="#71aa72" d="M0 240H720V480H0Z"/>
    <path fill="#efe0b0" d="M300 240H420L610 480H110Z"/>
    <path stroke="#154997" stroke-width="48" fill="none" d="M230 316V195a130 130 0 0 1 260 0V316"/>
    <path stroke="#2264bc" stroke-width="14" fill="none" d="M230 310H490V192H230ZM280 192V310M335 192V310M390 192V310M445 192V310"/>
  </svg>`)).png().toBuffer();
}

// All demo state is local to a single consent flow. No network or database.
export function demoConnection(profile,studio){
  const draftId=randomUUID();
  const city={id:randomUUID(),name:"Example Bay",country:"Fictional"};
  const path="/admin/tours/"+draftId;
  const rows=[];
  let tour;
  function review(){
    return ["FICTIONAL DEMO • disappears on disconnect",tour.title,tour.description,
      ...rows.map((row,i)=>(i+1)+". "+row.title+"\n"+row.instructionText)].join("\n\n");
  }
  function demoApi(route,body,method){
    if(route==="/admin/profiles")return [profile];
    if(route==="/cities")return [city];
    if(route.startsWith("/tours?"))return [];
    if(route.startsWith("/admin/tours?"))return tour?[tour]:[];
    if(route.startsWith("/admin/media/drafts/"))return {url:"https://example.invalid/"+randomUUID()};
    if(route==="/admin/tours" && body.draftId===draftId && !tour){
      tour={...body,id:draftId,isPublished:false,stages:[],routeWaypoints:[]};
      return tour;
    }
    if(route===path)return tour;
    if(route===path+"/walk-steps"){
      const to=body.useEnd?"end":body.fromId==="meeting"?"start":randomUUID();
      if(to!=="end" && to!=="start"){
        const {lat,lng}=body.points.at(-1);
        tour.stages.push({id:to,title:body.title,anchorLat:lat,anchorLng:lng});
      }
      for(const p of body.points.slice(0,-1))tour.routeWaypoints.push({...p,fromAnchorId:body.fromId,toAnchorId:to});
      rows.push({id:body.draftId,title:body.title,segmentFromId:body.fromId,segmentToId:to,
        imageAssetKeys:body.photos,audioAssetKey:body.audio,instructionText:body.instructionText,
        guideCue:body.times.length?{photoTimeline:body.times.map((atMs,i)=>({atMs,photoNumber:i+1}))}:null});
      return {final:body.useEnd};
    }
    if(route===path+"/experience-steps")return rows;
    if(method==="PATCH"){
      const row=rows.find(r=>route===path+"/experience-steps/"+r.id);
      if(row){row.preview=body.preview;return row;}
    }
    throw new Error("Unsupported demo operation");
  }
  return {profile,studio,draftId,demoApi,review,image:gate()};
}
