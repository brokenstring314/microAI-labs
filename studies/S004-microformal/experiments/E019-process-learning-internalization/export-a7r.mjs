// Reproduce the audited public A7-R primary candidate, not a sealed benchmark.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {buildBank} from "./build-proof-bank.mjs";
import {buildAlternatives} from "./build-proof-alternatives.mjs";
import {buildA7R} from "./build-a7r-candidates.mjs";
import {materializeFreshPanel} from "./materialize-fresh-panel.mjs";
import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
const [sourcePath,outArg]=process.argv.slice(2);
if(!sourcePath||!outArg)throw Error("usage: node export-a7r.mjs SOURCE NEW_OUTPUT_DIR");
const root=fileURLToPath(new URL("../../../../",import.meta.url)),here=fileURLToPath(new URL("./",import.meta.url)),out=path.resolve(outArg);
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const check=(v,m)=>{if(!v)throw Error(m)};
const readPinned=(p,h)=>{const b=fs.readFileSync(p);check(blob(b)===h,"blob mismatch: "+p);return b};
const json=n=>JSON.parse(fs.readFileSync(path.join(here,n),"utf8"));
const scale=JSON.parse(readPinned(path.join(here,"a7r-scale-summary.json"),"9ce7cabb8863cfb28f17baafaf93d40e446fdef0"));
const final=JSON.parse(readPinned(path.join(here,"a7r-final-reservation.json"),"5ffa073646fe38906a8911bad4d05fefd45f3c5b"));
for(const [p,h] of Object.entries(scale.source_pins))readPinned(path.join(root,p),h);
const freshReservation=json("fresh-panel-reservation.json");
readPinned(path.join(here,"materialize-fresh-panel.mjs"),freshReservation.materializer_blob);
const source=readPinned(sourcePath,scale.upstream_blob).toString("utf8");
const reservation={...json("strict-candidate-reservation-v1.json"),evalRecipes:json("strict-candidate-pilot.json").evalRecipes};
const fresh=json("fresh-panel-focused.json").records;
const jsonl=p=>fs.readFileSync(path.join(root,p),"utf8").split(/\r?\n/).filter(l=>l.trim()).map(JSON.parse);
const b005=jsonl("studies/S004-microformal/experiments/E014-formal-difficulty-pilot/cases-H.jsonl"),b006=jsonl("studies/S004-microformal/experiments/E015-formal-benchmark-expansion/archive-H.jsonl");
const bank=buildBank(source,systems,compile),alts=buildAlternatives(bank,systems,compile);
const retained=new Set(final.retainedInternalIds),freshIds=new Set(final.retainedFreshIds);
const partitions=["train","dev","test","fresh_public"],keys=["observation","V0","V1","V2","metadata"],names=["observations.jsonl","V0.jsonl","V1.jsonl","V2.jsonl","private-metadata.jsonl"];
const fds={},counts=Object.fromEntries(partitions.map(p=>[p,0])),ids=new Set(),files=[];
fs.mkdirSync(out);
try{
 for(const p of partitions){fs.mkdirSync(path.join(out,p));fds[p]=[];for(const n of names){const rel=p+"/"+n;files.push(rel);fds[p].push(fs.openSync(path.join(out,rel),"wx"))}}
 function emit(p,row){check(partitions.includes(p),"unexpected partition");check(!ids.has(row.id),"duplicate id");ids.add(row.id);counts[p]++;keys.forEach((k,i)=>fs.writeFileSync(fds[p][i],JSON.stringify({id:row.id,...row[k]})+"\n"))}
 const rebuilt=buildA7R(bank,alts,reservation,fresh,freshReservation,b005,b006,systems,compile,{maxScale:16000,emit:row=>{const p=row.metadata.partition;if(p==="train"||retained.has(row.id))emit(p,row)}});
 check(rebuilt.summary.fingerprintFNV1a32===scale.fingerprintFNV1a32,"generation fingerprint drift");
 const panel=materializeFreshPanel(fresh.filter(r=>freshIds.has(r.id)),systems,compile,row=>emit("fresh_public",row));
 check(JSON.stringify(panel.summary)===JSON.stringify(freshReservation.summary),"fresh panel summary drift");
 for(const p of partitions)check(counts[p]===final.counts[p],"count drift "+p);
 check(ids.size===final.counts.total,"total drift");for(const id of [...retained,...freshIds])check(ids.has(id),"reserved id missing "+id);
 for(const [n,v] of [["summary.json",{status:final.status,counts,trainingPrefixes:final.train.nestedPrefixes,rebuild:rebuilt.summary,fresh:panel.summary}],["reservation.json",final]]){fs.writeFileSync(path.join(out,n),JSON.stringify(v,null,2)+"\n");files.push(n)}
}catch(e){fs.writeFileSync(path.join(out,"FAILED"),String(e)+"\n");throw e}
finally{for(const a of Object.values(fds))for(const fd of a)fs.closeSync(fd)}
const sums=[];for(const rel of files.sort()){const h=crypto.createHash("sha256");for await(const chunk of fs.createReadStream(path.join(out,rel)))h.update(chunk);sums.push(h.digest("hex")+"  "+rel)}
fs.writeFileSync(path.join(out,"SHA256SUMS"),sums.join("\n")+"\n",{flag:"wx"});
console.log(JSON.stringify({status:final.status,counts},null,2));
