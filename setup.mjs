// Run from a reviewed checkout. Installs dependencies here only, without global settings.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const [major,minor]=process.versions.node.split(".").map(Number);
const mode=process.argv[2] || "demo";
function fail(message){console.error(message);process.exit(1);}
if(process.platform!=="darwin" && process.platform!=="linux")fail("Use a Mac or Linux desktop for this preview.");
if(major<20 || (major===20 && minor<12))fail("Install Node.js 20.12 or newer and restart setup.");
if(!["demo","studio"].includes(mode))fail("Choose demo or studio.");
if(!existsSync("pnpm-lock.yaml"))fail("Missing lockfile. Download the complete GuideYou MCP project.");
const require=createRequire(import.meta.url);
const version=require("./package.json").packageManager;
const pnpm=spawnSync("pnpm",["--version"],{encoding:"utf8"});
const [cmd,...prefix]=pnpm.stdout?.trim()===version.slice(5)?["pnpm"]:["npm","exec","--yes","--package="+version,"--","pnpm"];
const result=spawnSync(cmd,[...prefix,"install","--frozen-lockfile","--ignore-scripts","--ignore-workspace"],{stdio:["ignore",2,2]});
if(result.status!==0)fail("Dependency setup failed. Check npm, network access and the lockfile.");
process.argv=[process.execPath,"src/chat.mjs","start",mode];
await import("./src/chat.mjs");
