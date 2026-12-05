function materializeFreshPanel(records,systems,compile,emit=()=>{}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)},I=(a,b)=>["imp",a,b],V=n=>["v",n],sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096}),axioms=new Map(sys.axioms.map(a=>[a.id,a.formula]));
 function alpha(t){const m=new Map();function f(x){if(x[0]==="v"){if(!m.has(x[1]))m.set(x[1],m.size);return V("a"+m.get(x[1]))}return [x[0],...x.slice(1).map(f)]}return J(f(t))}
 function replay(tree){let next=0,pos=0,env=new Map(),ledger=[];const fresh=()=>++next,deref=x=>{while(typeof x==="number"&&env.has(x))x=env.get(x);return x};
  function occurs(v,t){t=deref(t);return v===t||Array.isArray(t)&&t.slice(1).some(x=>occurs(v,x))}
  function unify(a,b){a=deref(a);b=deref(b);if(a===b)return;if(typeof a==="number"){ok(!occurs(a,b),"occurs check");env.set(a,b);return}if(typeof b==="number")return unify(b,a);ok(a[0]===b[0]&&a.length===b.length,"clash");for(let i=1;i<a.length;i++)unify(a[i],b[i])}
  function read(){const c=tree[pos++];let f,a;if(c==="D"){const q=read(),p=read();f=fresh();unify(ledger[q].f,I(ledger[p].f,f));a={op:"MP",p,q}}else{ok(/^[123]$/.test(c),"invalid leaf");const id="AX"+c,m=new Map((c==="2"?["?x","?y","?z"]:["?x","?y"]).map(k=>[k,fresh()]));function bind(t){return typeof t==="string"?m.get(t):[t[0],...t.slice(1).map(bind)]}f=bind(axioms.get(id));a={op:"AX",axiom:id,m}}ledger.push({f,a});return ledger.length-1}
  read();ok(pos===tree.length,"trailing proof");const m=new Map();
  function lower(t){let count=0;function go(x){ok(++count<=4096,"formula limit");x=deref(x);if(typeof x==="number"){if(!m.has(x))m.set(x,"a"+m.size);return V(m.get(x))}return [x[0],...x.slice(1).map(go)]}return go(t)}
  const goal=lower(ledger.at(-1).f),program=ledger.map(({a})=>a.op==="MP"?a:{op:"AX",axiom:a.axiom,subst:Object.fromEntries([...a.m].map(([k,v])=>[k,lower(v)]))}),cert=H.certificate(program);ok(eq(H.verify(cert),{formula:goal}),"kernel endpoint");
  for(const [i,x] of ledger.entries())ok(eq(lower(x.f),cert.steps[i].judgement.formula),"kernel line");return {goal,program,cert}
 }
 const node=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+node(x),0),fd=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(fd)),contains=(t,x)=>eq(t,x)||t[0]!=="v"&&t.slice(1).some(y=>contains(y,x));
 const metrics=[],partialCount={n:0},signatures=[],seen=new Set();
 function partial(a,line,target){let t=axioms.get(a.axiom),out=[];const keys=Object.keys(a.subst).sort();function bind(t,k,x){if(typeof t==="string")return t===k?x:t;if(t[0]==="v")return t;return [t[0],...t.slice(1).map(y=>bind(y,k,x))]}
  for(const [i,k] of keys.entries()){t=bind(t,k,a.subst[k]);if(i+1<keys.length){H.check(t,true);out.push({line,afterBinding:i+1,template:t});partialCount.n++}}ok(eq(t,target),"partial template mismatch");return out
 }
 for(const r of records){ok(!seen.has(r.id),"duplicate id");seen.add(r.id);const {goal,program,cert}=replay(r.tree);ok(eq(goal,r.goal),"record goal drift");ok(program.length===r.lines,"length drift");
  const depth=[],tree=[],compressed=[],map=[],unique=new Map(),subtrees=new Set(),partialStates=[],formulas=new Set(),process=[],refs=Array(program.length).fill(0);let maxNodes=0,maxFormulaDepth=0,mp=0;
  for(const [i,s] of cert.steps.entries()){const a=s.action,f=s.judgement.formula;formulas.add(J(f));maxNodes=Math.max(maxNodes,node(f));maxFormulaDepth=Math.max(maxFormulaDepth,fd(f));if(i<program.length-1){ok(!eq(f,goal),"earlier goal copy");process.push({line:i,formula:f})}
   let action;if(a.op==="AX"){ok(!Object.values(a.subst).some(t=>contains(t,goal)),"goal in binding");depth.push(0);tree.push(a.axiom.at(-1));partialStates.push(...partial(a,i,f));action=a}
   else{mp++;refs[a.p]++;refs[a.q]++;depth.push(1+Math.max(depth[a.p],depth[a.q]));tree.push("D"+tree[a.q]+tree[a.p]);action={op:"MP",p:map[a.p],q:map[a.q]}}
   const key=J(action);if(!unique.has(key)){unique.set(key,compressed.length);compressed.push(action)}map.push(unique.get(key));if(i<program.length-1&&tree[i].startsWith("D"))subtrees.add(tree[i])
  }
  ok(tree.at(-1)===r.tree&&r.shape===r.tree.replace(/[123]/g,"A")&&r.depth===depth.at(-1),"structure drift");ok(map.at(-1)===compressed.length-1,"compressed root not last");const cc=H.certificate(compressed);ok(eq(H.verify(cc),{formula:goal}),"compressed control failed");
  const observation={task:"execute_hidden_judgements",system:sys,program,action_interface:"execute_given_AX_MP_program",step_budget:program.length},endpoint={formula:goal};
  emit({id:r.id,observation,V0:{endpoint},V1:{endpoint,process},V2:{endpoint,process,axiomPartials:partialStates},metadata:{role:"public_confirmation_candidate",panel:r.panel,tree:r.tree,shape:r.shape,depth:r.depth,source:"independent_seeded_condensed_detachment"}});
  metrics.push({id:r.id,panel:r.panel,lines:r.lines,depth:r.depth,mp,uniqueJudgements:formulas.size,exactHashconsLines:compressed.length,maxNodes,maxFormulaDepth,alphaEndpoint:alpha(goal)});signatures.push({id:r.id,subtrees});
 }
 const parent=records.map((_,i)=>i);function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}function union(i,j){i=find(i);j=find(j);if(i!==j)parent[Math.max(i,j)]=Math.min(i,j)}
 let largeSharedPairs=0,crossPanelLargeSharedPairs=0,maxSharedProperSubtree=0;
 for(let i=0;i<records.length;i++)for(let j=0;j<i;j++){const a=signatures[i].subtrees,b=signatures[j].subtrees;let longest=0;for(const s of a)if(b.has(s))longest=Math.max(longest,s.length);maxSharedProperSubtree=Math.max(maxSharedProperSubtree,longest);if(longest*2>=Math.min(records[i].lines,records[j].lines)){largeSharedPairs++;crossPanelLargeSharedPairs+=Number(records[i].panel!==records[j].panel);union(i,j)}}
 const groups=new Map();for(const [i,r] of records.entries()){const k=find(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r.id)}const clusters=[...groups.values()].sort((a,b)=>b.length-a.length);
 const byPanel={};for(const k of [...new Set(records.map(r=>r.panel))]){const m=metrics.filter(x=>x.panel===k);byPanel[k]={rows:m.length,length:[Math.min(...m.map(x=>x.lines)),Math.max(...m.map(x=>x.lines))],depth:[Math.min(...m.map(x=>x.depth)),Math.max(...m.map(x=>x.depth))],maxFormulaNodes:Math.max(...m.map(x=>x.maxNodes)),maxFormulaDepth:Math.max(...m.map(x=>x.maxFormulaDepth)),hashconsLength:[Math.min(...m.map(x=>x.exactHashconsLines)),Math.max(...m.map(x=>x.exactHashconsLines))],hashconsAbove73:m.filter(x=>x.exactHashconsLines>73).length,rawLines:m.reduce((s,x)=>s+x.lines,0),compressedLines:m.reduce((s,x)=>s+x.exactHashconsLines,0)}}
 return {summary:{records:records.length,verifiedCertificates:records.length,verifiedCompressedControls:records.length,partialStates:partialCount.n,byPanel,correlation:{definition:"connected if a common proper labeled proof subtree covers at least half the shorter proof",largeSharedPairs,crossPanelLargeSharedPairs,maxSharedProperSubtree,clusters:clusters.length,largest:clusters[0]?.length??0,clusterSizes:clusters.map(x=>x.length)},notes:["All raw proof trees replay; exact action/dependency hash-consed control also replayed. Compression is not a shortest-proof result. Panel categories refer to supplied raw program, not minimal proof.","Cluster metric detects correlated large subproofs; panels not independent samples or sealed tests."]},metrics,clusters}
}
export {materializeFreshPanel};
