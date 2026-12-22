import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { serve } from "./server.mjs";
import { randomUUID } from "node:crypto";


test("Photo intake, source checks and an illustrated story through MCP without Studio writes",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"guideyou-story-"));
  const client=new Client({name:"Story test",version:"1.0.0"});
  try {
    for(let i=1;i<=3;i++) await sharp({create:{width:40,height:30,channels:3,background:{r:i,g:30,b:10}}}).png().toFile(join(folder,i+".png"));
    const [clientSide,serverSide]=InMemoryTransport.createLinkedPair();
    const profile={id:randomUUID(),name:"Test"};
    await serve({transport:serverSide,profile,folder});
    await client.connect(clientSide);
    const call=async(name,args,expected)=>{
      const res=await client.callTool({name,arguments:args});
      const result=res.content[0].text;
      if(expected){assert(res.isError);assert.match(result,expected);return;}
      assert(!res.isError,result);
      return JSON.parse(result);
    };
    const tools=(await client.listTools()).tools;
    assert.match(tools.find(t=>t.name==="review_source_photos").description,/Never invent/);
    await call("review_source_photos",{first:1});
    const pin={lat:1,lng:2,description:"Test gate"};
    const {planId}=await call("plan_studio_tour",{creatorProfileId:profile.id,cityId:randomUUID(),
      title:"Imaginary town",subtitle:"Test",description:"A fictional story",highlightsSummary:"A statue",
      originalLanguage:"en",categories:["art"],adultsOnly:false,durationMinutes:10,distanceMeters:40,priceUsdCents:0,
      visitDetails:{times:[],seasons:[],months:[],audience:[],tip:""},meetingPoint:pin,startPoint:pin,endPoint:{...pin,lat:1.1},coverPhotoId:1});
    const base={planId,number:1};
    const notes={...base,sources:[
      {topic:"attraction",url:"https://example.org/statue",fact:"A fictional ferryman commemorates the bridge."},
      {topic:"legend",url:"https://example.org/tales",fact:"Villagers tell a tale about the bronze bell."}],
      photos:[{photoId:1,role:"direction",observation:"Gate"},
        {photoId:2,role:"landmark",observation:"Boatman"},
        {photoId:3,role:"detail",observation:"Bell",detailOf:2}]};
    await call("research_walk_step",notes,/Identify and research/);
    notes.photos[1].attraction={name:"The Ferryman",kind:"statue",identification:"Fictional test plaque",sourceNumbers:[1,2]};
    const brief=await call("research_walk_step",notes);
    assert.deepEqual(brief.attractions[0].photos,[2,3]);
    assert.match(brief.attractions[0].writingTask,/represents/);
    const input={...base,title:"The crossing",introduction:"Follow the river.",arrival:pin,freeSpeech:true,photos:[
      {photoId:1,role:"direction",wayfinding:{sight:"At the arch,",action:"turn left.",confirmation:"Find the boat.",evidence:"Test route."},narration:"Stop there."},
      {photoId:2,role:"landmark",narration:"Look up."},
      {photoId:3,role:"detail",narration:"Notice the bell."}]};
    await call("plan_walk_step",input,/needs spoken passages/);
    input.photos[1].passages=[
      {purpose:"identity",sourceNumber:1,text:"This is the bronze ferryman."},
      {purpose:"meaning",sourceNumber:1,text:"His boat represents a crossing."},
      {purpose:"history",sourceNumber:1,text:"The bridge replaced the ferry."}];
    input.photos[2].passages=[{purpose:"look again",text:"Can you see the rope?"}];
    await call("plan_walk_step",input,/story words/);
    input.photos[1].passages[2].text="Before the bridge opened, the baker rang a little bell every morning to call the boat across. Imagine carrying a tray of fresh loaves down these steps, balancing it against your shoulder while you tried to pull the rope with your free hand. The first bridge ended that daily ritual. At the unveiling, the baker handed the ferryman a loaf and the two of them walked to the opposite bank together.";
    const legend={purpose:"legend",text:"Local legend says the bell still rings on foggy mornings.",sourceNumber:1};
    input.photos[2].passages.unshift(legend);
    await call("plan_walk_step",input,/matching source/);
    legend.sourceNumber=2;
    const result=await call("plan_walk_step",input);
    assert(result.attractions[0].storyWords>=90);
    assert.match(result.script,/\(picture 1\) At the arch, turn left\. Find the boat\. Stop there\.\s+\(picture 2\) Look up\. This is the bronze ferryman\.[\s\S]+\(picture 3\) Notice the bell\. Local legend/);
    assert(!result.script.includes("example.org"));
    assert(!result.script.includes("Test route."));
  } finally {await client.close();await rm(folder,{recursive:true,force:true});}
});
