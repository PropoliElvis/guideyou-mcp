import { z } from "zod";
const text=z.string().trim().min(1).max(800);
export const source=z.object({
  url:z.string().url().startsWith("https://"),fact:text,
  topic:z.enum(["attraction","history","city life","tip","legend"]),
});
export const wayfinding=z.object({
  sight:text.describe("Visible trigger, e.g. When you see the blue sign beside the white wall,"),
  action:text.describe("Specific movement, e.g. turn right."),
  confirmation:text.describe("What the walker should see next, or a safe fallback."),
  evidence:text.describe("Non-spoken basis for this direction. Use adjacent photos, route geometry or publisher directions."),
});
export const interlude=z.object({
  afterPicture:z.number().int().positive(),text,sourceNumber:z.number().int().positive(),
});
export function validateStory(step,research) {
  if (!research) throw new Error("Call research_walk_step with checked sources and a photo assessment before writing the preview.");
  const assigned=step.photos.map(p=>p.photoId);
  if (research.photos.length!==assigned.length || research.photos.some((p,i)=>p.photoId!==assigned[i]))
    throw new Error("Research must cover the selected photos in walk order.");
  for (const [i,p] of step.photos.entries()) {
    if (research.photos[i].role!==p.role || (p.role==="direction")!==!!p.wayfinding)
      throw new Error("Check photo "+p.photoId+" and provide sight, action, confirmation and evidence for direction photos only.");
  }
  if (step.interlude) {
    const {afterPicture,sourceNumber}=step.interlude;
    if (afterPicture>=assigned.length || step.photos[afterPicture-1]?.role!=="direction" ||
        !["history","city life","tip"].includes(research.sources[sourceNumber-1]?.topic))
      throw new Error("Place sourced city commentary after a wayfinding cue, before arrival.");
  }
}
