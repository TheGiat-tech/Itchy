import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {authoredDrafts} from "./editorial-bot.mjs";
import {verifyRecord, manuscriptHash, morphologyReviewPassed, seedMorphologyReady, seedPublicationAllowed} from "./editorial-offline.mjs";
const p="content/editorial-reviewed/guide-german-cockroach-identify.json";
const r=JSON.parse(fs.readFileSync(p,"utf8"));
const d=authoredDrafts().get(r.id);
const b=fs.readFileSync(path.join("public",r.image.path));
test("actual original generated kitchen image and authored article are bound to review evidence",()=>{
 assert.equal(verifyRecord(r,d,b),true);
 assert.equal(r.draftSha256,manuscriptHash(d));
});
test("reject changed article, corrupt image, stock provider, missing visual approval, and unsafe path",()=>{
 assert.throws(()=>verifyRecord(r,{...d,title:d.title+"!"},b));
 const corrupted=Buffer.from(b);corrupted[100]^=1;
 assert.throws(()=>verifyRecord(r,d,corrupted));
 assert.throws(()=>verifyRecord({...r,image:{...r.image,provider:"stock"}},d,b));
 assert.throws(()=>verifyRecord({...r,visualReview:{...r.visualReview,pass:false}},d,b));
 assert.throws(()=>verifyRecord({...r,image:{...r.image,path:"/images/../bad.webp"}},d,b));
});

test("strict seed completion still rejects legacy approval without morphology evidence",()=>{
 const legacy={...r,visualReview:{...r.visualReview}};delete legacy.visualReview.morphology;
 assert.equal(morphologyReviewPassed(legacy),false);
 assert.equal(seedMorphologyReady([legacy],1),false);
 const m={version:1,pass:true,mode:"visible-subject",imageSha256:r.image.sha256,taxon:"Formicidae",referenceImages:["https://commons.wikimedia.org/wiki/File:Example.jpg"],scientificReferences:["https://example.org/entomology"],observedFeatures:["Six legs in three pairs","Jointed antennae","Body segments visible","Plausible relative scale"],findings:"Synthetic test fixture for evidence schema only.",limitations:"Fixture does not authenticate a species photo."};
 const upgraded={...r,visualReview:{...r.visualReview,morphology:m}};
 assert.equal(morphologyReviewPassed(upgraded),true);
 assert.equal(seedMorphologyReady([upgraded],1),true);
 assert.equal(seedMorphologyReady([upgraded,legacy],2),false);
 assert.equal(morphologyReviewPassed({...upgraded,image:{...r.image,sha256:"bad"}}),false);
 assert.throws(()=>verifyRecord({...upgraded,visualReview:{...upgraded.visualReview,morphology:{...m,referenceImages:[]}}},d,b));
 assert.throws(()=>verifyRecord({...legacy,kind:"weekly"},d,b));
 const action={...r,visualReview:{...r.visualReview,morphology:{version:1,pass:true,mode:"context-only",imageSha256:r.image.sha256,noVisibleArthropod:true,referenceImages:[],findings:"Synthetic fixture for a prevention scene without animals.",limitations:"No species is depicted in this synthetic test."}}};
 assert.equal(morphologyReviewPassed(action),true);
});

test("progressive release permits only the exact previously approved legacy image or strict morphology",()=>{
 const legacy={...r,visualReview:{...r.visualReview}};delete legacy.visualReview.morphology;
 const allowlist={[legacy.id]:legacy.image.sha256};
 assert.equal(seedPublicationAllowed(legacy,allowlist),true);
 assert.equal(seedPublicationAllowed(legacy,{}),false);
 assert.equal(seedPublicationAllowed({...legacy,id:"guide-new-unreviewed"},allowlist),false);
 assert.equal(seedPublicationAllowed({...legacy,image:{...legacy.image,sha256:"0".repeat(64)}},allowlist),false);
 assert.equal(seedPublicationAllowed({...legacy,kind:"weekly"},allowlist),false);
 assert.equal(seedMorphologyReady([legacy],1),false);
 const context={...r,visualReview:{...r.visualReview,morphology:{version:1,pass:true,mode:"context-only",imageSha256:r.image.sha256,noVisibleArthropod:true,referenceImages:[],findings:"Synthetic fixture for a prevention scene without animals.",limitations:"No species is depicted in this synthetic test."}}};
 assert.equal(seedPublicationAllowed(context,{}),true);
});

test("only the seven exact owner-approved licensed documentary photos pass, with attribution and morphology",()=>{
 const policy=JSON.parse(fs.readFileSync("content/editorial-publication-policy.json","utf8"));
 const approvals=policy.licensedImageApprovals;
 assert.equal(Object.keys(approvals).length,7);
 assert.deepEqual(policy.legacyImageHashes,{});
 for(const id of Object.keys(approvals)){
  const row=JSON.parse(fs.readFileSync("content/editorial-reviewed/"+id+".json","utf8"));
  const draft=authoredDrafts().get(id), image=fs.readFileSync(path.join("public",row.image.path));
  assert.equal(verifyRecord(row,draft,image,approvals),true);
  assert.equal(morphologyReviewPassed(row),true);
  assert.throws(()=>verifyRecord(row,draft,image,{}),"unapproved photo cannot pass");
  assert.throws(()=>verifyRecord({...row,image:{...row.image,author:"not verified"}},draft,image,approvals));
  assert.throws(()=>verifyRecord({...row,image:{...row.image,license:"CC BY 4.0",licenseUrl:"https://creativecommons.org/licenses/by/4.0/"}},draft,image,approvals));
  assert.throws(()=>verifyRecord({...row,image:{...row.image,originalSha256:"0".repeat(64)}},draft,image,approvals));
  assert.throws(()=>verifyRecord({...row,kind:"weekly"},draft,image,approvals));
  const corrupt=Buffer.from(image);corrupt[100]^=1;
  assert.throws(()=>verifyRecord(row,draft,corrupt,approvals));
 }
});
