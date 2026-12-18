#!/usr/bin/env node
// Ingest explicitly reviewed generated assets and exact owner-approved licensed photographs. No billable AI API.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import matter from "gray-matter";
import {authoredDrafts, seedPlan, validateDraft, localCalendar, weeklyTopic} from "./editorial-bot.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const reviewed=path.join(root,"content/editorial-reviewed");
const stage=path.join(root,"content/editorial-staging");
const articles=path.join(root,"content/articles");
const statePath=path.join(root,"content/editorial-state.json");
const statusPath=path.join(root,"content/editorial-seed-status.json");
const policyPath=path.join(root,"content/editorial-publication-policy.json");
const progressPath=path.join(root,"content/editorial-progressive-state.json");
const hash=x=>crypto.createHash("sha256").update(x).digest("hex");
export const manuscriptHash=d=>hash(JSON.stringify(d));
const files=(p,re)=>fs.existsSync(p)?fs.readdirSync(p).filter(x=>re.test(x)).sort():[];
const insist=(x,msg)=>{if(!x)throw Error(msg)};
const licenseUrls={
 "Public domain":"https://creativecommons.org/publicdomain/mark/1.0/",
 "CC BY 2.0":"https://creativecommons.org/licenses/by/2.0/",
 "CC BY 3.0":"https://creativecommons.org/licenses/by/3.0/",
 "CC BY 4.0":"https://creativecommons.org/licenses/by/4.0/",
 "CC BY-SA 2.5":"https://creativecommons.org/licenses/by-sa/2.5/",
 "CC BY-SA 3.0":"https://creativecommons.org/licenses/by-sa/3.0/",
 "CC BY-SA 4.0":"https://creativecommons.org/licenses/by-sa/4.0/"
};
const licensedFields=["sha256","originalSha256","sourceUrl","author","license","licenseUrl","changes","taxon","sourceNote"];
const validLicensedApproval=a=>a&&/^[a-f0-9]{64}$/.test(a.sha256)&&/^[a-f0-9]{64}$/.test(a.originalSha256)&&/^https:\/\/commons\.wikimedia\.org\/wiki\/File(?::|%3A)/i.test(a.sourceUrl)&&typeof a.author==="string"&&a.author.trim().length>1&&Object.hasOwn(licenseUrls,a.license)&&licenseUrls[a.license]===a.licenseUrl&&typeof a.taxon==="string"&&a.taxon.length>=4&&typeof a.changes==="string"&&a.changes.length>=20&&/^\d{4}-\d{2}-\d{2}$/.test(a.approvedAt);
export function licensedPhotoApproved(r,approvals={}){
 const a=approvals[r?.id], img=r?.image;
 return r?.kind==="seed"&&img?.provider==="licensed-photograph"&&validLicensedApproval(a)&&licensedFields.every(k=>img[k]===a[k])&&r.visualReview?.criteria?.ownerApprovedLicensedPhoto===true&&r.visualReview.criteria.originalGeneration===false&&morphologyReviewPassed(r)&&r.visualReview.morphology.mode==="visible-subject"&&r.visualReview.morphology.taxon===img.taxon&&r.visualReview.morphology.referenceImages.includes(img.sourceUrl);
}
const goodSources=s=>Array.isArray(s)&&s.length>=2&&s.every(x=>Array.isArray(x)&&x.length===2&&typeof x[0]==="string"&&typeof x[1]==="string"&&/^https:\/\//.test(x[1]))&&new Set(s.map(x=>x[1])).size>=2;
// Morphology approval binds explicit visual-reference evidence to the exact asset.
export function morphologyReviewPassed(r){
 const m=r?.visualReview?.morphology;
 if(!m||m.version!==1||m.pass!==true||m.imageSha256!==r?.image?.sha256||typeof m.findings!=="string"||m.findings.length<40||typeof m.limitations!=="string"||m.limitations.length<20)return false;
 if(m.mode==="context-only")return m.noVisibleArthropod===true&&Array.isArray(m.referenceImages)&&m.referenceImages.length===0;
 if(m.mode!=="visible-subject"||typeof m.taxon!=="string"||m.taxon.length<4)return false;
 return Array.isArray(m.referenceImages)&&m.referenceImages.length>=1&&m.referenceImages.every(x=>typeof x==="string"&&/^https:\/\/commons\.wikimedia\.org\/wiki\/File(?::|%3A)/i.test(x))&&Array.isArray(m.scientificReferences)&&m.scientificReferences.length>=1&&m.scientificReferences.every(x=>typeof x==="string"&&/^https:\/\//.test(x))&&Array.isArray(m.observedFeatures)&&m.observedFeatures.length>=4&&m.observedFeatures.every(x=>typeof x==="string"&&x.length>=8);
}
export function seedMorphologyReady(seed,target){
 return seed.length===target&&seed.every(morphologyReviewPassed);
}
// The owner requested progressive publication of the existing reviewed catalog.
export function seedPublicationAllowed(r,legacyImageHashes={}){
 return r?.kind==="seed"&&(morphologyReviewPassed(r)||(r?.visualReview?.morphology===undefined&&Object.hasOwn(legacyImageHashes,r.id)&&legacyImageHashes[r.id]===r?.image?.sha256));
}
function readPublicationPolicy(topics){
 if(!fs.existsSync(policyPath))return null;
 const p=JSON.parse(fs.readFileSync(policyPath,"utf8"));
 insist(p.schema===1&&p.mode==="progressive-reviewed"&&p.weeklyRequiresCompleteMorphology===true&&p.legacyImageHashes&&typeof p.legacyImageHashes==="object"&&!Array.isArray(p.legacyImageHashes),"Invalid progressive publication policy");
 insist(Object.entries(p.legacyImageHashes).every(([id,h])=>topics.has(id)&&/^[a-f0-9]{64}$/.test(h)),"Invalid legacy release allowlist");
 const approved=p.licensedImageApprovals??{};
 insist(typeof approved==="object"&&!Array.isArray(approved)&&Object.entries(approved).every(([id,a])=>topics.has(id)&&validLicensedApproval(a)),"Invalid licensed photo approvals");
 return p;
}
export function verifyRecord(r,d,bytes,licensedApprovals={}){
 insist(r.schema===1&&["seed","weekly"].includes(r.kind)&&/^(guide|season)-[a-z0-9-]+$/.test(r.id)&&d.id===r.id,"Invalid approved ID");
 insist(r.draftSha256===manuscriptHash(d),"Manuscript changed after review: "+r.id);
 validateDraft(d);
 insist(r.textReview?.pass===true&&r.visualReview?.pass===true&&r.textReview.method==="web-research"&&r.visualReview.method==="direct-visual-inspection"&&goodSources(r.textReview.sources),"Missing factual or visual review: "+r.id);
 insist(typeof r.textReview.findings==="string"&&r.textReview.findings.length>=40&&typeof r.visualReview.findings==="string"&&r.visualReview.findings.length>=30&&["context","naturalScale","plausibleAnatomy","noTextOrWatermark"].every(k=>r.visualReview.criteria?.[k]===true),"Incomplete review evidence");
 if(r.kind==="weekly"||r.visualReview.morphology!==undefined)insist(morphologyReviewPassed(r),"Missing or invalid morphology evidence: "+r.id);
 const img=r.image;
 const licensed=img?.provider==="licensed-photograph";
 if(licensed)insist(licensedPhotoApproved(r,licensedApprovals),"Licensed photo lacks exact owner, source, license or morphology approval: "+r.id);
 else {
  insist(img&&["chatgpt-imagegen","flux2-klein-4b","flux1-schnell"].includes(img.provider)&&typeof img.prompt==="string"&&img.prompt.length>=150&&r.visualReview.criteria.originalGeneration===true,"Image lacks generation provenance");
  if(img.provider.startsWith("flux"))insist(img.license==="Apache-2.0"&&Number.isInteger(img.seed)&&typeof img.model==="string","Missing FLUX provenance");
 }
 insist(/^[a-f0-9]{64}$/.test(img.sha256)&&img.path==="/images/articles/"+(licensed?"licensed":"generated")+"/"+r.id+"-"+img.sha256.slice(0,12)+".webp","Unsafe or mismatched asset path");
 insist(Buffer.isBuffer(bytes)&&bytes.length>=15000&&bytes.length<=5000000&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"&&hash(bytes)===img.sha256,"Missing, invalid or altered image: "+r.id);
 insist(/^\d{4}-\d{2}-\d{2}$/.test(r.reviewedAt)&&!Number.isNaN(Date.parse(r.reviewedAt)),"Invalid review date");
 return true;
}
function compile(r,d,topic,date){
 const links=r.textReview.sources.map(([title,uri])=>"["+title.replace(/[\[\]<>\x60{}\r\n]/g,"")+"](<"+uri.replace(/[<>\s]/g,"")+">)").join("\n\n");
 const licensed=r.image.provider==="licensed-photograph";
 const front={titleHebrew:d.title,subtitle:d.subtitle,description:d.subtitle,date,updatedAt:date,pestType:topic,category:"מדריכים",image:r.image.path,imageAlt:d.imageAlt,imageProvider:licensed?"Licensed documentary photograph":"AI-generated editorial illustration",imageSha256:r.image.sha256,editorialVersion:2,editorialReviewStatus:"passed",visualReviewStatus:"passed",editorialReviewMethod:"Web research and direct AI visual inspection"};
 if(licensed)Object.assign(front,{imageCredit:r.image.author,imageSource:r.image.sourceUrl,imageLicense:r.image.license,imageLicenseUrl:r.image.licenseUrl,imageChanges:r.image.changes,imageTaxon:r.image.taxon});
 const disclosure=licensed?"התמונה היא צילום תיעודי ממאגר מורשה, הממחיש מין מתועד, ואינה כלי לזיהוי ודאי של מפגע בבית.":"התמונה היא המחשה מקורית שנוצרה באמצעות בינה מלאכותית ואינה צילום תיעודי או כלי לזיהוי ודאי.";
 return matter.stringify(d.body+"\n\n## מקורות והרחבה\n\n"+links+"\n\n"+disclosure+" התוכן עבר בדיקה בעזרת בינה מלאכותית; אין בכך תחליף לייעוץ מקצועי.\n",front);
}
function main(apply){
 const plan=seedPlan(), topics=new Map(plan.map(t=>[t.id,t])), drafts=authoredDrafts(), seed=new Map(), weekly=[], hashes=new Set();
 const policy=readPublicationPolicy(topics);
 insist(drafts.size===topics.size&&[...topics.keys()].every(id=>drafts.has(id)),"Authored catalog incomplete");
 for(const f of files(reviewed,/\.json$/)){
  const r=JSON.parse(fs.readFileSync(path.join(reviewed,f),"utf8"));
  insist(f===r.id+".json","Review filename/id mismatch");
  const d=r.kind==="seed"?drafts.get(r.id):r.draft;
  insist(d&&r.image&&typeof r.image.path==="string"&&/^\/images\/articles\/(?:generated|licensed)\/[a-z0-9-]+\.webp$/.test(r.image.path),"Unknown reviewed article or unsafe path");
  verifyRecord(r,d,fs.readFileSync(path.join(root,"public",r.image.path)),policy?.licensedImageApprovals??{});
  insist(!hashes.has(r.image.sha256),"Duplicate reviewed image");
  hashes.add(r.image.sha256);
  if(r.kind==="seed"){insist(topics.has(r.id),"Unknown seed ID");seed.set(r.id,{r,d})}
  else {insist(r.id.startsWith("season-")&&typeof r.topicName==="string"&&r.topicName.length>3,"Invalid weekly article");weekly.push({r,d})}
 }
 const previous=[...drafts.values()];
 for(const {d} of weekly){validateDraft(d,previous);previous.push(d)}
 console.log("Reviewed offline seed: "+seed.size+"/"+plan.length+"; verified unique image hashes: "+hashes.size);
 const morphologyReviewed=[...seed.values()].filter(({r})=>morphologyReviewPassed(r)).length;
 console.log("Morphology-reviewed seed: "+morphologyReviewed+"/"+plan.length+"; "+(seed.size-morphologyReviewed)+" pending strict review.");
 const active=fs.existsSync(statePath);
 const complete=seedMorphologyReady([...seed.values()].map(({r})=>r),plan.length);
 const progress=fs.existsSync(progressPath)?JSON.parse(fs.readFileSync(progressPath,"utf8")):null;
 if(policy){
  insist(seed.size>0&&[...seed.values()].every(({r})=>seedPublicationAllowed(r,policy.legacyImageHashes)),"Progressive seed requires strict morphology or an exact pre-release legacy hash");
  if(progress)insist(progress.version===3&&Array.isArray(progress.seedIds)&&progress.seedIds.every(id=>seed.has(id))&&Array.isArray(progress.retiredSlugs),"Progressive publication cannot silently lose a previously published guide");
 }
 if(weekly.length&&(!active||!complete))throw Error("Weekly publishing cannot begin before all 150 seed guides pass morphology review");
 for(const {r} of weekly){
  const candidates=new Set();for(let i=0;i<5;i++){const t=weeklyTopic(new Date(r.reviewedAt+"T12:00:00Z"),candidates);if(t)candidates.add(t.id)}
  insist(candidates.has(r.id),"Weekly topic/date does not match seasonal calendar: "+r.id);
 }
 if(!apply)return;
 if(policy){
  fs.mkdirSync(stage,{recursive:true});
  fs.mkdirSync(articles,{recursive:true});
  const old=progress?progress.retiredSlugs:active?JSON.parse(fs.readFileSync(statePath,"utf8")).retiredSlugs:files(articles,/\.mdx?$/).map(f=>f.replace(/\.mdx?$/,""));
  const activatedAt=progress?.activatedAt??(active?JSON.parse(fs.readFileSync(statePath,"utf8")).activatedAt:localCalendar().date);
  // First switch removes the retired catalogue from the live route; Git history retains it.
  if(!progress&&!active)for(const f of files(articles,/\.mdx?$/))fs.unlinkSync(path.join(articles,f));
  for(const [id,{r,d}] of seed){
   const content=compile(r,d,topics.get(id).name,r.reviewedAt);
   fs.writeFileSync(path.join(stage,id+".mdx"),content);
   fs.writeFileSync(path.join(articles,id+".mdx"),content);
  }
  for(const f of files(stage,/\.mdx?$/))if(!seed.has(f.replace(/\.mdx?$/,"")))fs.unlinkSync(path.join(stage,f));
  const published=files(articles,/^guide-.*\.mdx$/);
  insist(published.length===seed.size&&published.every(f=>seed.has(f.replace(/\.mdx$/,""))),"Published guide inventory differs from the verified seed");
  const current=files(articles,/\.mdx?$/);
  insist(current.every(f=>seed.has(f.replace(/\.mdx?$/,""))||f.startsWith("season-")),"A retired article remains published");
  for(const f of published){
   const id=f.replace(/\.mdx$/,""), {r}=seed.get(id);
   const front=matter(fs.readFileSync(path.join(articles,f),"utf8")).data;
   insist(front.editorialVersion===2&&front.image===r.image.path&&front.imageSha256===r.image.sha256,"Published image mismatch: "+id);
  }
  fs.writeFileSync(progressPath,JSON.stringify({version:3,mode:"progressive-reviewed",seedIds:published.map(f=>f.replace(/\.mdx$/,"")),retiredSlugs:old,activatedAt,seedComplete:complete},null,2)+"\n");
  fs.writeFileSync(statusPath,JSON.stringify({authored:drafts.size,staged:seed.size,published:published.length,total:plan.length,morphologyReviewed,morphologyTarget:plan.length,legacyReviewPending:seed.size-morphologyReviewed,mode:"offline-reviewed",publication:"progressive",updatedAt:localCalendar().date},null,2)+"\n");
  if(complete&&!active)fs.writeFileSync(statePath,JSON.stringify({version:2,seedIds:plan.map(t=>t.id),retiredSlugs:old,activatedAt,mode:"offline-reviewed"},null,2)+"\n");
  console.log("Progressive live guides: "+published.length+"/"+plan.length+"; "+old.length+" retired slugs; "+(seed.size-morphologyReviewed)+" images pending morphology audit.");
 }else if(!active){
  fs.mkdirSync(stage,{recursive:true});
  for(const [id,{r,d}] of seed)fs.writeFileSync(path.join(stage,id+".mdx"),compile(r,d,topics.get(id).name,r.reviewedAt));
  for(const name of files(stage,/\.mdx?$/))if(!seed.has(name.replace(/\.mdx?$/,"")))fs.unlinkSync(path.join(stage,name));
  fs.writeFileSync(statusPath,JSON.stringify({authored:drafts.size,staged:seed.size,total:plan.length,morphologyReviewed,morphologyTarget:plan.length,mode:"offline-reviewed",updatedAt:localCalendar().date},null,2)+"\n");
  if(seedMorphologyReady([...seed.values()].map(({r})=>r),plan.length)){
   const expected=new Set(plan.map(t=>t.id+".mdx")), staged=files(stage,/\.mdx?$/);
   insist(staged.length===expected.size&&staged.every(x=>expected.has(x)),"Incomplete staged replacement");
   const old=files(articles,/\.mdx?$/);
   for(const f of old)fs.unlinkSync(path.join(articles,f));
   for(const f of staged)fs.renameSync(path.join(stage,f),path.join(articles,f));
   fs.writeFileSync(statePath,JSON.stringify({version:2,seedIds:plan.map(t=>t.id),retiredSlugs:old.map(x=>x.replace(/\.mdx?$/,"")),activatedAt:localCalendar().date,mode:"offline-reviewed"},null,2)+"\n");
   console.log("All reviewed articles installed; site build required before commit.");
  }else console.log("Old published articles retained unchanged; both complete seed and morphology-reference review required.");
 }
 if(active&&complete||policy&&complete){
  const current=files(articles,/^season-.*\.mdx$/);
  let last=current.map(f=>String(matter(fs.readFileSync(path.join(articles,f),"utf8")).data.date)).sort().at(-1);
  for(const {r,d} of weekly.sort((a,b)=>a.r.reviewedAt.localeCompare(b.r.reviewedAt))){
   const dest=path.join(articles,r.id+".mdx");if(fs.existsSync(dest))continue;
   insist(r.reviewedAt<=localCalendar().date&&(!last||Date.parse(r.reviewedAt)-Date.parse(last)>=7*86400000),"Weekly interval or date invalid");
   fs.writeFileSync(dest,compile(r,d,r.topicName,r.reviewedAt),{flag:"wx"});last=r.reviewedAt;
  }
 }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{insist(["--check","--apply"].includes(process.argv[2]),"Use --check or --apply");main(process.argv[2]==="--apply")}catch(e){console.error(e.message);process.exitCode=1}
}
