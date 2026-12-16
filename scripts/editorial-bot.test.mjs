import test from "node:test";
import assert from "node:assert/strict";
import {inventory,seedPlan,localCalendar,weeklyTopic,similarity,validateDraft,authoredDrafts,seedQueue} from "./editorial-bot.mjs";
test("catalog has exactly two distinct angles per pest",()=>{
 const catalog=inventory(), plan=seedPlan(catalog);
 assert.ok(catalog.length>=20);
 assert.equal(plan.length,catalog.length*2);
 assert.equal(new Set(plan.map(x=>x.id)).size,plan.length);
 for(const p of catalog) assert.equal(plan.filter(x=>x.slug===p.slug).length,2);
});
test("Israel date, seasonal variation and non-repetition",()=>{
 assert.equal(localCalendar(new Date("2026-12-31T22:30:00Z")).date,"2027-01-01");
 const date=new Date("2026-12-16T12:00:00Z");
 const first=weeklyTopic(date), used=new Set([first.id]);
 assert.equal(first.season,12);
 assert.notEqual(weeklyTopic(date,used).id,first.id);
 for(let i=0;i<4;i++)used.add(weeklyTopic(date,used).id);
 assert.equal(weeklyTopic(date,used),null);
 assert.notEqual(weeklyTopic(new Date("2026-07-16T12:00:00Z")).slug,first.slug);
});
test("reject short drafts, HTML and generic image prompts",()=>{
 const valid={title:"נמלים במטבח",subtitle:"זיהוי סימנים ומניעה בבית",imageAlt:"נמלים ליד הכיור במטבח",imageBrief:Array(70).fill("context").join(" "),body:"## זיהוי\n"+Array(200).fill("בדיקת סימנים במטבח").join(" ")+"\n## מניעה\nתוכן\n## טיפול\nתוכן"};
 assert.equal(validateDraft(valid),true);
 assert.throws(()=>validateDraft({...valid,body:"קצר"}));
 assert.throws(()=>validateDraft({...valid,body:valid.body+"<script>"}));
 assert.throws(()=>validateDraft({...valid,imageBrief:"ant"}));
 assert.throws(()=>validateDraft(valid,[{title:"כותרת אחרת",body:valid.body}]));
 assert.equal(similarity(valid.body,valid.body),1);
});

test("authored manuscripts have valid distinct text, image briefs and catalog IDs",()=>{
 const drafts=authoredDrafts(), ids=new Set(seedPlan().map(t=>t.id)), previous=[];
 assert.equal(drafts.size,ids.size,"Every planned guide must have a complete authored manuscript");
 for(const id of ids) assert.ok(drafts.has(id),id+" missing manuscript");
 for(const [id,d] of drafts){
  assert.ok(ids.has(id),id+" not in catalog");
  assert.ok(Array.isArray(d.sources)&&d.sources.length>=2,id+" missing sources");
  assert.ok(d.sources.every(s=>s[1].startsWith("https://")));
  assert.equal(validateDraft(d,previous),true,id);
  previous.push(d);
 }
 console.log("Authored manuscript coverage: "+drafts.size+"/"+ids.size);
});

test("seed retries cannot block untouched authored guides",()=>{
 const plan=["a","b","c","d","e"].map(id=>({id})), done=new Set(["d"]), authored=new Map(plan.map(t=>[t.id,{}]));
 assert.deepEqual(seedQueue(plan,done,authored,{a:{attempts:3},b:{attempts:1}}).map(t=>t.id),["c","e","b","a"]);
});
