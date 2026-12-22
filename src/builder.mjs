import { assessment, briefs, checkAttractions, guide, passage, role } from "./attractions.mjs";
import { narration, renderSpeech } from "./speech.mjs";
import { source, wayfinding, interlude, validateStory } from "./research.mjs";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import { z } from "zod";
import { accessOptions, admissionOptions, audienceConflict, categoryIds, equipmentOptions,
  languageCodes, practicalFields, tourTextLimits, visitOptions, currencyCodes, createTourBodySchema } from "./validation.mjs";

const number = z.number().int().positive();
const text = z.string().trim().min(1);
const list = values => z.array(z.enum(values));
const cost = z.object({currency:z.enum(currencyCodes), amount:number.nullable().describe("Local minor units, whole JPY/KRW"), estimated:z.boolean()});
const visit = z.object({
  times:list(visitOptions.times), seasons:list(visitOptions.seasons), months:list(visitOptions.months),
  audience:list(visitOptions.audience), tip:z.string().max(240),
  admission:z.enum(admissionOptions).optional(),
  fees:z.array(cost.extend({venue:text, optional:z.boolean(), notes:z.string(), url:z.string()})).optional(),
  fare:cost.optional(), equipment:list(equipmentOptions).optional(), otherEquipment:text.optional(),
  practical:z.object(Object.fromEntries(practicalFields.map(field=>[field,text.max(600).optional()]))).strict().optional(),
  wheelchair:z.enum(accessOptions.wheelchair).optional(), difficulty:z.enum(accessOptions.difficulty).optional(),
  terrain:list(accessOptions.terrain).optional(), facilities:list(accessOptions.facilities).optional(),
  accessNote:text.optional(), transport:z.enum(accessOptions.transport).optional(), modes:list(accessOptions.modes).optional(),
  otherMode:text.optional(), transportNote:text.optional(),
}).strict();
const point = p => ({lat:+p.lat.toFixed(7),lng:+p.lng.toFixed(7)});
const local = {destructiveHint:false,openWorldHint:false};
const read = {readOnlyHint:true,openWorldHint:false};
function check(value, message) { if (!value) throw new Error(message); }
function summarize(plan,photoCount) {
  const used = new Set(plan.steps.flatMap(s=>s.photos.map(p=>p.photoId)));
  const unused = Array.from({length:photoCount},(_,i)=>i+1).filter(id=>!used.has(id));
  const last = plan.steps.at(-1);
  return {
    planId:plan.id, title:plan.info.title, categories:plan.info.categories, priceUsdCents:plan.info.priceUsdCents,
    sourcePhotos:photoCount, assigned:used.size, unused,
    stops:plan.steps.map((s,i)=>({number:i+1,title:s.title,arrival:s.arrival,
      directions:s.photos.filter(p=>p.role==="direction").map(p=>p.photoId),
      photos:s.photos.map(p=>p.photoId),audio:!!s.audioId || !!s.recording, durationMs:s.recording?.durationMs, attractions:s.attractions, cityStory:s.interlude?.text, sources:s.research?.sources})),
    endsAtFinalPin:!!last && same(point(last.arrival),point(plan.info.endPoint)),
    savedSteps:plan.saved, draft:plan.created ? "/tours/"+plan.id : null,
  };
}

