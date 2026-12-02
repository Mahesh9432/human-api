import sharp from "sharp";
import { parseImage } from "./gemini";
import { Problem } from "./demo-store";

export async function normalizePhoto(value?:string) {
  if (!value) return undefined;
  try {
    const image=parseImage(value);
    if (!image) return undefined;
    const bytes=await sharp(image.bytes,{limitInputPixels:12_000_000,failOn:"error"})
      .rotate().resize({width:1200,height:1200,fit:"inside",withoutEnlargement:true})
      .flatten({background:"#f5f5f5"}).jpeg({quality:78}).toBuffer();
    if (bytes.length>800_000) throw new Error("The processed image is too large.");
    return {mime:"image/jpeg",data:bytes.toString("base64"),bytes};
  } catch {
    throw new Problem(422,"Use a valid JPEG, PNG, or WebP photo under 800 KB.");
  }
}
