import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
import {generate} from "./generate.mjs";
import {enrich,materialize} from "./enrich.mjs";

const dest=process.argv[2];
if(!dest)throw Error("Usage: node build.mjs NEW_OUTPUT_DIRECTORY");
const previous=["H","E","R"].flatMap(f=>readFileSync(new URL("../E014-formal-difficulty-pilot/cases-"+f+".jsonl",import.meta.url),"utf8").trim().split("\n").map(JSON.parse)).filter(t=>t.certificate);
const data=enrich(generate(systems,compile,previous),compile,previous);
const expected=JSON.parse(readFileSync(new URL("./summary-v02.json",import.meta.url),"utf8"));
const {config,materialized,...summary}=expected;
if(JSON.stringify(data.summary)!==JSON.stringify(summary))throw Error("Generated summary differs from frozen v0.2");
const jsonl=xs=>xs.map(x=>JSON.stringify(x)).join("\n")+"\n";
mkdirSync(dest,{recursive:false});
function write(name,content){writeFileSync(join(dest,name),content,{flag:"wx"})}
write("observations.jsonl",jsonl(data.tasks.map(t=>({id:t.id,...materialize(data,t)}))));
write("labels.jsonl",jsonl(data.tasks.map(t=>({id:t.id,family:t.family,group:t.group,type:t.type,label:t.label,meta:t.meta}))));
write("proofs.jsonl",jsonl(Object.entries(data.proofs).map(([id,p])=>({id,...p}))));
write("systems.json",JSON.stringify(data.catalogs,null,2)+"\n");
write("summary.json",JSON.stringify(expected,null,2)+"\n");
console.log("Exported "+data.tasks.length+" tasks to "+dest);
