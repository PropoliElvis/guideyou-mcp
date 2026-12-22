// One Codex conversation owns one private socket and one OAuth session.
// No tokens or profile choices are stored in Codex settings.
import { createServer } from "node:http";
import { createServer as ipcServer, createConnection } from "node:net";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createGateway } from "./web-gateway.mjs";

async function start(mode) {
  process.umask(0o077);
  const demo = mode === "demo";
  const http = createServer();
  http.listen(0, "127.0.0.1");
  await once(http,"listening");
  const origin = "http://127.0.0.1:" + http.address().port;
  const url = new URL("/mcp",origin);
  const gateway = createGateway({origin,demo,base:new URL("http://127.0.0.1:3126"),
    studio:demo ? origin : "http://localhost:3084",
    onDisconnect:access=>{
      if(access===tokens?.access_token && !closing)setTimeout(shutdown,500);
    }});
  const {app} = gateway;
  http.on("request",app);
  const dir = await mkdtemp("/tmp/guideyou-chat-");
  const socket = dir+"/session.sock";
  const state=randomUUID(), redirectUrl=origin+"/oauth/callback";
  let info,auth,verifier,tokens,client,closing=false,busy=false,expiry;
  const provider={
    redirectUrl,state:()=>state,clientMetadata:{client_name:"GuideYou for Codex · "+mode,
      redirect_uris:[redirectUrl],grant_types:["authorization_code"],response_types:["code"],token_endpoint_auth_method:"none"},
    clientInformation:()=>info,saveClientInformation:i=>{info=i},tokens:()=>tokens,saveTokens:t=>{tokens=t},
    redirectToAuthorization:u=>{auth=u},codeVerifier:()=>verifier,saveCodeVerifier:v=>{verifier=v}
  };
  const transport=()=>new StreamableHTTPClientTransport(url,{authProvider:provider});
  const identity={name:"guideyou-chat",version:"1.0.0"};
  const discovery=new Client(identity), initial=transport();
  const ipc=ipcServer({allowHalfOpen:true},peer=>{
    peer.on("error",()=>{});
    peer.setTimeout(200000,()=>peer.destroy());
    let raw="";
    peer.setEncoding("utf8").on("data",part=>{
      raw+=part;
      if(raw.length>2_000_000)peer.destroy();
    }).on("end",async()=>{
      const reply=value=>peer.end(JSON.stringify(value));
      if(busy || closing)return reply({error:"Session busy or closing."});
      busy=true;
      try{
        const {tool,args}=JSON.parse(raw);
        if(tool==="stop"){reply({closed:true});await shutdown();return;}
        if(!client)return reply({error:"Waiting for approval. Open the connection link in your browser."});
        if(tool==="tools"){
          const {tools}=await client.listTools();
          return reply({instructions:client.getInstructions(),tools:args.name?tools.filter(t=>t.name===args.name):tools.map(t=>t.name)});
        }
        const result=await client.callTool({name:tool,arguments:args},undefined,{timeout:180000});
        const content=[];
        for(const block of result.content){
          if(block.type==="image"){
            const path=dir+"/"+randomUUID()+".jpg";
            await writeFile(path,Buffer.from(block.data,"base64"),{mode:0o600,flag:"wx"});
            content.push({thumbnail:path});
          }else if(block.type==="text"){
            try{content.push(JSON.parse(block.text));}catch{content.push(block.text);}
          }
        }
        reply(result.isError?{error:content}:content);
      }catch{reply({error:"Connection or request failed. Check your session before retrying."});}
      finally{busy=false;}
    });
  });
  async function shutdown(){
    if(closing)return;
    closing=true;
    clearTimeout(expiry);
    ipc.close();
    await Promise.allSettled([client?.close(),discovery.close(),gateway.close()]);
    http.close();
    http.closeAllConnections();
    await rm(dir,{recursive:true,force:true});
  }
  process.once("SIGINT",shutdown);
  process.once("SIGTERM",shutdown);
  expiry=setTimeout(shutdown,15*60000);
  try{
    await discovery.connect(initial).catch(e=>{if(!auth)throw e;});
    if(auth?.origin!==origin)throw new Error("Unexpected authorization origin");
    const login="/start/"+randomUUID();
    app.get(login,(_req,res)=>auth?res.redirect(303,auth.href):res.sendStatus(410));
    app.get("/oauth/callback",async(req,res)=>{
      if(!auth || req.query.state!==state || typeof req.query.code!=="string" ||
        req.headers["sec-fetch-site"]!=="same-origin")return res.sendStatus(403);
      auth=null;
      try{
        await initial.finishAuth(req.query.code);
        const connected=new Client(identity);
        await connected.connect(transport());
        client=connected;
        clearTimeout(expiry);
        expiry=setTimeout(shutdown,tokens.expires_in*1000);
        res.sendStatus(200);
      }catch{res.sendStatus(401);}
    });
    ipc.listen(socket);
    await once(ipc,"listening");
    console.log(JSON.stringify({mode,openInBrowser:origin+login,socket}));
  }catch(e){await shutdown();throw e;}
}

async function call(socket,tool){
  if(!/^\/tmp\/guideyou-chat-[\w-]+\/session\.sock$/.test(socket)||!tool)throw new Error();
  let input="";
  if(!process.stdin.isTTY)for await(const part of process.stdin.setEncoding("utf8"))input+=part;
  const args=JSON.parse(input.trim()||"{}");
  const peer=createConnection(socket);
  peer.end(JSON.stringify({tool,args}));
  let output="";
  for await(const part of peer.setEncoding("utf8"))output+=part;
  if(JSON.parse(output).error)process.exitCode=1;
  console.log(output);
}

const [action,arg,tool]=process.argv.slice(2);
try{
  if(action==="start" && ["demo","studio"].includes(arg))await start(arg);
  else if(action==="call")await call(arg,tool);
  else throw new Error();
}catch{
  console.error("GuideYou could not start or connect. Check Node, dependencies, session and JSON input.");
  process.exitCode=1;
}
