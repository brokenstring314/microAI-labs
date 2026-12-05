// Native Node export of public diagnostics, NOT training or a hidden test.
// Usage: node export-a8-public.mjs /path/to/top1000SmallestConclusions_1to39Steps.txt /new/output
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
import {buildBank} from "./build-proof-bank.mjs";
import {buildAlternatives} from "./build-proof-alternatives.mjs";
import {buildNDPilot} from "./build-nd-test-pilot.mjs";
import {buildClassicalPilot} from "./build-classical-test-pilot.mjs";
import {materializeFreshPanel} from "./materialize-fresh-panel.mjs";
import {buildDifficultyPilot} from "./build-difficulty-pilot.mjs";
import {buildChainDepthPilot} from "./build-chain-depth-pilot.mjs";
import {auditFollowupCorrelation} from "./audit-a8-followup-correlation.mjs";
import {rebalanceChains} from "./rebalance-chain-depth.mjs";
import {runT4Pilot} from "./run-t4-public-pilot.mjs";
import {buildForkJoinPilot} from "./build-fork-join-pilot.mjs";
const [sourcePath,outArg]=process.argv.slice(2);
if(!sourcePath||!outArg)throw Error("usage: node export-a8-public.mjs SOURCE NEW_OUTPUT_DIR");
const root=fileURLToPath(new URL("../../../../",import.meta.url)),here=fileURLToPath(new URL("./",import.meta.url)),out=path.resolve(outArg);
const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)},blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const json=n=>JSON.parse(fs.readFileSync(path.join(here,n),"utf8")),jl=p=>fs.readFileSync(path.join(root,p),"utf8").trim().split(/\r?\n/).map(JSON.parse);
const manifests=["a8-followup-correlation.json","a8-chain-rebalanced.json","a8-t4-public-results.json","a8-fork-join-pilot.json","a8-chain-rebalanced-train-audit.json"].map(json);
for(const m of manifests)for(const [p,h] of Object.entries(m.source_pins))ok(blob(fs.readFileSync(path.join(root,p)))===h,"source drift: "+p);
const source=fs.readFileSync(sourcePath);ok(blob(source)==="f73bc8c59a71be1d84e97e8fb9af78971b49cbfa","upstream drift");
const bank=buildBank(source.toString("utf8"),systems,compile),alts=buildAlternatives(bank,systems,compile),fresh=json("fresh-panel-focused.json").records;
const b5=jl("studies/S004-microformal/experiments/E014-formal-difficulty-pilot/cases-H.jsonl"),b6=jl("studies/S004-microformal/experiments/E015-formal-benchmark-expansion/archive-H.jsonl");
const nd=buildNDPilot(bank,alts,fresh,b5,b6,systems,compile),cl=buildClassicalPilot(bank,alts,fresh,nd.records,b5,b6,systems,compile);
const oldClusters=json("a8-combined-correlation-audit.json").clusters,retained=new Set(oldClusters.flatMap(x=>x.ids)),H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096}),rows=[];
for(const r of nd.records)if(retained.has(r.id))rows.push({...r,source:"ND"});
for(const r of cl.records)if(retained.has(r.id))rows.push({...r,source:r.provenance.kind==="target"?"classical_target":"lemma_composition"});
materializeFreshPanel(fresh.filter(r=>retained.has(r.id)),systems,compile,r=>rows.push({id:r.id,source:"fresh",family:r.metadata.panel,goal:r.V0.endpoint.formula,certificate:H.certificate(r.observation.program)}));
ok(rows.length===546,"old count");
const diff=buildDifficultyPilot(rows,systems,compile,oldClusters),keep=new Set(json("a8-followup-train-audit.json").retainedIds);
for(const v of diff.variants)if(keep.has(v.id))rows.push({id:v.id,source:"instance_"+v.panel,certificate:v.certificate,lineage:[v.parent]});
const direct=json("a8-direct-dag-pilot.json").records;
materializeFreshPanel(direct.filter(r=>keep.has(r.id)),systems,compile,r=>rows.push({id:r.id,source:"direct_dag",certificate:H.certificate(r.observation.program)}));
const blocked=[...bank.records,...alts.records].map(r=>r.teacher.endpoint).concat([...fresh,...nd.records,...cl.records,...direct].map(r=>r.goal),b5.filter(r=>r.certificate).map(r=>r.goal),b6.filter(r=>r.type==="derive").map(r=>r.observation.goal));
const chain=buildChainDepthPilot(systems,compile,blocked,{seed:807,attemptLimit:4096,quota:24});ok(eq(chain.summary,json("a8-chain-depth-pilot.json").screened.summary),"chain replay drift");
for(const r of chain.pairs)if(keep.has(r.id))rows.push({id:r.id+"-left",source:"chain_depth",certificate:r.left.certificate,lineage:[r.id+"-right"]},{id:r.id+"-right",source:"chain_depth",certificate:r.right.certificate});
ok(rows.length===629,"old joint count");const correlation=auditFollowupCorrelation(rows,546);
for(const k of ["summary","clusters","lineageClusters","motifConservativeClusters"])ok(eq(correlation[k],manifests[0][k]),"correlation drift: "+k);
const original=json("a8-chain-depth-pilot.json").screened.pairs,balanced=rebalanceChains(original,systems,compile);
const strip=x=>x&&{low:{tree:x.low.tree,metrics:x.low.metrics},high:{tree:x.high.tree,metrics:x.high.metrics},totalDelta:x.totalDelta,histL1:x.histL1};
ok(eq(balanced.rows.map(r=>({...r,chosen:strip(r.chosen),requested:strip(r.requested)})),manifests[1].rows),"rebalanced replay drift");
const matched=[],chainGoals=original.map((r,i)=>{const v=balanced.rows[i];ok(r.id===v.id&&v.chosen,"missing pair");for(const side of ["low","high"])matched.push({id:r.id+"-rebalanced-"+side,source:"chain_rebalanced",family:"chain_association",pair:r.id,side,certificate:v.chosen[side].certificate,metrics:v.chosen[side].metrics});return {id:r.id,goal:r.goal,certificate:v.chosen.low.certificate,alternative:v.chosen.high.certificate}});
const t4=runT4Pilot(systems,compile,b5,chainGoals);ok(eq(t4.summary,manifests[2].summary)&&eq(t4.chainControl,manifests[2].chainControl),"T4 replay drift");
const compact=x=>{const {certificate,...s}=x;return {...s,program:certificate?.steps.map(t=>t.action)??null}};
ok(eq(t4.results.map(r=>({...r,fixed:compact(r.fixed),goal:compact(r.goal)})),manifests[2].results),"T4 row replay drift");
const fork=buildForkJoinPilot(systems,compile,b5);ok(eq(fork.summary,manifests[3].summary)&&eq(fork.records.map(({certificate,...r})=>({...r,program:certificate.steps.map(x=>x.action)})),manifests[3].records),"fork replay drift");
fs.mkdirSync(out,{recursive:false});const files=[];
function save(name,value,jsonl=false){const f=path.join(out,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,jsonl?value.map(J).join("\n")+"\n":J(value)+"\n",{flag:"wx"});files.push(name)}
function execution(prefix,records){const observations=[],labels=[],metadata=[];
 for(const r of records){const c=r.certificate,goal=H.verify(c).formula;
 observations.push({id:r.id,observation:{task:"execute_hidden_judgements",system:systems().hilbert,program:c.steps.map(s=>s.action),action_interface:"execute_given_AX_MP_program",step_budget:c.steps.length}});
 labels.push({id:r.id,endpoint:{formula:goal},process:c.steps.slice(0,-1).map((s,i)=>({line:i,formula:s.judgement.formula}))});
 metadata.push({id:r.id,source:r.source??"fork_join_calibration",family:r.family??null,pair:r.pair??null,side:r.side??null,lineage:r.lineage??[],metrics:r.metrics??null})}
 save(prefix+"/observations.jsonl",observations,true);save(prefix+"/labels.jsonl",labels,true);save(prefix+"/private-metadata.jsonl",metadata,true)
}
execution("historical-629",rows);execution("rebalanced-48",matched);execution("fork-join-6",fork.records);
save("historical-629/clusters.json",correlation);
save("T4/observations.jsonl",t4.observations,true);save("T4/private-labels.jsonl",t4.privateLabels,true);save("T4/baseline-results.json",manifests[2]);
save("summary.json",{status:"public_calibration_only_not_sealed",historicalPrograms:rows.length,rebalancedPrograms:matched.length,forkPrograms:fork.records.length,T4Targets:t4.observations.length,warning:"Partitions intentionally overlap by source/goal. Strip join IDs and metadata before inference. Never combine these counts as independent families or train on these artifacts."});
const sums=files.sort().map(f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(out,f))).digest("hex")+"  "+f);
fs.writeFileSync(path.join(out,"SHA256SUMS"),sums.join("\n")+"\n",{flag:"wx"});
console.log(J({out,files:files.length,verified:true}));
