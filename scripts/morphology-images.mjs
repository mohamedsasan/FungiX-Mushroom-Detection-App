#!/usr/bin/env node
/**
 * FungiX morphology reference-image pipeline (run on YOUR computer, needs internet).
 *
 *   npm i -D sharp
 *   node scripts/morphology-images.mjs candidates   # 1) download candidates + contact sheet
 *   (open assets/morphology/_review/index.html, choose the correct photo per option)
 *   (edit scripts/morphology-picks.json: { "capShape:b": 2, ... }  -> candidate number)
 *   node scripts/morphology-images.mjs build        # 2) optimise to WebP, write mapping + attribution
 *
 * Extras:
 *   node scripts/morphology-images.mjs candidates capShape:b capShape:f   # (re)search only these options
 *   node scripts/morphology-images.mjs candidates --force                 # redo everything
 *   In morphology-picks.json a pick can be a number (candidate #) OR a path to YOUR OWN image,
 *   e.g. "capShape:b": "C:/photos/bell.jpg"  (then fill its attribution in assets/morphology/ATTRIBUTION.md)
 *
 * Only freely-licensed images (CC0, Public domain, CC BY, CC BY-SA) are kept.
 * Every picked photo is recorded in assets/morphology/ATTRIBUTION.md.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, "assets", "morphology");
const REVIEW = path.join(ASSETS, "_review");
const PICKS = path.join(ROOT, "scripts", "morphology-picks.json");
const MAPPING = path.join(ROOT, "lib", "morphologyImages.ts");
const UA = "FungiX/1.0 (student mushroom identification app)";
const THUMB = 700;
const PER_OPTION = 8;

// key = "<featureKey>:<value>" exactly as used in the app. Queries are only
// SEARCH HINTS; you must visually confirm each chosen photo.
const Q = {
  "capShape:b": "mushroom bell-shaped campanulate cap",
  "capShape:c": "mushroom conical cap",
  "capShape:x": "mushroom convex cap",
  "capShape:f": "mushroom flat cap applanate",
  "capShape:k": "mushroom umbonate cap umbo",
  "capShape:s": "mushroom depressed cap funnel",
  "capColor:n": "brown mushroom cap",
  "capColor:b": "buff mushroom cap",
  "capColor:c": "cinnamon mushroom cap",
  "capColor:g": "gray mushroom cap",
  "capColor:r": "green mushroom cap",
  "capColor:p": "pink mushroom cap",
  "capColor:u": "purple mushroom cap",
  "capColor:e": "red mushroom cap",
  "capColor:w": "white mushroom cap",
  "capColor:y": "yellow mushroom cap",
  "capSurfaceTexture:f": "mushroom fibrous cap surface",
  "capSurfaceTexture:g": "mushroom striate grooved cap",
  "capSurfaceTexture:y": "mushroom scaly cap",
  "capSurfaceTexture:s": "mushroom smooth cap",
  "undersideType:a": "adnate gills mushroom",
  "undersideType:d": "decurrent gills mushroom",
  "undersideType:f": "free gills mushroom",
  "undersideType:n": "emarginate sinuate gills mushroom",
  "ringPresence:n": "mushroom stipe without ring",
  "ringPresence:o": "mushroom single ring annulus stipe",
  "ringPresence:t": "mushroom double ring stipe",
  "volvaPresence:b": "bulbous stipe base mushroom",
  "volvaPresence:c": "clavate club-shaped stipe mushroom",
  "volvaPresence:e": "mushroom cylindrical equal stipe",
  "volvaPresence:r": "mushroom rooting stipe pseudorrhiza",
  "volvaPresence:z": "rhizomorphs mushroom cords",
  "gillColor:k": "black gills mushroom",
  "gillColor:n": "brown gills mushroom",
  "gillColor:b": "buff gills mushroom",
  "gillColor:g": "gray gills mushroom",
  "gillColor:r": "green gills mushroom",
  "gillColor:o": "orange gills mushroom",
  "gillColor:p": "pink gills mushroom",
  "gillColor:u": "purple gills mushroom",
  "gillColor:e": "red gills mushroom",
  "gillColor:w": "white gills mushroom",
  "gillColor:y": "yellow gills mushroom",
  "stalkShape:e": "mushroom stipe enlarging base",
  "stalkShape:t": "mushroom stipe tapering base",
};

// Extra search hints, used when the main query gives too few results.
const ALT = {
  "capShape:b": ["bell cap mushroom", "mycena mushroom cap", "campanulate mushroom"],
  "capShape:f": ["flat mushroom cap top view", "plane cap mushroom", "mushroom cap flat"],
  "capShape:s": ["concave mushroom cap", "funnel shaped mushroom", "mushroom sunken cap center"],
  "capShape:k": ["mushroom umbo", "mushroom central knob cap"],
  "capSurfaceTexture:g": ["mushroom striate cap", "mushroom cap radial grooves", "mushroom cap ribbed margin"],
  "capSurfaceTexture:f": ["mushroom cap fibrils"],
  "undersideType:d": ["decurrent gills", "gills running down stipe mushroom"],
  "undersideType:f": ["free gills", "gills not attached to stipe"],
  "undersideType:n": ["notched gills mushroom", "sinuate gills"],
  "ringPresence:t": ["mushroom two rings stem", "mushroom double annulus"],
  "volvaPresence:z": ["rhizomorph fungus", "mushroom rhizomorphs cords base"],
  "volvaPresence:r": ["mushroom long rooting stem", "Hymenopellis rooting"],
  "stalkShape:e": ["mushroom swollen stem base"],
  "stalkShape:t": ["mushroom stem narrowing downwards"],
};

// Features where the WHOLE stalk must stay visible -> never crop, pad instead.
const CONTAIN = new Set(["ringPresence", "volvaPresence", "stalkShape"]);
const FREE = /^(CC0|CC BY(-SA)?\b|Public domain|PD)/i;
const NONFREE = /(-NC|-ND)/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fname = (key) => key.replace(":", "-");
const strip = (h = "") => h.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function api(params) {
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({ format: "json", ...params });
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.ok) return r.json();
    if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
    throw new Error(`HTTP ${r.status}`);
  }
  throw new Error("API failed");
}

async function download(url, file) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (r.ok) { fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return true; }
      if (r.status === 429 || r.status >= 500) { await sleep(3000 * (i + 1)); continue; }
      return false; // 403/404 etc: skip this image
    } catch { await sleep(1500 * (i + 1)); }
  }
  return false;
}

async function searchOne(q, seen, list) {
  const json = await api({
    action: "query", generator: "search", gsrsearch: `filetype:bitmap ${q}`,
    gsrnamespace: "6", gsrlimit: "30", prop: "imageinfo",
    iiprop: "url|mime|extmetadata", iiurlwidth: String(THUMB),
  });
  const pages = Object.values(json?.query?.pages || {}).sort((a, b) => a.index - b.index);
  for (const p of pages) {
    if (list.length >= PER_OPTION) break;
    const ii = p.imageinfo?.[0];
    if (!ii || seen.has(p.title)) continue;
    if (!["image/jpeg", "image/png", "image/webp"].includes(ii.mime) || !ii.thumburl) continue;
    const lic = ii.extmetadata?.LicenseShortName?.value || "";
    if (!FREE.test(lic) || NONFREE.test(lic)) continue;
    seen.add(p.title);
    list.push({
      title: p.title,
      thumb: ii.thumburl,
      source: ii.descriptionurl,
      author: strip(ii.extmetadata?.Artist?.value) || "Unknown",
      license: lic,
      licenseUrl: ii.extmetadata?.LicenseUrl?.value || "",
    });
  }
}

async function candidates() {
  fs.mkdirSync(REVIEW, { recursive: true });
  const metaFile = path.join(REVIEW, "candidates.json");
  const args = process.argv.slice(3);
  const force = args.includes("--force");
  const only = args.filter((a) => a.includes(":"));
  const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, "utf8")) : {};

  for (const [key, q] of Object.entries(Q)) {
    if (only.length && !only.includes(key)) continue;
    if (!only.length && !force && meta[key]?.length >= 3) { console.log(`${key} already done, skipping`); continue; }
    process.stdout.write(`${key}  "${q}" ... `);
    const list = [], seen = new Set();
    try {
      for (const query of [q, ...(ALT[key] || [])]) {
        await searchOne(query, seen, list);
        if (list.length >= PER_OPTION) break;
        await sleep(300);
      }
    } catch (e) { console.log("search failed:", String(e)); }

    const dir = path.join(REVIEW, fname(key));
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const ok = [];
    for (const c of list) {
      const ext = c.thumb.toLowerCase().includes(".png") ? "png" : "jpg";
      c.file = `${fname(key)}/${ok.length + 1}.${ext}`;
      if (await download(c.thumb, path.join(REVIEW, c.file))) ok.push(c);
      await sleep(700);
    }
    meta[key] = ok;
    fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2)); // save after every option
    console.log(`${ok.length} candidates`);
    await sleep(400);
  }

  let html = `<meta charset=utf-8><body style="font-family:sans-serif;background:#111;color:#eee"><h2>FungiX candidates</h2>
<p>Pick ONE correct photo per option. Put its number in scripts/morphology-picks.json, e.g. {"capShape:b": 2}</p>`;
  for (const key of Object.keys(Q)) {
    const list = meta[key] || [];
    html += `<h3>${key} — ${Q[key]}</h3><div style="display:flex;flex-wrap:wrap;gap:8px">`;
    if (!list.length) html += `<p style="color:#f88">No candidates. Use your own image in picks.json.</p>`;
    list.forEach((c, i) => {
      html += `<figure style="margin:0;width:220px"><img src="${c.file}" style="width:220px;height:150px;object-fit:cover"><figcaption style="font-size:12px"><b>#${i + 1}</b> ${c.license}<br>${c.title.replace("File:", "").slice(0, 50)}</figcaption></figure>`;
    });
    html += `</div>`;
  }
  fs.writeFileSync(path.join(REVIEW, "index.html"), html);
  if (!fs.existsSync(PICKS)) {
    fs.writeFileSync(PICKS, JSON.stringify(Object.fromEntries(Object.keys(Q).map((k) => [k, null])), null, 2));
  }
  const empty = Object.keys(Q).filter((k) => !(meta[k]?.length));
  console.log(`\nDone. Open ${path.join(REVIEW, "index.html")} and fill scripts/morphology-picks.json`);
  if (empty.length) console.log("No candidates for: " + empty.join(", ") + "  (re-run later or use your own image)");
}

async function build() {
  const sharp = (await import("sharp")).default;
  const meta = JSON.parse(fs.readFileSync(path.join(REVIEW, "candidates.json"), "utf8"));
  const picks = JSON.parse(fs.readFileSync(PICKS, "utf8"));
  fs.mkdirSync(ASSETS, { recursive: true });
  const done = [], missing = [];
  let attrib = "# Morphology reference image attribution\n\n| File | Characteristic | Option key | Source | Author | Licence |\n|---|---|---|---|---|---|\n";

  for (const key of Object.keys(Q)) {
    const n = picks[key];
    const [feature] = key.split(":");
    const out = `${fname(key)}.webp`;
    let input, row;
    if (typeof n === "string" && n.trim()) {            // your own image file
      input = n.trim();
      if (!fs.existsSync(input)) { console.log(`Missing file for ${key}: ${input}`); missing.push(key); continue; }
      row = `| ${out} | ${feature} | ${key} | OWN / OTHER IMAGE (fill source) | (fill author) | (fill licence) |\n`;
    } else {
      const c = n && meta[key]?.[n - 1];
      if (!c) { missing.push(key); continue; }
      input = path.join(REVIEW, c.file);
      row = `| ${out} | ${feature} | ${key} | ${c.source} | ${c.author.replace(/\|/g, "/")} | [${c.license}](${c.licenseUrl}) |\n`;
    }
    const img = sharp(input).rotate();
    await (CONTAIN.has(feature)
      ? img.resize(480, 320, { fit: "contain", background: "#173E2D" })
      : img.resize(480, 320, { fit: "cover", position: "attention" })
    ).webp({ quality: 72 }).toFile(path.join(ASSETS, out));
    done.push([key, out]);
    attrib += row;
  }

  fs.writeFileSync(path.join(ASSETS, "ATTRIBUTION.md"), attrib);
  const lines = done.map(([k, f]) => `  "${k}": require("../assets/morphology/${f}"),`).join("\n");
  fs.writeFileSync(MAPPING,
`// AUTO-GENERATED by scripts/morphology-images.mjs ("build" step). Do not edit by hand.
import type { ImageSourcePropType } from "react-native";

export const MORPHOLOGY_IMAGES: Record<string, ImageSourcePropType> = {
${lines}
};
`);
  console.log(`Built ${done.length}/${Object.keys(Q).length} images.`);
  if (missing.length) console.log("No pick yet (these still use online fallback):\n  " + missing.join("\n  "));
}

const cmd = process.argv[2];
if (cmd === "candidates") await candidates();
else if (cmd === "build") await build();
else console.log("Usage: node scripts/morphology-images.mjs candidates | build");