export function registerBuilder({plans=new Map(),sourceMedia,tool,api,anchor,pin,uuid,profile,approve,draftId,studio=""}) {
  const {inventory, landscape, mediaUploader, photoCount}=sourceMedia;
  const report=plan=>summarize(plan,photoCount);
  const media = mediaUploader(api);

  function get(id) {
    const plan = plans.get(id);
    check(plan,"Unknown plan. Use the same MCP session.");
    return plan;
  }
  tool("studio_source_inventory", {
    description:"Start here. Lists available media, supported tour choices and review progress. Source files are selected only by the publisher at launch.",
    inputSchema:{},annotations:read,
  },async()=>({...inventory(),categories:categoryIds,visitOptions,accessOptions,admissionOptions,equipmentOptions,practicalFields,
    maxPerStep:12,price:"USD cents. Get publisher approval. Paid drafts cannot be published yet."}));

  tool("plan_studio_tour", {
    description:"Prepare full Studio details in memory. Use verified anchors. First category is primary. Use reviewed landscape promo images. No upload or Studio write yet.",
    inputSchema:{
      creatorProfileId:uuid,cityId:uuid,title:text.max(tourTextLimits.title),subtitle:text.max(tourTextLimits.subtitle),
      description:text.max(tourTextLimits.description),highlightsSummary:text,originalLanguage:z.enum(languageCodes),
      categories:list(categoryIds).min(1).max(3),adultsOnly:z.boolean(),durationMinutes:number.max(1440),
      distanceMeters:z.number().int().nonnegative(),priceUsdCents:z.number().int().nonnegative(),
      visitDetails:visit, meetingPoint:anchor,startPoint:anchor,endPoint:anchor,
      coverPhotoId:number.optional(),gallery:z.array(z.object({photoId:number,caption:text})).max(12).default([]),
      previewAudioId:number.optional(),
    },annotations:local,
  },async({coverPhotoId,gallery,previewAudioId,...details})=>{
    if (profile) check(details.creatorProfileId===profile.id,"Use the connected publisher profile.");
    const info = createTourBodySchema.parse(details);
    check(!audienceConflict(info.adultsOnly,info.visitDetails),"Resolve the 18+ audience conflict.");
    check(!landscape.size || coverPhotoId,"Choose a landscape cover from the reviewed photos.");
    const { reviewed,audio } = inventory();
    for (const id of [coverPhotoId,...gallery.map(p=>p.photoId)].filter(Boolean))
      check(reviewed.includes(id) && landscape.has(id),"Select a reviewed landscape image instead of photo "+id+".");
    check(!previewAudioId || previewAudioId<=audio.length,"Unknown preview recording.");
    check(!draftId || !plans.size,"One draft per session. Reconnect for another draft.");
    const id = draftId ?? randomUUID();
    plans.set(id,{id,info,coverPhotoId,gallery,previewAudioId,steps:[],research:new Map(),saved:0});
    return {planId:id,details:info,coverPhotoId,gallery};
  });

  tool("research_walk_step",{
    description:"Before writing any attraction narration or free voice step, use your web search to verify facts, then record source links, notes and a visual classification of every photo in walking order. Recheck unclear turns with the creator. No external fetching by this tool. "+guide,
    inputSchema:{planId:uuid,number,sources:z.array(source).min(1).max(10),
      photos:z.array(assessment).max(12)},
    annotations:local,
  },async({planId,number:index,...research})=>{
    const plan=get(planId);
    check(!plan.busy && !plan.locked,"This plan has already started saving.");
    const {reviewed}=inventory();
    check(research.photos.every(p=>reviewed.includes(p.photoId)),"Review all photos before classification.");
    const attractions=briefs(research);
    plan.research.set(index,research);
    return {number:index,attractions,guide,directionPhotos:research.photos.filter(p=>p.role==="direction"),sources:research.sources};
  });

  tool("render_free_speech",{
    description:"Render an English macOS Samantha preview with measured picture cues. Review returned script, sources, direction checks and duration. Changing the step requires rendering again.",
    inputSchema:{planId:uuid,number},annotations:local,
  },async({planId,number:index})=>{
    const plan=get(planId);
    const step=plan.steps[index-1];
    check(!plan.busy && !plan.locked && step?.freeSpeech && step.research===plan.research.get(index),"Plan this step again with current research and freeSpeech enabled.");
    step.recording??=await renderSpeech(step);
    return {script:step.script,durationMs:step.recording.durationMs,sources:step.research.sources,
      cues:step.photos.map((p,i)=>({photoId:p.photoId,atMs:step.recording.times[i],direction:p.wayfinding}))};
  });

  tool("plan_walk_step", {
    description:"Append or replace a numbered step before saving. Group photos by place, including wayfinding views BEFORE arrival. Write original spoken instructions for each, without picture markers. Studio markers are automatic. Use opening only for meeting to start. Last arrival must equal the end pin.",
    inputSchema:{planId:uuid,number,opening:z.boolean().default(false),title:text.max(150),arrival:pin,
      waypoints:z.array(pin).max(499).default([]),introduction:text,closing:text.optional(),
      photos:z.array(z.object({photoId:number,role,narration:text.describe("Short visible lead-in for this picture"),passages:z.array(passage).max(8).optional().describe("For landmark and detail images, split the researched story across matching pictures, in spoken order."),wayfinding:wayfinding.optional(),
        atMs:z.number().int().nonnegative().max(2147483647).optional()})).max(12),
      freeSpeech:z.boolean().default(false),interlude:interlude.optional(),audioId:number.optional(),teaser:text.max(180).optional(),
      previewPictures:z.array(number).max(3).default([]).describe("One-based positions in this step, with teaser"),
    },annotations:local,
  },async({planId,number:index,...step})=>{
    const plan = get(planId);
    check(!plan.busy && !plan.locked && index<=plan.steps.length+1,"Use consecutive step numbers before saving.");
    check(!step.opening || (index===1 && !step.waypoints.length && same(point(step.arrival),point(plan.info.startPoint))),
      "Opening must go directly from meeting to start.");
    check(!step.audioId || step.audioId<=inventory().audio.length,"Unknown recording.");
    const seen = new Set();
    const {reviewed} = inventory();
    for (const [i,p] of step.photos.entries()) {
      check(reviewed.includes(p.photoId),"Review photo "+p.photoId+" first.");
      check(!seen.has(p.photoId),"Duplicate photo within a step.");
      seen.add(p.photoId);
      check(step.audioId ? p.atMs!==undefined && (!i || p.atMs>step.photos[i-1].atMs) : p.atMs===undefined,
        "Provide increasing recording cue times only with audio.");
    }
    check(!step.previewPictures.length || (step.teaser && step.previewPictures.every(n=>n<=step.photos.length)
      && new Set(step.previewPictures).size===step.previewPictures.length),"Check teaser and preview picture numbers.");
    if(step.freeSpeech || step.interlude || plan.research.has(index) || step.photos.some(p=>p.wayfinding || p.passages?.length || (!step.audioId && ["landmark","detail"].includes(p.role)))) {
      check(!step.freeSpeech || (!step.audioId && plan.info.originalLanguage==="en"),"Free preview uses English and replaces manual audio.");
      step.research=plan.research.get(index);
      validateStory(step,step.research);
      step.attractions=checkAttractions({...step,language:plan.info.originalLanguage},step.research);
    }
    const script=narration(step);
    check((script.match(/\(picture\s+\d+\)/gi)??[]).length===step.photos.length,"Remove manual picture markers.");
    plan.steps[index-1]={...step,id:randomUUID(),script};
    return {number:index,title:step.title,script,attractions:step.attractions,remainingPhotos:report(plan).unused.length};
  });

  tool("review_studio_plan",{
    description:"Check stop order, direction photos, missing files, final pin and saved progress. Summarize to the publisher before saving.",
    inputSchema:{planId:uuid},annotations:read,
  },async({planId})=>report(get(planId)));

  tool("save_studio_plan",{
    description:"After publisher approval, save the next step of the same unpublished draft. Repeat with the same planId and returned nextStep until complete. Retry the same number after a timeout. No publish.",
    inputSchema:{planId:uuid,nextStep:number,approved:z.literal(true),
      approvedSkips:z.array(z.object({photoId:number,reason:text})).default([]).describe("Only photos explicitly excluded by publisher on first save")},
    annotations:{destructiveHint:false,openWorldHint:true,idempotentHint:true},
  },async({planId,nextStep,approvedSkips})=>{
    const plan=get(planId);
    check(!plan.busy,"Save already in progress.");
    const status=report(plan);
    if (!plan.locked) {
      check(plan.steps.every((s,i)=>s.research===plan.research.get(i+1) && (!s.freeSpeech || s.recording)),"Render all free recordings with current research first.");
      check(status.endsAtFinalPin && !plan.steps.at(-1).opening,"Finish the walk at the verified end pin.");
      check(!plan.steps.slice(0,-1).some(s=>!s.opening && same(point(s.arrival),point(plan.info.endPoint))),
        "An earlier step reaches the end prematurely.");
      check(same(approvedSkips.map(s=>s.photoId).sort((a,b)=>a-b),status.unused),
        "Assign every photo or request explicit exclusions. Unused: "+status.unused.join(", "));
      check(nextStep===1,"Start at step 1.");
      if (profile) {
        plan.busy=true;
        try {
          check(await approve({...status,approvedSkips,cover:plan.coverPhotoId,gallery:plan.gallery,
            previewAudio:plan.previewAudioId,recordings:plan.steps.map(s=>s.audioId)}),"Save declined. Nothing uploaded.");
        } finally { plan.busy=false; }
      }
      plan.skipped=approvedSkips;
      plan.locked=true;
    }
    check(nextStep<=plan.saved+1 && nextStep<=plan.steps.length,"Save the next step in order.");
    plan.busy=true;
    try {
      if (nextStep>plan.saved) await saveOne(plan,api,media);
      const complete=plan.saved===plan.steps.length;
      return {draft:studio+"/tours/"+plan.id,complete,savedSteps:plan.saved,nextStep:complete?null:plan.saved+1,
        ...(complete?{assigned:status.assigned,skipped:plan.skipped,missingAudio:status.stops.filter(s=>!s.audio).map(s=>s.number),
          missingCover:!plan.coverPhotoId,paidDraftOnly:plan.info.priceUsdCents>0}:{} )};
    } finally { plan.busy=false; }
  });
}

