import { z } from "zod";

export const guide = [
  "Classify each photo by what the visitor needs at that moment. Use direction for movement, orientation for a visual reference only, landmark for every distinct attraction, and detail for another angle of that attraction.",
  "Zoom in on inscriptions, hands, objects, clothing, animals and architectural features. Compare adjacent views and location. Never identify a figure by appearance alone. If uncertain ask for the plaque or creator confirmation.",
  "Use web search before writing each landmark. Prefer an official venue, museum or heritage source. Check the specific place separately from general symbolism. Look for an attested local story or legend. Never invent one.",
  "Write one immersive spoken story per attraction across its pictures. Aim for 120–200 words. Start with something the visitor can see. Explain who or what it is, what it represents and why it matters. Tell a sourced episode with people, stakes and consequences. End by drawing the listener back to a visible detail.",
  "Keep turns concise. If the same view is needed for directions, finish the movement first and use a separate stationary cue for the story. Keep unrelated city commentary between attractions.",
].join(" ");

const id = z.number().int().positive();
const text = z.string().trim().min(1);
export const role = z.enum(["direction","orientation","landmark","detail"]);
export const assessment = z.object({
  photoId:id, role, observation:text.max(400),
  attraction:z.object({
    name:text.max(160), kind:z.enum(["statue","temple","building","artwork","natural site","other"]),
    identification:text.max(500).describe("How the subject was confirmed, such as a plaque and a venue guide"),
    sourceNumbers:z.array(id).min(1).describe("One-based references for this particular subject"),
  }).optional().describe("Required on the first landmark image of each distinct attraction"),
  detailOf:id.optional().describe("For a detail, give the preceding landmark's photoId"),
});

export const passage=z.object({
  purpose:z.enum(["identity","meaning","history","legend","look again"]),
  text:text.max(1600).describe("Spoken words only. Introduce a legend explicitly as tradition in the narration language."),
  sourceNumber:id.optional().describe("One-based source for each claim. Optional for a visual question."),
});
const guidance={
  statue:"Name the figure and explain what it represents. Connect pose, gesture, objects or animal to their documented meaning. Tell an episode from its life or tradition.",
  temple:"Explain who worships here, why the temple was founded and how a visible feature relates to a practice. Tell an episode from its history.",
  building:"Explain its original purpose and how it changed. Link a visible design choice to the lives of people who used it.",
  artwork:"Describe the subject, material and symbolism. Tell the story behind its creation or reception.",
  "natural site":"Explain the visible formation and how this place shaped local life.",
  other:"Explain the subject, its significance and a memorable event connected to it.",
};
export function briefs(research) {
  const groups=[];
  let current;
  for (const p of research.photos) {
    if (p.role==="landmark") {
      const a=p.attraction;
      if (!a || a.sourceNumbers.some(n=>!research.sources[n-1]) ||
          !a.sourceNumbers.some(n=>["attraction","history"].includes(research.sources[n-1].topic)))
        throw new Error("Identify and research attraction photo "+p.photoId+" using an attraction or history source.");
      current={name:a.name,kind:a.kind,photos:[p.photoId],sourceNumbers:a.sourceNumbers,
        writingTask:guidance[a.kind],required:["identity","meaning","history","look again"]};
      groups.push(current);
    } else if(p.role==="detail") {
      if(!current || current.photos[0]!==p.detailOf) throw new Error("Link detail "+p.photoId+" to the preceding attraction, or classify it as orientation.");
      current.photos.push(p.photoId);
    } else current=undefined;
    if(p.role!=="landmark" && p.attraction || p.role!=="detail" && p.detailOf)
      throw new Error("Check the role for photo "+p.photoId);
  }
  return groups;
}

const words=new Intl.Segmenter(undefined,{granularity:"word"});
export function checkAttractions(step,research) {
  const groups=briefs(research);
  for(const p of step.photos) {
    if(p.passages?.length && !["landmark","detail"].includes(p.role))
      throw new Error("Keep attraction stories off direction and orientation photos.");
  }
  return groups.map(group=>{
    const photos=step.photos.filter(p=>group.photos.includes(p.photoId));
    const parts=photos.flatMap(p=>p.passages??[]);
    const missing=group.required.filter(kind=>!parts.some(p=>p.purpose===kind));
    if(missing.length) throw new Error(group.name+" needs spoken passages for "+missing.join(", ")+". "+group.writingTask);
    for (const part of parts) {
      if(part.purpose==="look again") continue;
      const ref=research.sources[part.sourceNumber-1];
      if(!group.sourceNumbers.includes(part.sourceNumber) ||
        !(part.purpose==="legend"?ref?.topic==="legend":["history","attraction"].includes(ref?.topic)))
        throw new Error("Link "+part.purpose+" to a matching source for "+group.name);
      if(part.purpose==="legend" && step.language==="en" && !/\b(legend|folklore|tradition|tale|myth|according to local lore)\b/i.test(part.text))
        throw new Error("Tell the listener this is a legend or tradition.");
    }
    const spoken=parts.map(p=>p.text).join(" ");
    const count=Array.from(words.segment(spoken)).filter(w=>w.isWordLike).length;
    if(count<90) throw new Error(group.name+" has only "+count+" story words. Expand its significance and history with evidence across these photos. Aim for 120–200 words.");
    return {...group,storyWords:count,hasLegend:parts.some(p=>p.purpose==="legend")};
  });
}
