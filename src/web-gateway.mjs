// Single-process development gateway. The Studio API remains on loopback.
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { InvalidGrantError, InvalidClientMetadataError, InvalidRequestError, InvalidTokenError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { fileURLToPath } from "node:url";
import { demoSession, demoConnection } from "./demo.mjs";
import { serve } from "./server.mjs";
import { z } from "zod";

const secret=()=>randomBytes(32).toString("base64url");
const scope="studio.draft";
const minute=60000;
const page=fileURLToPath(new URL("./connect.html",import.meta.url));
const script=fileURLToPath(new URL("./connect.js",import.meta.url));
const allowedCallback=value=>{
  const url=new URL(value);
  return url.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname)
    && !!url.port && !url.username && !url.password && !url.hash && !url.search
    && ["/auth/callback","/callback","/oauth/callback"].includes(url.pathname);
};

export function createGateway({origin,base,studio,redirectUris=[],demo=false,onDisconnect}) {
  if(!demo && (base.protocol!=="http:" || base.hostname!=="127.0.0.1" || base.href!==base.origin+"/"))
    throw new Error("Use the loopback test API.");
  // Hosted clients must be explicitly registered by the operator. No wildcard redirects.
  const remote=new Set(redirectUris);
  for(const uri of remote){
    const url=new URL(uri);
    if(url.protocol!=="https:"||url.username||url.password||url.hash||url.href!==uri)
      throw new Error("Use an exact HTTPS client redirect URI.");
  }
  const accepts=value=>allowedCallback(value)||remote.has(value);
  const issuerUrl=new URL(origin);
  const resource=new URL("/mcp",origin);
  const clients=new Map(), flows=new Map(), codes=new Map(), tokens=new Map();
  const app=createMcpExpressApp({host:"127.0.0.1"});
  async function dispose(f) {
    flows.delete(f.key);
    codes.delete(f.code);
    tokens.delete(f.access);
    f.closed=true;
    if(f.access)onDisconnect?.(f.access);
    f.decision?.resolve(false);
    await Promise.all([...f.transports.values()].map(t=>t.close()));
    if(f.folder) await rm(f.folder,{recursive:true,force:true});
  }
  const timer=setInterval(()=>{
    for(const f of flows.values()) if(!f.busy && f.until<=Date.now()) void dispose(f);
    for(const [id,entry] of clients) if(entry.until<=Date.now()) clients.delete(id);
  },15000).unref();
  const provider={
    clientsStore:{
      async getClient(id){return clients.get(id)?.client;},
      async registerClient(client){
        if(!client.redirect_uris.length || !client.redirect_uris.every(accepts))
          throw new InvalidClientMetadataError("Use a desktop loopback callback in this preview.");
        clients.set(client.client_id,{client,until:Date.now()+24*60*minute});
        return client;
      }
    },
    async authorize(client,p,res){
      if(!accepts(p.redirectUri)||!p.state||!/^[-_a-zA-Z0-9]{43}$/.test(p.codeChallenge)||
        (p.resource && p.resource.href!==resource.href)||p.scopes.some(s=>s!==scope)||flows.size>=20)
        throw new InvalidRequestError("Invalid GuideYou authorization request");
      const key=secret();
      flows.set(key,{key,client,p,session:demo?demoSession():undefined,workspace:{},transports:new Map(),until:Date.now()+15*minute,count:0,size:0,attempts:0});
      res.redirect(303,"/connect#"+key);
    },
    async challengeForAuthorizationCode(client,code){
      const f=codes.get(code);
      if(!f||f.client.client_id!==client.client_id||Date.now()>=f.until) throw new InvalidGrantError();
      return f.p.codeChallenge;
    },
    async exchangeAuthorizationCode(client,code,_verifier,redirect,target){
      const f=codes.get(code);
      if(!f||f.client.client_id!==client.client_id||Date.now()>=f.until||redirect!==f.p.redirectUri||
        (target && target.href!==resource.href)) throw new InvalidGrantError();
      codes.delete(code);
      f.until=f.expiry;
      f.access=secret();
      tokens.set(f.access,f);
      return {access_token:f.access,token_type:"Bearer",expires_in:Math.floor((f.until-Date.now())/1000),scope};
    },
    async exchangeRefreshToken(){throw new InvalidGrantError("Reconnect in Studio.");},
    async verifyAccessToken(token){
      const f=tokens.get(token);
      if(!f||Date.now()>=f.until) throw new InvalidTokenError("Reconnect in Studio.");
      return {token,clientId:f.client.client_id,expiresAt:Math.floor(f.until/1000),resource,scopes:[scope]};
    },
    async revokeToken(client,{token}){
      const f=tokens.get(token);
      if(f?.client.client_id===client.client_id) await dispose(f);
    }
  };
  app.use((req,res,next)=>{
    res.set({"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
    if(req.headers.host!==issuerUrl.host || (req.headers.origin && req.headers.origin!==origin)) return res.sendStatus(403);
    next();
  });
  app.use(mcpAuthRouter({provider,issuerUrl,resourceServerUrl:resource,resourceName:"GuideYou Studio",scopesSupported:[scope]}));
  if(demo) app.get("/tours/:id",(req,res)=>{
    const f=[...flows.values()].find(f=>f.saved && f.until>Date.now() && f.connection?.draftId===req.params.id);
    if(!f) return res.sendStatus(404);
    res.type("text/plain").send(f.connection.review());
  });
  app.get(["/","/connect"],(_,res)=>res.sendFile(page));
  app.get("/mode",(_,res)=>res.json({demo}));
  app.get("/connect.js",(_,res)=>res.sendFile(script));
  app.post("/control/:action",async(req,res)=>{
    if(req.headers.origin!==origin) return res.sendStatus(403);
    const f=flows.get(req.headers["x-guideyou-flow"]);
    if(!f || f.until<=Date.now()) return res.sendStatus(410);
    const action=req.params.action;
    if(action==="status") return res.json({
      client:f.client.client_name||"Desktop client",callback:f.p.redirectUri,profiles:f.session?.profiles,
      connected:!!f.access,authorized:!!f.connection,count:f.count,until:f.until,
      profile:f.connection?.profile.name,demo,review:f.decision?.summary,draft:f.saved?studio+"/tours/"+f.connection.draftId:null
    });
    if(f.busy) return res.sendStatus(409);
    if(action==="disconnect"){ await dispose(f);return res.json({ok:true}); }
    f.busy=true;
    try {
      if(!demo && action==="login" && !f.session && !f.connection) {
        if(++f.attempts>5) return res.sendStatus(429);
        const credentials=z.object({email:z.string().trim().email(),password:z.string().min(1).max(1024)}).parse(req.body);
        const login=await fetch(new URL("/v1/admin/auth/login",base),{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify(credentials),redirect:"error",signal:AbortSignal.timeout(15000)});
        if(!login.ok)return res.sendStatus(401);
        const {data}=await login.json();
        if(!["superadmin","editor"].includes(data?.adminUser?.role)||!data.accessToken)return res.sendStatus(403);
        const result=await fetch(new URL("/v1/admin/profiles",base),{headers:{Authorization:"Bearer "+data.accessToken},redirect:"error",signal:AbortSignal.timeout(15000)});
        const profiles=z.array(z.object({id:z.string().uuid(),name:z.string()})).min(1).parse((await result.json()).data);
        f.session={base,studio,profiles,token:data.accessToken};
        return res.json({profiles});
      }
      if(!demo && action==="photo" && f.session && !f.connection && !f.code){
        const ext=String(req.headers["x-photo-format"]);
        const length=Number(req.headers["content-length"]);
        if(!/^(jpeg|jpg|webp|png|avif|tiff?)$/.test(ext)||!req.is("application/octet-stream")||
          !Number.isSafeInteger(length)||length<=0||length>48*1024**2||f.size+length>800*1024**2||f.count>=250)return res.sendStatus(413);
        const parts=[];
        for await(const part of req) parts.push(part);
        if(f.closed)return res.sendStatus(410);
        f.folder??=await mkdtemp(join(tmpdir(),"guideyou-connect-"));
        await writeFile(join(f.folder,String(f.count+1).padStart(3,"0")+"."+ext),Buffer.concat(parts),{mode:0o600,flag:"wx"});
        f.size+=length;
        return res.json({count:++f.count});
      }
      if(action==="connect" && f.session && !f.connection && req.body?.consent===true){
        const profile=f.session.profiles.find(p=>p.id===req.body.profileId);
        if(!profile||req.body.count!==f.count)return res.sendStatus(400);
        const connection=demo?demoConnection(profile,studio):await openPublisherSession(f.session,profile);
        if(demo){
          f.folder=await mkdtemp(join(tmpdir(),"guideyou-example-"));
          await writeFile(join(f.folder,"001.png"),await connection.image,{mode:0o600});
          delete connection.image;
          f.count=1;
        }
        if(f.closed)return res.sendStatus(410);
        f.session=null;
        f.connection=connection;
        f.code=secret();
        f.expiry=Date.now()+59*minute;
        f.until=Date.now()+minute;
        codes.set(f.code,f);
        const url=new URL(f.p.redirectUri);
        url.searchParams.set("code",f.code);
        url.searchParams.set("state",f.p.state);
        return res.json({callback:url.href});
      }
      if(action==="decide" && f.decision && req.body?.id===f.decision.summary.id){
        f.decision.resolve(req.body.save===true);
        return res.json({ok:true});
      }
      return res.sendStatus(409);
    } finally {f.busy=false;}
  });
  app.all("/mcp",requireBearerAuth({verifier:provider,expectedResource:resource,requiredScopes:[scope],
    resourceMetadataUrl:getOAuthProtectedResourceMetadataUrl(resource)}),async(req,res)=>{
    const f=tokens.get(req.auth.token);
    if(!f)return res.sendStatus(401);
    let transport=f.transports.get(req.headers["mcp-session-id"]);
    if(req.method==="POST" && isInitializeRequest(req.body) && !req.headers["mcp-session-id"]){
      if(f.transports.size>=8)return res.sendStatus(429);
      transport=new StreamableHTTPServerTransport({sessionIdGenerator:randomUUID,enableJsonResponse:true,
        onsessioninitialized:id=>{f.transports.set(id,transport);},
        onsessionclosed:id=>{f.transports.delete(id);}});
      const approve=summary=>new Promise(resolve=>{
        if(f.closed||f.decision)return resolve(false);
        const timeout=setTimeout(()=>f.decision?.resolve(false),45000);
        f.decision={summary:{...summary,generated:summary.stops.filter(s=>s.durationMs).length,id:secret()},resolve(value){
          clearTimeout(timeout);f.decision=null;resolve(value);
        }};
      });
      await serve({...f.connection,folder:f.folder||null,workspace:f.workspace,transport,approve,
        onSaved:()=>{f.saved=true;},active:()=>!f.closed&&Date.now()<f.until});
    } else if(!transport) return res.sendStatus(404);
    await transport.handleRequest(req,res,req.body);
  });
  app.use((_error,_req,res,_next)=>{if(!res.headersSent)res.status(400).json({error:"Request failed. Reconnect to Studio."});});
  return {app,async close(){clearInterval(timer);await Promise.all([...flows.values()].map(dispose));}};
}

export async function openPublisherSession({base,studio,token},profile) {
  const response=await fetch(new URL("/v1/admin/auth/mcp-session",base),{
    method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({profileId:profile.id}),redirect:"error",signal:AbortSignal.timeout(20000),
  });
  if(!response.ok) throw new Error("Studio refused the publisher session. Check that Studio supports AI connections.");
  const grant=z.object({profileId:z.literal(profile.id),draftId:z.string().uuid(),accessToken:z.string().min(1)})
    .parse((await response.json()).data);
  return {base,studio,profile,token:grant.accessToken,draftId:grant.draftId};
}
