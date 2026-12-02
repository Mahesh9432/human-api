import { readFile, rm, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const root=fileURLToPath(new URL("../",import.meta.url));
const fromRoot=path=>resolve(root,path);
const assets=fromRoot("pages-assets");
const globals=fromRoot("app/globals.css");
await rm(assets,{recursive:true,force:true});
const result=await build({
  absWorkingDir:root,entryPoints:{site:"pages-src/index.tsx"},outdir:assets,
  bundle:true,minify:true,jsx:"automatic",platform:"browser",format:"esm",splitting:true,target:"es2022",metafile:true,
  entryNames:"[name]-[hash]",chunkNames:"chunk-[hash]",assetNames:"asset-[hash]",legalComments:"linked",
  loader:{".woff2":"file",".woff":"file",".png":"file"},
  define:{
    "process.env.NODE_ENV":'"production"',
    "process.env.NEXT_PUBLIC_MAP_TILE_URL":'undefined',
    "process.env.NEXT_PUBLIC_MAP_ATTRIBUTION":'undefined'
  },
  alias:{
    "next/link":fromRoot("pages-src/router.tsx"),
    "next/navigation":fromRoot("pages-src/router.tsx"),
    "next/dynamic":fromRoot("pages-src/dynamic.ts"),
    "@/lib/client-api":fromRoot("pages-src/transport.ts"),
    "@/lib/client-realtime":fromRoot("pages-src/realtime.ts")
  },
  plugins:[{name:"site-css",setup(builder){
    builder.onLoad({filter:/app[\\/]globals\.css$/},async()=>{
      const result=await postcss([tailwind({base:root})]).process(await readFile(globals,"utf8"),{from:globals});
      return {contents:result.css,loader:"css",resolveDir:fromRoot("app")};
    });
  }}]
});
const entry=Object.entries(result.metafile.outputs).find(([,meta])=>meta.entryPoint==="pages-src/index.tsx");
if(!entry?.[1].cssBundle)throw new Error("The Pages build is missing an entry asset.");
const [script,{cssBundle}]=entry;
const html=[
  "<!doctype html>",
  '<html lang="en" data-theme="dark">',
  "<head>",
  '  <meta charset="utf-8">',
  '  <meta name="viewport" content="width=device-width, initial-scale=1">',
  '  <meta name="theme-color" content="#080c14">',
  '  <meta name="description" content="Community-powered search for timely observations about public places. Try the interactive Human API demo.">',
  "  <title>Human API — The real world, now searchable</title>",
  '  <link rel="icon" href="./public/icons/icon-192.png">',
  '  <link rel="stylesheet" href="./pages-assets/'+basename(cssBundle)+'">',
  '  <script type="module" src="./pages-assets/'+basename(script)+'"></script>',
  "</head>",
  "<body>",
  '  <div id="root"></div>',
  "  <noscript>Enable JavaScript to use the interactive Human API demo.</noscript>",
  "</body>",
  "</html>",
  ""
].join("\n");
await writeFile(fromRoot("index.html"),html);
await writeFile(fromRoot(".nojekyll"),"");
