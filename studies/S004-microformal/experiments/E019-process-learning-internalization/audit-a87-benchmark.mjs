// A8.7 selected public panel vs complete public B005/B006 Hilbert witnesses.
export function auditA87Benchmark(systems,compile,panel,b005,archive,data){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096});
 ok(eq(data.tasks.filter(r=>r.family==="H"),archive),"B006 H archive drift");
 function alpha(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],m.size);return ["v","a"+m.get(t[1])]}return [t[0],...t.slice(1).map(x=>alpha(x,m))]}
 const n=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+n(x),0);
 function match(a,b,m){if(a[0]==="v"){const k=a[1],v=J(b);if(m.has(k))return m.get(k)===v;m.set(k,v);return true}return a[0]===b[0]&&a.length===b.length&&a.slice(1).every((x,i)=>match(x,b[i+1],m))}
 const end=new Map(),inter=new Map(),bind=new Map(),shape=new Map(),all=[];let certificates=0;
 function add(tab,t,id,line){const a=alpha(t),k=J(a);if(!tab.has(k))tab.set(k,{t:a,n:n(a),source:id,line})}
 function take(id,c,goal){ok(eq(H.verify(c),{formula:goal}),"benchmark goal "+id);certificates++;const sh=[];
  for(const [i,s] of c.steps.entries()){const a=s.action;if(i===c.steps.length-1)add(end,s.judgement.formula,id,i);else add(inter,s.judgement.formula,id,i);if(a.op==="AX"){sh.push("A");for(const t of Object.values(a.subst))add(bind,t,id,i)}else sh.push("D"+sh[a.q]+sh[a.p])}
  if(!shape.has(sh.at(-1)))shape.set(sh.at(-1),id);
 }
 for(const r of b005)if(r.certificate)take("B005/"+r.id,r.certificate,r.goal);
 for(const r of archive)if(r.type==="derive")take("B006/"+r.id,data.proofs[r.label.proofRef].certificate,r.observation.goal);
 const exact=(tab,key)=>({count:+tab.has(key),example:tab.has(key)?{id:tab.get(key).source,line:tab.get(key).line}:null});
 const comparisons={endpoint:0,forward:0,reverse:0};
 function scan(tab,g,gn,direction){let count=0,example=null;for(const v of tab.values()){let yes=false;if(direction!==2&&v.n<=gn){comparisons[direction===0?"endpoint":"forward"]++;yes=match(v.t,g,new Map())}if(!yes&&direction!==1&&gn<=v.n){comparisons[direction===0?"endpoint":"reverse"]++;yes=match(g,v.t,new Map())}if(yes){count++;example??={id:v.source,line:v.line}}}return {count,example}}
 const hits=[];for(const r of panel.selected){const g=alpha(r.goal),key=J(g),gn=n(g),row={id:r.id,endpointAlpha:exact(end,key),endpointEitherInstance:scan(end,g,gn,0),intermediateAlpha:exact(inter,key),intermediateToGoalInstance:scan(inter,g,gn,1),goalToIntermediateInstance:scan(inter,g,gn,2),bindingRootAlpha:exact(bind,key),fullShape:{count:+shape.has(r.metrics.shape),example:shape.get(r.metrics.shape)??null}};all.push(row);if(Object.entries(row).some(([k,v])=>k!=="id"&&v.count))hits.push(row)}
 const flags=["endpointAlpha","endpointEitherInstance","intermediateAlpha","intermediateToGoalInstance","bindingRootAlpha","fullShape"];
 const exclusion=all.filter(r=>flags.some(k=>r[k].count)).map(r=>r.id);
 return {summary:{selected:all.length,certificates,archiveHRows:archive.length,distinct:{endpoints:end.size,intermediates:inter.size,bindings:bind.size,shapes:shape.size},comparisons,quarantine:exclusion,reverseOnly:all.filter(r=>r.goalToIntermediateInstance.count&&!exclusion.includes(r.id)).map(r=>r.id)},hits,allRows:all,notes:["All B005 and B006 Hilbert positive witness certificates independently replayed. Full unlabeled rooted proof shape mismatch is a necessary-condition exclusion for exact/alpha-identical complete proof programs, not a semantic independence claim. Reverse candidate-to-old-intermediate instances reported separately. B005/B006 remain public calibration."]};
}
