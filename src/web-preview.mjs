import { createGateway } from "./web-gateway.mjs";

const demo=process.argv.includes("--demo");
const port=demo?3151:3150;
const origin="http://127.0.0.1:"+port;
const gateway=createGateway({
  origin,demo,
  base:new URL("http://127.0.0.1:3126"),
  studio:demo?origin:"http://localhost:3084",
});
const listener=gateway.app.listen(port,"127.0.0.1",async()=>{
  console.log((demo?"Synthetic demo":"Local Studio preview")+" ready at "+origin+"/mcp");
  if(process.argv.includes("--open") && process.platform==="darwin"){
    const {execFile}=await import("node:child_process");
    execFile("/usr/bin/open",[origin]);
  }
});
async function stop(){
  listener.close();
  await gateway.close();
  listener.closeAllConnections();
}
process.once("SIGINT",stop);
process.once("SIGTERM",stop);
