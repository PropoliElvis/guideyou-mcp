import {test} from "node:test";
import assert from "node:assert/strict";
import {spawn,execFile} from "node:child_process";
import {once} from "node:events";
import {existsSync,statSync} from "node:fs";
import {dirname} from "node:path";
import {promisify} from "node:util";

test("Same chat requires consent, isolates sessions, and clears thumbnails", {timeout:30000}, async t=>{
  async function start(){
    const child=spawn(process.execPath,["src/chat.mjs","start","demo"]);
    t.after(()=>{child.kill();});
    const {socket,openInBrowser}=JSON.parse((await once(child.stdout,"data"))[0].toString());
    assert.equal(statSync(dirname(socket)).mode&0o777,0o700);
    const call=async (name,args={})=>{
      const result=promisify(execFile)(process.execPath,["src/chat.mjs","call",socket,name]);
      result.child.stdin.end(JSON.stringify(args));
      return JSON.parse((await result).stdout);
    };
    return {call,socket,openInBrowser,child};
  }
  const a=await start(), b=await start();
  await assert.rejects(a.call("publisher_session"));
  const {origin}=new URL(a.openInBrowser);
  const auth=await fetch(a.openInBrowser,{redirect:"manual"});
  const login=await fetch(auth.headers.get("location"),{redirect:"manual"});
  const key=new URL(login.headers.get("location"),origin).hash.slice(1);
  const control=async(action,body={})=>{
    const response=await fetch(origin+"/control/"+action,{method:"POST",
      headers:{origin,"content-type":"application/json","x-guideyou-flow":key},body:JSON.stringify(body)});
    assert.equal(response.status,200);
    return response.json();
  };
  const {profiles:[profile]}=await control("status");
  const {callback}=await control("connect",{count:0,profileId:profile.id,consent:true});
  const wrong=new URL(callback);
  wrong.searchParams.set("state","wrong");
  const headers={"sec-fetch-site":"same-origin"};
  assert.equal((await fetch(wrong,{headers})).status,403);
  assert.equal((await fetch(callback,{headers})).status,200);
  assert.equal((await fetch(callback,{headers})).status,403);
  await assert.rejects(b.call("publisher_session"));
  assert.equal((await a.call("publisher_session"))[0].profile.name,"Demo Publisher");
  const file=(await a.call("review_source_photos",{first:1})).find(x=>x.thumbnail).thumbnail;
  assert.equal(statSync(file).mode&0o777,0o600);
  const exit=once(a.child,"exit");
  await control("disconnect");
  await exit;
  assert(!existsSync(file));
  assert(!existsSync(a.socket));
  await b.call("stop");
});
