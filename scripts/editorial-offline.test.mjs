import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {authoredDrafts} from "./editorial-bot.mjs";
import {verifyRecord, manuscriptHash} from "./editorial-offline.mjs";
const p="content/editorial-reviewed/guide-house-ants-identify.json";
const r=JSON.parse(fs.readFileSync(p,"utf8"));
const d=authoredDrafts().get(r.id);
const b=fs.readFileSync(path.join("public",r.image.path));
test("actual original kitchen image and authored article are bound to review evidence",()=>{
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
