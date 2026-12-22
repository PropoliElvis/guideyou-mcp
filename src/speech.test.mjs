import assert from "node:assert/strict";
import { test } from "node:test";
import { narration, phrases, renderSpeech } from "./speech.mjs";
import { validateStory } from "./research.mjs";

const route = {
  introduction:"Let's start.",
  photos:[
    {photoId:4,role:"direction",wayfinding:{
      sight:"When you see the blue sign,",action:"turn right.",confirmation:"Look for the white gateway.",
      evidence:"Publisher confirmed the right turn."},narration:"Stay on the path."},
    {photoId:9,role:"landmark",narration:"Look at the red door."},
  ],
  interlude:{afterPicture:1,sourceNumber:1,text:"The old textile mill now houses galleries."},
};
const research={photos:route.photos,sources:[{topic:"history"}]};
test("Require ordered visual evidence and a researched interlude before arrival",()=>{
  assert.throws(()=>validateStory(route));
  assert.throws(()=>validateStory(route,{...research,photos:[...route.photos].reverse()}));
  assert.throws(()=>validateStory({...route,photos:[{...route.photos[0],wayfinding:undefined},route.photos[1]]},research));
  assert.throws(()=>validateStory({...route,interlude:{...route.interlude,afterPicture:2}},research));
  assert.throws(()=>validateStory(route,{...research,sources:[]}));
  validateStory(route,research);
  assert.deepEqual(phrases(route).map(p=>p.picture),[undefined,1,undefined,2]);
  assert.match(narration(route),/\(picture 1\) When you see the blue sign, turn right\. Look for the white gateway\.[\s\S]+textile mill[\s\S]+\(picture 2\) Look at the red door/);
  assert(!narration(route).includes("Publisher confirmed"));
});
test("Free speech measures picture positions from recorded phrases", {skip:process.platform!=="darwin"},async()=>{
  const {bytes,times,durationMs}=await renderSpeech(route);
  assert(bytes.length>1000);
  assert.equal(times.length,2);
  assert(times[0]>0 && times[1]>times[0] && times[1]<durationMs);
  await assert.rejects(renderSpeech({...route,introduction:"[[rate 50]]"}),/plain speech/);
});

test("An attraction story holds its picture until the next spoken cue", {skip:process.platform!=="darwin"},async()=>{
  const step={introduction:"Welcome.",photos:[
    {narration:"Look up."},
    {narration:"Notice the bell."},
  ]};
  const first=await renderSpeech(step);
  step.photos[0].passages=[{purpose:"history",text:"Imagine bringing bread down these steps and waiting for a boat to cross the river in the early morning."}];
  const expanded=await renderSpeech(step);
  assert.equal(expanded.times.length,2);
  assert(Math.abs(expanded.times[0]-first.times[0])<150);
  assert(expanded.times[1]>first.times[1]+3000);
  assert(expanded.times[1]<expanded.durationMs);
});
