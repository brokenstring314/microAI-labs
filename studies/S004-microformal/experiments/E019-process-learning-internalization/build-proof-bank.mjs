function buildBank(source,systems,compile) {
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)};
 const I=(a,b)=>["imp",a,b],V=n=>["v",n],N=a=>I(a,["bot"]);
 const sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const ax=(axiom,subst)=>({op:"AX",axiom,subst}),mp=(p,q)=>({op:"MP",p,q});
 function parseFormula(s){let i=0;function read(){const c=s[i++];if(c==="C")return ["C",read(),read()];if(c==="N")return ["N",read()];if(c&&/^[a-z]$/.test(c))return c;throw Error("formula symbol: "+c)}const t=read();ok(i===s.length,"formula trailing input");return t}
 const schemas=[null,...["CpCqp","CCpCqrCCpqCpr","CCNpNqCqp"].map(parseFormula)];
 function lowerExternal(t){return typeof t==="string"?V(t):t[0]==="C"?I(lowerExternal(t[1]),lowerExternal(t[2])):N(lowerExternal(t[1]))}
 function alpha(t){const m=new Map();function f(u){if(u[0]==="v"){if(!m.has(u[1]))m.set(u[1],m.size);return V("a"+m.get(u[1]))}return [u[0],...u.slice(1).map(f)]}return J(f(t))}
 function expand(s){
  let next=0,pos=0;const env=new Map(),nodes=[],fresh=()=>++next;
  const deref=t=>{while(typeof t==="number"&&env.has(t))t=env.get(t);return t};
  const occurs=(v,t)=>{t=deref(t);return v===t||Array.isArray(t)&&t.slice(1).some(x=>occurs(v,x))};
  function unify(a,b){a=deref(a);b=deref(b);if(a===b)return;if(typeof a==="number"){ok(!occurs(a,b),"occurs check");env.set(a,b);return}if(typeof b==="number")return unify(b,a);ok(a[0]===b[0]&&a.length===b.length,"unification clash");for(let i=1;i<a.length;i++)unify(a[i],b[i])}
  function read(){const c=s[pos++];let f,a;if(c==="D"){const q=read(),p=read();f=fresh();unify(nodes[q].f,["C",nodes[p].f,f]);a=mp(p,q)}
   else if(c&&/^[123]$/.test(c)){const e={};for(const v of c==="2"?"pqr":"pq")e[v]=fresh();const subst=t=>typeof t==="string"?e[t]:[t[0],...t.slice(1).map(subst)];f=subst(schemas[Number(c)]);a={op:"AX",axiom:"AX"+c,e}}else throw Error("proof symbol: "+c);nodes.push({f,a});return nodes.length-1}
  read();ok(pos===s.length,"proof trailing input");const m=new Map();
  function lower(t){t=deref(t);if(typeof t==="number"){if(!m.has(t))m.set(t,"a"+m.size);return V(m.get(t))}return t[0]==="C"?I(lower(t[1]),lower(t[2])):N(lower(t[1]))}
  const goal=lower(nodes.at(-1).f);
  const actions=nodes.map(({a})=>a.op==="MP"?a:ax(a.axiom,Object.fromEntries(Object.entries(a.e).map(([k,v])=>["?"+({p:"x",q:"y",r:"z"}[k]),lower(v)]))));
  const cert=H.certificate(actions);ok(eq(H.verify(cert),{formula:goal}),"kernel endpoint");for(let i=0;i<nodes.length;i++)ok(eq(cert.steps[i].judgement.formula,lower(nodes[i].f)),"kernel line");
  return {goal,cert};
 }
 function native(family,lifts){
  const a=V("p"),b=V("q"),c=V("r"),actions=[],ledger=[];
  function add(act){const j=H.derive(ledger,act);actions.push(act);ledger.push(j);return ledger.length-1}
  const f=i=>ledger[i].formula;
  const lift=(i,x)=>add(mp(i,add(ax("AX1",{"?x":f(i),"?y":x}))));
  let i;
  if(family==="identity"){const j=add(ax("AX1",{"?x":a,"?y":I(a,a)})),k=add(ax("AX2",{"?x":a,"?y":I(a,a),"?z":a})),l=add(mp(j,k)),m=add(ax("AX1",{"?x":a,"?y":a}));i=add(mp(m,l))}
  else if(family==="lift")i=lift(add(ax("AX1",{"?x":a,"?y":b})),c);
  else if(family==="ax3_lift")i=lift(add(ax("AX3",{"?x":a,"?y":b})),c);
  else if(family==="merge"){const j=add(ax("AX1",{"?x":a,"?y":b})),k=add(ax("AX3",{"?x":b,"?y":c})),x=V("s"),y=f(j),z=f(k),u=lift(j,x),v=lift(k,y),w=lift(v,x),d=add(ax("AX2",{"?x":x,"?y":y,"?z":z}));i=add(mp(u,add(mp(w,d))))}
  else throw Error("family");
  for(let j=0;j<lifts;j++)i=lift(i,V("l"+j));ok(i===actions.length-1,"native final index");const cert=H.certificate(actions),goal=f(i);ok(eq(H.verify(cert),{formula:goal}),"native endpoint");return {goal,cert}
 }
 function statsFor(cert){
  const s=cert.steps,trees=[],shapes=[],depths=[],canonical=[],map=new Map(),dag=[],subtrees=new Set(),subshapes=new Set(),intermediate=new Set(),refs=Array(s.length).fill(0),n=t=>t[0]==="v"?1:1+t.slice(1).reduce((a,x)=>a+n(x),0),d=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(d));
  let maxNodes=0,maxFormulaDepth=0,subs=0,mpCount=0;
  for(let i=0;i<s.length;i++){const a=s[i].action,f=s[i].judgement.formula;maxNodes=Math.max(maxNodes,n(f));maxFormulaDepth=Math.max(maxFormulaDepth,d(f));if(i<s.length-1)intermediate.add(alpha(f));let key,structure;
   if(a.op==="AX"){trees.push(a.axiom.at(-1));shapes.push("A");depths.push(0);subs+=Object.keys(a.subst).length;key=J([a.axiom,a.subst]);structure=[a.axiom]}
   else{const {p,q}=a;refs[p]++;refs[q]++;trees.push("D"+trees[q]+trees[p]);shapes.push("D"+shapes[q]+shapes[p]);depths.push(1+Math.max(depths[p],depths[q]));key=J(["MP",canonical[p],canonical[q]]);structure=["MP",canonical[p],canonical[q]];mpCount++;if(i<s.length-1){subtrees.add(trees[i]);subshapes.add(shapes[i])}}
   if(!map.has(key)){map.set(key,dag.length);dag.push(structure)}canonical.push(map.get(key));
  }
  const reached=new Set();function visit(i){if(reached.has(i))return;reached.add(i);const a=s[i].action;if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(s.length-1);ok(reached.size===s.length,"unused lines");
  return {tree:trees.at(-1),shape:shapes.at(-1),dag:J(dag),dagNodes:dag.length,proofDepth:depths.at(-1),lines:s.length,mp:mpCount,substitutions:subs,maxNodes,maxFormulaDepth,reusedRefs:refs.filter(n=>n>1).length,subtrees:[...subtrees].sort(),subshapes:[...subshapes].sort(),intermediate:[...intermediate].sort()}
 }
 const records=[],add=(id,origin,goal,cert,provenance)=>{
  const m=statsFor(cert);records.push({id,observation:{system_id:sys.id,goal},teacher:{endpoint:goal,certificate:cert},metadata:{origin,role:"public_candidate_quarantine",...provenance,alphaEndpoint:alpha(goal),...m}})
 };
 for(const [index,line] of source.split(/\r?\n/).entries()){if(!line.trim())continue;const fields=line.trim().split(/\s+/);ok(/^dProofs/.test(fields[0])&&fields.length>=4,"unrecognized source line "+(index+1));const term=fields[3].split(":")[0];ok(/^[123D]+$/.test(term),"unsupported D term");const {goal,cert}=expand(term);ok(alpha(goal)===alpha(lowerExternal(parseFormula(fields[2]))),"upstream endpoint "+(index+1));ok(cert.steps.length===term.length,"line count");add("pm-"+String(index+1).padStart(4,"0"),"pmGenerator",goal,cert,{sourceLine:index+1,sourceLocator:fields[0]});ok(records.at(-1).metadata.tree===term,"tree mismatch")}
 ok(records.length===1000,"expected exactly 1000 upstream records");
 for(const family of ["identity","lift","ax3_lift","merge"])for(let lifts=0;lifts<=5;lifts++){const {goal,cert}=native(family,lifts);add("native-"+family+"-"+lifts,"native",goal,cert,{family,lifts})}
 function aggregate(rows){const set=k=>new Set(rows.map(r=>r.metadata[k])),sum=k=>rows.reduce((n,r)=>n+r.metadata[k],0),hist=k=>{const o={};for(const r of rows){const x=r.metadata[k];o[x]=(o[x]??0)+1}return o},allSub=new Map(),allShape=new Map(),allFormula=new Map();
  for(const r of rows)for(const [k,m] of [["subtrees",allSub],["subshapes",allShape],["intermediate",allFormula]])for(const t of r.metadata[k])m.set(t,(m.get(t)??0)+1);
  const shared=m=>[...m.values()].filter(n=>n>1).length;
  return {records:rows.length,unique_alpha_endpoints:set("alphaEndpoint").size,distinct_labeled_trees:set("tree").size,distinct_unlabeled_trees:set("shape").size,distinct_structural_exact_hashcons_dags:set("dag").size,distinct_mp_derived_endpoints:new Set(rows.filter(r=>r.metadata.mp>0).map(r=>r.metadata.alphaEndpoint)).size,axiom_only_records:rows.filter(r=>r.metadata.mp===0).length,lines:sum("lines"),mp:sum("mp"),ax:sum("lines")-sum("mp"),substitutions:sum("substitutions"),expanded_step_count:sum("lines")+sum("substitutions"),dag_nodes_after_exact_hashcons:sum("dagNodes"),proof_length_histogram:hist("lines"),proof_depth_histogram:hist("proofDepth"),max_formula_nodes:Math.max(...rows.map(r=>r.metadata.maxNodes)),max_formula_depth:Math.max(...rows.map(r=>r.metadata.maxFormulaDepth)),unique_proper_nonleaf_labeled_subtrees:allSub.size,shared_proper_nonleaf_labeled_subtrees:shared(allSub),unique_proper_nonleaf_unlabeled_subtrees:allShape.size,shared_proper_nonleaf_unlabeled_subtrees:shared(allShape),unique_alpha_intermediate_formulas:allFormula.size,shared_alpha_intermediate_formulas:shared(allFormula),records_with_repeated_line_refs:rows.filter(r=>r.metadata.reusedRefs>0).length}
 }
 const pm=records.filter(r=>r.metadata.origin==="pmGenerator"),nt=records.filter(r=>r.metadata.origin==="native");
 const intersection=k=>{const a=new Set(pm.map(r=>r.metadata[k]));return new Set(nt.map(r=>r.metadata[k]).filter(x=>a.has(x))).size};
 const summary={status:"public_candidate_quarantine",neural_parameters:0,source_records:1000,native_records:24,kernel_certificates_verified:records.length,source_endpoint_checks:pm.length,pm:aggregate(pm),native:aggregate(nt),combined:aggregate(records),source_overlap:{alpha_endpoints:intersection("alphaEndpoint"),labeled_trees:intersection("tree"),unlabeled_trees:intersection("shape"),structural_exact_hashcons_dags:intersection("dag")},notes:["Native constructors port the previous identity/lift/AX3-lift/merge families; one atom-level template per family/lift count, not augmentation or old corpus reproduction.","DAG metric hash-conses identical derivations (AX with equal substitution or MP with equal canonical parents), then compares structural topological lists; not graph-isomorphism canonization.","Shared subtrees count distinct proper nonleaf D terms appearing in more than one record; shared formulas use per-formula alpha normalization.","No split, no augmentation, no B005/B006 audit, no training."]};
 return {records,summary}
}
export {buildBank};
if (typeof process!=="undefined" && process.argv[1]) {
 const {pathToFileURL}=await import("node:url");
 const path=await import("node:path");
 if(import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const fs=await import("node:fs");const crypto=await import("node:crypto");
  const [sourcePath,out,coreOverride]=process.argv.slice(2);if(!sourcePath||!out)throw Error("usage: node build-proof-bank.mjs SOURCE NEW_OUTPUT_DIR [CORE]");
  const corePath=coreOverride?path.resolve(coreOverride):new URL("../../../../src/microproofgen-v2/core.mjs",import.meta.url);
  const source=fs.readFileSync(sourcePath),coreBytes=fs.readFileSync(corePath);
  const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  if(blob(source)!=="f73bc8c59a71be1d84e97e8fb9af78971b49cbfa")throw Error("upstream blob mismatch");
  if(blob(coreBytes)!=="d3600ec23b89358486f22786d744ebb6c649e779")throw Error("E013 core blob mismatch");
  const {systems,compile}=await import(typeof corePath==="string"?pathToFileURL(corePath).href:corePath.href);
  const {records,summary}=buildBank(source.toString("utf8"),systems,compile);
  fs.mkdirSync(out,{recursive:false});
  for(const k of ["observation","teacher","metadata"]){fs.writeFileSync(path.join(out,k+"s.jsonl"),records.map(r=>JSON.stringify({id:r.id,...r[k]})).join("\n")+"\n")}
  fs.writeFileSync(path.join(out,"summary.json"),JSON.stringify(summary,null,2)+"\n");
  const files=fs.readdirSync(out).sort();fs.writeFileSync(path.join(out,"SHA256SUMS"),files.map(f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(out,f))).digest("hex")+"  "+f).join("\n")+"\n");
  console.log(JSON.stringify(summary,null,2));
 }
}
