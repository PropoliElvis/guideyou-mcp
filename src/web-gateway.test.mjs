import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createGateway } from "./web-gateway.mjs";

async function listen(server){
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return "http://127.0.0.1:"+server.address().port;
}

for(const demo of [false,true]) test(demo?"Demo creates and clears a synthetic draft without Studio":"Desktop OAuth isolates media, reconnects to the same plan and requires browser approval",async t=>{
  const profile={id:randomUUID(),name:"A"},other={id:randomUUID(),name:"B"};
  const profiles=new Map(),drafts=new Map(),writes=[];
  const api=createServer(async(req,res)=>{
    let raw="";
    for await(const part of req) raw+=part;
    const path=req.url.slice("/v1/admin/".length);
    const data=value=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify({data:value}));};
    const issue=p=>{const token=randomUUID();profiles.set(token,p);return token;};
    const p=profiles.get(req.headers.authorization?.slice(7));
    if(path==="auth/login")return data({accessToken:issue(JSON.parse(raw).email==="a@example.org"?profile:other),adminUser:{role:"editor"}});
    if(!p)return res.writeHead(401).end();
    if(path==="profiles")return data([p]);
    if(path==="auth/mcp-session"){
      const draftId=randomUUID();
      drafts.set(p.id,{id:draftId,isPublished:false,creatorProfileId:p.id});
      return data({profileId:p.id,accessToken:issue(p),draftId});
    }
    const draft=drafts.get(p.id);
    if(req.method!=="GET")writes.push([p.name,path]);
    if(path.startsWith("media/drafts/"))return data({url:"https://media.example.org/test.webp"});
    if(path==="tours"||path==="tours/"+draft.id)return data(draft);
    if(path==="tours/"+draft.id+"/walk-steps"){
      const step=JSON.parse(raw);
      draft.row={id:step.draftId,segmentFromId:"start",instructionText:step.instructionText,imageAssetKeys:step.photos,audioAssetKey:null};
      return data({final:true});
    }
    if(path==="tours/"+draft.id+"/experience-steps")return data([draft.row]);
    res.writeHead(404).end();
  });
  const base=new URL(await listen(api));
  const server=createServer();
  const origin=await listen(server);
  const url=new URL("/mcp",origin);
  const remote="https://client.example.org/oauth/callback";
  const gateway=createGateway({origin,demo,base,studio:demo?origin:"http://localhost:3084",redirectUris:[remote]});
  server.on("request",gateway.app);
  const clients=[];
  t.after(async()=>{
    await Promise.all(clients.map(c=>c.close()));
    await gateway.close();
    for(const s of [server,api]){s.close();s.closeAllConnections();}
  });
  assert.equal((await fetch(url)).status,401);
  const connect=async(email,color,redirectUrl)=>{
    let info,authorization,verifier,tokens;
    const state=randomUUID();
    const authProvider={redirectUrl,state:()=>state,clientMetadata:{
      client_name:"Test",redirect_uris:[redirectUrl],grant_types:["authorization_code"],response_types:["code"],token_endpoint_auth_method:"none"},
      clientInformation:()=>info,saveClientInformation:i=>{info=i},tokens:()=>tokens,saveTokens:t=>{tokens=t},
      redirectToAuthorization:u=>{authorization=u;},codeVerifier:()=>verifier,saveCodeVerifier:v=>{verifier=v;}};
    const transport=new StreamableHTTPClientTransport(url,{authProvider});
    const client=new Client({name:"Test",version:"1"});
    clients.push(client);
    await assert.rejects(client.connect(transport));
    const redirect=await fetch(authorization,{redirect:"manual"});
    const key=new URL(redirect.headers.get("location"),origin).hash.slice(1);
    const control=async(action,body={})=>{
      const headers={origin,"x-guideyou-flow":key,"content-type":"application/json"};
      if(action==="photo")Object.assign(headers,{"content-type":"application/octet-stream","x-photo-format":"jpg"});
      const res=await fetch(origin+"/control/"+action,{method:"POST",headers,body:action==="photo"?body:JSON.stringify(body)});
      assert.equal(res.status,200,action);
      return res.json();
    };
    const {profiles:[p]}=await control(demo?"status":"login",{email,password:"synthetic"});
    if(!demo)await control("photo",await sharp({create:{width:50,height:40,channels:3,background:color}}).jpeg().toBuffer());
    const {callback}=await control("connect",{profileId:p.id,consent:true,count:demo?0:1});
    const params=new URL(callback).searchParams;
    assert.equal(params.get("state"),state);
    await transport.finishAuth(params.get("code"));
    const reopen=async()=>{
      const c=new Client({name:"Example",version:"1"});clients.push(c);
      await c.connect(new StreamableHTTPClientTransport(url,{authProvider}));
      return (name,args={})=>c.callTool({name,arguments:args});
    };
    return {control,call:await reopen(),reopen,token:tokens.access_token};
  };
  const a=await connect("a@example.org","blue","http://localhost:54321/callback");
  const b=await connect("b@example.org","green",remote);
  const read=async(call,name,args={})=>{
    const r=await call(name,args);
    assert(!r.isError,r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  const image=async c=>(await c.call("review_source_photos",{first:1})).content[1].data;
  const first=await image(a);
  assert.deepEqual((await read(b.call,"studio_source_inventory")).reviewed,[]);
  if(!demo) assert.notEqual(first,await image(b));
  const session=await read(a.call,"publisher_session");
  const city=demo?(await read(a.call,"list_tour_examples")).cities[0].id:randomUUID();
  const start={lat:1,lng:2,description:"Start"},end={...start,lat:2};
  const {planId}=await read(a.call,"plan_studio_tour",{creatorProfileId:session.profile.id,cityId:city,title:"Test",subtitle:"Walk",
    description:"A walk",highlightsSummary:"Square",originalLanguage:"en",categories:["art"],adultsOnly:false,durationMinutes:10,
    distanceMeters:55,priceUsdCents:0,visitDetails:{times:[],seasons:[],months:[],audience:[],tip:""},
    meetingPoint:start,startPoint:start,endPoint:end,coverPhotoId:1});
  assert((await b.call("review_studio_plan",{planId})).isError);
  const call=await a.reopen();
  await read(call,"plan_walk_step",{planId,number:1,title:"Test",arrival:end,introduction:"Welcome.",
    photos:[{photoId:1,role:"orientation",narration:"Look ahead."}]});
  const save=call("save_studio_plan",{planId,nextStep:1,approved:true});
  let review;
  for(let i=0;i<20&&!review;i++)review=(await a.control("status")).review;
  assert.equal(review.title,"Test");
  assert.equal((await b.control("status")).review,undefined);
  assert.deepEqual(writes,[]);
  await a.control("decide",{id:review.id,save:true});
  const saved=await save;
  assert(!saved.isError,saved.content[0].text);
  if(demo){
    const {draft}=await a.control("status");
    assert.match(await (await fetch(draft)).text(),/Look ahead/);
    await a.control("disconnect");
    assert.equal((await fetch(draft)).status,404);
    assert.deepEqual(writes,[]);
    return;
  }
  assert.equal((await a.control("status")).draft,"http://localhost:3084/tours/"+planId);
  assert.deepEqual(writes.map(w=>w[0]),["A","A","A","A"]);
  await a.control("disconnect");
  assert.equal((await fetch(url,{headers:{Authorization:"Bearer "+a.token}})).status,401);
  assert.equal((await read(b.call,"publisher_session")).profile.id,other.id);
});
