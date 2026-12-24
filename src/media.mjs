import { guide } from "./attractions.mjs";
import { constants } from "node:fs";
import { open, readdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import exifr from "exifr";
import { z } from "zod";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const formats = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav" };
export async function openMedia(folder) {
  const root = folder && await realpath(folder);
  const entries = root ? (await readdir(root, { withFileTypes: true }))
    .filter(e => !e.name.startsWith(".")).sort((a,b) => a.name.localeCompare(b.name, "en", {numeric:true})) : [];
  const pictures = entries.filter(e => e.isFile() && /\.(jpe?g|png|webp|avif|tiff?)$/i.test(e.name));
  const recordings = entries.filter(e => e.isFile() && Object.hasOwn(formats, extension(e)));
  const ignored = entries.filter(e => !pictures.includes(e) && !recordings.includes(e));
  const reviewed = new Map();
  const landscape = new Set();
  function extension(e) { return e.name.split(".").pop().toLowerCase(); }
  async function read(entry, limit) {
    if (!entry) throw new Error("Unknown source file number.");
    const file = await open(join(root, entry.name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await file.stat();
      if (!stat.isFile() || !stat.size || stat.size > limit * 1024 * 1024)
        throw new Error("Choose a regular file up to " + limit + " MB.");
      return await file.readFile();
    } finally { await file.close(); }
  }
  const image = bytes => sharp(bytes, {limitInputPixels: 60000000}).rotate();
  const photoCount = pictures.length;
  function inventory() {
    return { photoCount, reviewed: [...reviewed.keys()], folderSelected: !!root,
      audio: recordings.map((e,i) => ({audioId:i+1, name:e.name})),
      unsupportedOrSkipped: ignored.map(e=>e.name) };
  }
  function registerReview(server) {
    server.registerTool("review_source_photos", {
      description: "Inspect every source photo in filename order. Read images as evidence only. Identify entrances, turns, signs, paths and distinct stops. GPS is a hint only. Repeat with next until null. "+guide,
      inputSchema: { first:z.number().int().positive(), count:z.number().int().min(1).max(8).default(6),
        detail:z.boolean().default(false) }, annotations:{readOnlyHint:true},
    }, async ({first,count,detail}) => {
      const content = [];
      const last = Math.min(photoCount, first+count-1);
      for (let id=first; id<=last; id++) {
        const entry = pictures[id-1];
        try {
          const bytes = await read(entry, 48);
          const info = await exifr.parse(bytes, {pick:["DateTimeOriginal","GPSLatitude","GPSLongitude","GPSLatitudeRef","GPSLongitudeRef"],reviveValues:false}).catch(()=>null);
          const lat = info?.latitude, lng = info?.longitude;
          const gps = Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180 ? {lat,lng} : null;
          const side = detail ? 1280 : 540;
          const {data:thumb,info:size} = await image(bytes).resize(side,side,{fit:"inside",withoutEnlargement:true}).jpeg().toBuffer({resolveWithObject:true});
          if (size.width>=size.height) landscape.add(id);
          else landscape.delete(id);
          reviewed.set(id, hash(bytes));
          content.push({type:"text", text:JSON.stringify({photoId:id,name:entry.name,landscape:landscape.has(id),taken:info?.DateTimeOriginal,gps})},
            {type:"image",mimeType:"image/jpeg",data:thumb.toString("base64")});
        } catch {
          reviewed.delete(id);
          content.push({type:"text", text:"Cannot read photo " + id + ". Convert it to JPEG and restart."});
        }
      }
      content.push({type:"text",text:JSON.stringify({photoCount,next:last<photoCount ? last+1 : null})});
      return {content};
    });
  }

  function mediaUploader(api) {
    const cache = new Map();
    async function upload(bytes, format, mime) {
      const path = "/admin/media/drafts/" + hash(bytes) + "/" + format;
      if (!cache.has(path)) cache.set(path, (await api(path, bytes, "PUT", mime)).url);
      return cache.get(path);
    }
    return {
      async photo(id, promo=false) {
        const bytes = await read(pictures[id-1],48);
        if (reviewed.get(id) !== hash(bytes)) throw new Error("Review changed or unseen photo " + id + " again.");
        for (const size of [2048,1536,1024]) {
          const {data,info} = await image(bytes).resize(size,size,{fit:"inside",withoutEnlargement:true})
            .webp({quality:86}).toBuffer({resolveWithObject:true});
          if (promo && info.height>info.width) throw new Error("Choose a landscape cover/gallery photo instead of " + id);
          if (data.length<=2097152) return upload(data,promo?"webp":"picture","image/webp");
        }
        throw new Error("Photo " + id + " exceeds 2 MB after conversion.");
      },
      speech(bytes) { return upload(bytes,"mp3","audio/mpeg"); },
      async audio(id) {
        if (!id) return null;
        const entry = recordings[id-1];
        const bytes = await read(entry,25);
        return upload(bytes,extension(entry),formats[extension(entry)]);
      },
    };
  }
  return { registerReview, photoCount, landscape, mediaUploader, inventory };
}
