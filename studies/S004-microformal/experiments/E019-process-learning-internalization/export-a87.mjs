// Unified public closeout export. Never creates a sealed confirmation set.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
import {buildBank} from "./build-proof-bank.mjs";
import {buildAlternatives} from "./build-proof-alternatives.mjs";
import {buildNDPilot} from "./build-nd-test-pilot.mjs";
import {buildClassicalPilot} from "./build-classical-test-pilot.mjs";
import {materializeFreshPanel} from "./materialize-fresh-panel.mjs";
import {buildDifficultyPilot} from "./build-difficulty-pilot.mjs";
import {auditFollowupCorrelation} from "./audit-a8-followup-correlation.mjs";
import {buildFinalPublicPanel} from "./build-a87-public-panel.mjs";
const [source,outArg]=process.argv.slice(2);
if(!source||!outArg)throw Error("usage: node export-a87.mjs PINNED_UPSTREAM_FILE NEW_OUTPUT_DIRECTORY");
const here=fileURLToPath(new URL("./",import.meta.url)),root=fileURLToPath(new URL("../../../../",import.meta.url)),out=path.resolve(outArg);
const J=JSON.stringify,ok=(x,m)=>{if(!x)throw Error(m)},eq=(a,b)=>J(a)===J(b),json=n=>JSON.parse(fs.readFileSync(path.join(here,n),"utf8")),jl=p=>fs.readFileSync(path.join(root,p),"utf8").trim().split(/\r?\n/).map(JSON.parse);
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const role=json("a87-data-manifest.json"),expected=json("a87-public-panel.json"),trainAudit=json("a87-training-audit.json"),bench=json("a87-benchmark-audit.json"),legacy=json("a87-legacy-audit.json");
for(const m of [role,expected,trainAudit,bench,legacy])for(const [p,h] of Object.entries(m.source_pins))ok(blob(fs.readFileSync(path.join(root,p)))===h,"source blob mismatch "+p);
const upstream=fs.readFileSync(source);ok(blob(upstream)===expected.upstream_blob,"upstream blob mismatch");
const study="studies/S004-microformal/experiments/";
const assets={...json("a87-panel-inputs.json").assets,ndManifest:json("a8-nd-pilot.json"),clManifest:json("a8-classical-pilot.json"),freshManifest:json("fresh-panel-focused.json"),chainManifest:json("a8-chain-depth-pilot.json"),balancedManifest:json("a8-chain-rebalanced.json"),b005:jl(study+"E014-formal-difficulty-pilot/cases-H.jsonl"),b006:jl(study+"E015-formal-benchmark-expansion/archive-H.jsonl")};
const deps={systems,compile,buildBank,buildAlternatives,buildNDPilot,buildClassicalPilot,materializeFreshPanel,buildDifficultyPilot,auditFollowupCorrelation};
fs.mkdirSync(out);
try{
 const run=(n,args)=>{const r=spawnSync(process.execPath,[path.join(here,n),...args],{stdio:"inherit"});ok(r.status===0&&!r.error,n+" failed "+(r.error??r.status))};
 run("export-a7r.mjs",[path.resolve(source),path.join(out,"primary")]);
 const rebuilt=buildFinalPublicPanel(deps,assets,upstream.toString("utf8"));
 const {status,source_pins,upstream_blob,...manifest}=expected;ok(eq(rebuilt.manifest,manifest),"final panel drift");
 const d=path.join(out,"diagnostic");fs.mkdirSync(d);
 const rows=rebuilt.candidates,roles=new Map(role.diagnostic.rows.map(r=>[r.id,r]));
 ok(rows.length===roles.size,"diagnostic role count");
 const H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const write=(n,rs)=>fs.writeFileSync(path.join(d,n),rs.map(J).join("\n")+"\n",{flag:"wx"});
 write("observations.jsonl",rows.map(r=>({id:r.id,task:"execute_hidden_judgements",system:systems().hilbert,program:r.certificate.steps.map(s=>s.action),action_interface:"execute_given_AX_MP_program",step_budget:r.certificate.steps.length})));
 write("labels.jsonl",rows.map(r=>({id:r.id,endpoint:{formula:H.verify(r.certificate).formula},process:r.certificate.steps.slice(0,-1).map((s,i)=>({index:i,formula:s.judgement.formula}))})));
 write("private-metadata.jsonl",rows.map(({certificate,goal,...r})=>({...r,...roles.get(r.id)})));
 fs.writeFileSync(path.join(d,"panel.json"),J(expected.panelPairs)+"\n",{flag:"wx"});
 run("replay-a8-6.mjs",[path.join(out,"transfer")]);
 const primary=JSON.parse(fs.readFileSync(path.join(out,"primary","summary.json"),"utf8")),transfer=JSON.parse(fs.readFileSync(path.join(out,"transfer","summary.json"),"utf8"));
 ok(Object.entries(role.primary.counts).every(([k,v])=>primary.counts[k]===v),"primary count drift");
 ok(transfer.T4Targets===67&&transfer.T5Rows===162&&transfer.T5Pairs===81,"transfer count drift");
 fs.writeFileSync(path.join(out,"manifest.json"),J(role)+"\n",{flag:"wx"});
 // Inference-only physical staging: no teacher files, no private metadata.
 const inference=path.join(out,"inference");fs.mkdirSync(inference);
 for(const n of ["dev","test","fresh_public"])fs.copyFileSync(path.join(out,"primary",n,"observations.jsonl"),path.join(inference,n+".jsonl"));
 fs.copyFileSync(path.join(d,"observations.jsonl"),path.join(inference,"diagnostic.jsonl"));
 for(const n of ["T4","T5"])fs.copyFileSync(path.join(out,"transfer",n+"-observations.jsonl"),path.join(inference,n+".jsonl"));
 function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)])}
 const files=walk(out).sort(),sums=[];
 for(const f of files){const h=crypto.createHash("sha256");for await(const c of fs.createReadStream(f))h.update(c);sums.push(h.digest("hex")+"  "+path.relative(out,f).split(path.sep).join("/"))}
 fs.writeFileSync(path.join(out,"SHA256SUMS"),sums.join("\n")+"\n",{flag:"wx"});
 console.log(J({status:"public_export_completed_not_sealed",primary:primary.counts,diagnostics:rows.length,transfer}));
}catch(e){fs.writeFileSync(path.join(out,"FAILED"),String(e)+"\n");throw e}