async function saveOne(plan,api,media) {
  const path="/admin/tours/"+plan.id;
  const {info,steps,saved}=plan;
  const step=steps[saved];
  if (!plan.created) {
    const profiles=await api("/admin/profiles");
    check(profiles.some(p=>p.id===info.creatorProfileId),"Choose your own profile.");
  }
  if (!plan.created) {
    const promoGallery=[];
    for (const item of plan.gallery) promoGallery.push({id:randomUUID(),url:await media.photo(item.photoId,true),
      caption:item.caption,displayOrder:promoGallery.length});
    const created=await api("/admin/tours",{...info,draftId:plan.id,promoGallery,
      coverImageUrl:plan.coverPhotoId?await media.photo(plan.coverPhotoId,true):null,
      previewAudioUrl:await media.audio(plan.previewAudioId)});
    check(created.id===plan.id && created.isPublished===false,"Expected a new draft.");
    plan.created=true;
  }
  const tour=await api(path);
  check(tour.isPublished===false && tour.creatorProfileId===info.creatorProfileId,"Draft access changed.");
  const previous=steps[saved-1];
  const photos=[];
  for (const p of step.photos) photos.push(await media.photo(p.photoId));
  const audio=step.recording ? await media.speech(step.recording.bytes) : await media.audio(step.audioId);
  const times=step.recording?.times ?? (audio?step.photos.map(p=>p.atMs):[]);
  const final=saved===steps.length-1;
  const fromId=step.opening?"meeting":previous?.toId??"start";
  const start=step.opening?info.meetingPoint:previous?.arrival??info.startPoint;
  const result=await api(path+"/walk-steps",{draftId:step.id,fromId,start:point(start),end:point(info.endPoint),
    useEnd:final,title:step.title,instructionText:step.script,points:[...step.waypoints,point(step.arrival)],
    photos,audio,times});
  check(result.final===final,"Review the route in Studio.");
  const rows=await api(path+"/experience-steps");
  const row=rows.find(s=>s.id===step.id);
  check(row && row.segmentFromId===fromId && same(row.imageAssetKeys,photos) && row.instructionText===step.script
    && row.audioAssetKey===audio,"Saved media or step differs. Review Studio.");
  if (times.length) check(same(row.guideCue?.photoTimeline,times.map((atMs,i)=>({atMs,photoNumber:i+1}))),"Saved cue times differ.");
  if (step.teaser) {
    const preview={teaser:step.teaser,photos:step.previewPictures.map(n=>photos[n-1])};
    if (!same(row.preview,preview)) {
      check(!row.preview,"Preview already edited.");
      await api(path+"/experience-steps/"+step.id,{expectedUpdatedAt:row.updatedAt,preview},"PATCH");
    }
  }
  step.toId=row.segmentToId;
  plan.saved++;
}
