import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = promisify(execFile);
const rate = 24000;
const limits = {timeout:60000,maxBuffer:26*1024*1024};
export function phrases(step) {
  const parts=[{text:step.introduction}];
  for (const [index,p] of step.photos.entries()) {
    const cue=p.wayfinding;
    const text=cue ? [cue.sight, cue.action, cue.confirmation, p.narration].filter(Boolean).join(" ") : p.narration;
    parts.push({picture:index+1,text:[text,...(p.passages??[]).map(part=>part.text)].join(" ")});
    if (step.interlude?.afterPicture===index+1) parts.push({text:step.interlude.text});
  }
  if(step.closing) parts.push({text:step.closing});
  return parts;
}
export function narration(step) {
  return phrases(step).map(p=>(p.picture?"(picture "+p.picture+") ":"")+p.text).join("\n\n");
}

// Render each phrase once. Offsets are measured in decoded mono samples before
// encoding the joined track, so pronunciation and punctuation affect timing.
export async function renderSpeech(step) {
  if(process.platform!=="darwin") throw new Error("Free preview requires macOS say and ffmpeg.");
  if(narration(step).length>12000) throw new Error("Split this narration into shorter steps.");
  const dir=await mkdtemp(join(tmpdir(),"guideyou-voice-"));
  try {
    const parts=[], times=[];
    let length=0;
    for (const [i,phrase] of phrases(step).entries()) {
      if (/\[\[|\]\]|\0/.test(phrase.text)) throw new Error("Only plain speech text is supported.");
      const file=join(dir,i+".txt");
      await writeFile(file,phrase.text,{mode:0o600});
      await run("/usr/bin/say",["-v","Samantha","-r","154","-o",file+".aiff","-f",file],limits);
      const {stdout:pcm}=await run("ffmpeg",["-v","error","-i",file+".aiff","-ac","1","-ar",String(rate),"-f","s16le","pipe:1"],{...limits,encoding:"buffer"});
      if(pcm.length<480) throw new Error("The system voice returned empty audio.");
      if(phrase.picture) times.push(Math.round(length*500/rate));
      const pause=Buffer.alloc(rate*2*(phrase.picture?0.8:0.4));
      parts.push(pcm,pause);
      length+=pcm.length+pause.length;
      if(length>rate*2*1200) throw new Error("Split this step into shorter recordings.");
    }
    const raw=join(dir,"step.raw");
    await writeFile(raw,Buffer.concat(parts));
    const {stdout:bytes}=await run("ffmpeg",["-v","error","-f","s16le","-ar",String(rate),"-ac","1","-i",raw,"-b:a","96k","-f","mp3","pipe:1"],{...limits,encoding:"buffer"});
    return {bytes,times,durationMs:Math.round(length*500/rate)};
  } finally {await rm(dir,{recursive:true,force:true});}
}
