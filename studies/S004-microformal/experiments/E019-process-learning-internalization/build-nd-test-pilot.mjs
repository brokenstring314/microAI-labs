// A8 pilot: simply typed implicational natural deduction, compiled to Hilbert.
function buildNDPilot(bank,alts,publicFresh,b005,b006,systems,compile,{seed=801,attempts=2400,quotaPerFamily=32}={}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},I=(a,b)=>["imp",a,b],V=n=>["v",n],sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096});
 let state=seed>>>0;const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)},pick=a=>a[rand(a.length)];
 const v=id=>({tag:"var",id}),l=(id,b)=>({tag:"lam",id,b}),app=(f,x)=>({tag:"app",f,x});
 const chain=(xs,b)=>xs.reduceRight((t,x)=>l(x,t),b);
 const apply=(f,xs)=>xs.reduce(app,f);
 let serial=0;const fresh=()=>++serial;
 function gen(family){
  serial=0;const n=3+rand(5),ids=Array.from({length:n},fresh),vs=ids.map(v);
  const perm=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=rand(i+1);[b[i],b[j]]=[b[j],b[i]]}return b};
  let b;
  if(family==="composition"){const a=perm(vs);b=a.slice(0,-1).reduceRight((t,x)=>app(x,t),a.at(-1))}
  else if(family==="fork"){const a=perm(vs),h=a[0],x=a.at(-1);const bs=a.slice(1,-1).map(f=>app(f,x));b=apply(h,bs)}
  else if(family==="permutation"){const a=perm(vs);b=apply(a[0],a.slice(1))}
  else if(family==="contraction"){const a=perm(vs),args=a.slice(1);const k=1+rand(args.length);args.splice(rand(args.length+1),0,args[k-1]);b=apply(a[0],args)}
  else if(family==="higher_order"){const a=perm(vs),k=fresh();b=apply(a[0],[l(k,apply(a[1],[v(k),...a.slice(3)])),a[2]])}
  else if(family==="nested"){const a=perm(vs),k=fresh(),j=fresh();b=apply(a[0],[l(k,apply(a[1],[v(k),l(j,apply(a[2],[v(j),...a.slice(3)]))]))])}
  else if(family==="branch_mix"){const a=perm(vs),k=fresh();b=apply(a[0],[app(a[1],a.at(-1)),l(k,apply(a[2],[v(k),...a.slice(3,-1)]))])}
  else if(family==="random_normal"){const rec=(scope,budget)=>{if(budget<=1||rand(5)===0)return v(pick(scope));if(rand(4)===0){const i=fresh();return l(i,rec([...scope,i],budget-1))}const k=1+rand(Math.min(3,budget-1));return apply(v(pick(scope)),Array.from({length:k},()=>rec(scope,Math.max(1,Math.floor((budget-1)/k)))))};b=rec(ids,5+rand(11))}
  else throw Error("family");return chain(ids,b)
 }
 function infer(t){let next=0;const env=new Map(),subs=new Map(),type=new Map(),vt=new Map(),f=()=>++next;
  function deref(t){while(typeof t==="number"&&subs.has(t))t=subs.get(t);return t}
  function occurs(a,b){b=deref(b);return a===b||Array.isArray(b)&&b.slice(1).some(x=>occurs(a,x))}
  function un(a,b){a=deref(a);b=deref(b);if(a===b)return;if(typeof a==="number"){if(occurs(a,b))throw Error("not simply typable");subs.set(a,b);return}if(typeof b==="number")return un(b,a);ok(a[0]===b[0],"type clash");un(a[1],b[1]);un(a[2],b[2])}
  function go(n){let ty;if(n.tag==="var"){ok(env.has(n.id),"unbound variable");ty=env.get(n.id)}else if(n.tag==="lam"){const a=f();env.set(n.id,a);vt.set(n.id,a);ty=I(a,go(n.b));env.delete(n.id)}else{const a=go(n.f),b=go(n.x);ty=f();un(a,I(b,ty))}type.set(n,ty);return ty}
  const root=go(t),names=new Map();function lower(x){x=deref(x);if(typeof x==="number"){if(!names.has(x))names.set(x,V("a"+names.size));return names.get(x)}return I(lower(x[1]),lower(x[2]))}
  const goal=lower(root);return {goal,type:n=>lower(type.get(n)),binder:id=>lower(vt.get(id))}
 }
 const ax=(axiom,subst)=>({op:"AX",axiom,subst}),mp=(p,q)=>({op:"MP",p,q});
 function compileND(term,ty){
  // A proof node is an assumption, an AX instance, or MP with references to nodes.
  // Deduction theorem with dependency-aware lifting and memoization.
  let uid=0;const nodes=new Map();
  function node(action,formula,deps,parents=[]){const key=J([action,parents.map(x=>x.id)]);if(nodes.has(key))return nodes.get(key);const z={id:++uid,action,formula,deps,parents};nodes.set(key,z);return z}
  const axi=(id,x,y,z)=>{const a=ax(id,id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y});return node(a,H.derive([],a).formula,new Set())};
  function elim(a,b){ok(b.formula[0]==="imp"&&eq(a.formula,b.formula[1]),"ND MP mismatch");return node({op:"MP"},b.formula[2],new Set([...a.deps,...b.deps]),[a,b])}
  function identity(A){const p=axi("AX1",A,I(A,A)),q=axi("AX2",A,I(A,A),A),s=elim(p,q);return elim(axi("AX1",A,A),s)}
  function abstract(id,A,root){const memo=new Map();function go(n){if(memo.has(n.id))return memo.get(n.id);let z;if(!n.deps.has(id))z=elim(n,axi("AX1",n.formula,A));else if(n.action.op==="ASSUME"){ok(n.action.id===id&&eq(n.formula,A),"wrong discharge");z=identity(A)}else{const [a,b]=n.parents;ok(n.action.op==="MP","dependency on AX");z=elim(go(a),elim(go(b),axi("AX2",A,a.formula,n.formula)))}memo.set(n.id,z);return z}return go(root)}
  function go(t){if(t.tag==="var")return node({op:"ASSUME",id:t.id},ty.type(t),new Set([t.id]));if(t.tag==="app")return elim(go(t.x),go(t.f));return abstract(t.id,ty.binder(t.id),go(t.b))}
  const root=go(term);ok(!root.deps.size&&eq(root.formula,ty.goal),"closed proof");const order=[],seen=new Map();function visit(n){if(seen.has(n.id))return seen.get(n.id);ok(n.action.op!=="ASSUME","undischarged assumption");const ps=n.parents.map(visit),i=order.length;seen.set(n.id,i);order.push(n.action.op==="MP"?mp(ps[0],ps[1]):n.action);return i}
  visit(root);ok(order.length<=512,"pilot line bound");const cert=H.certificate(order);ok(eq(H.verify(cert),{formula:ty.goal}),"kernel endpoint");return cert
 }
 function alpha(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],V("a"+m.size));return m.get(t[1])}return [t[0],...t.slice(1).map(x=>alpha(x,m))]}
 const akey=t=>J(alpha(t)),nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+nodes(x),0),depth=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(depth));
 function match(a,b,m){if(a[0]==="v"){const k=a[1],s=J(b);if(m.has(k))return m.get(k)===s;m.set(k,s);return true}return a[0]===b[0]&&a.length===b.length&&a.slice(1).every((x,i)=>match(x,b[i+1],m))}
 const related=(a,b)=>match(a,b,new Map())||match(b,a,new Map()),contains=(t,g)=>eq(t,g)||t[0]!=="v"&&t.slice(1).some(x=>contains(x,g));
 // Rooted tree shapes (bounded expansion) and canonical DAGs. Large subtree comparisons use exact interned IDs, not hashes.
 const treeIntern=new Map(),treeLen=[],shapeIntern=new Map(),shapeLen=[];
 function intern(m,l,k,n){if(!m.has(k)){m.set(k,l.length);l.push(n)}return m.get(k)}
 function structure(cert){const ts=[],ss=[],ds=[],refs=Array(cert.steps.length).fill(0),sub=new Set(),shape=[];let maxNodes=0,maxDepth=0;
  for(const [i,x] of cert.steps.entries()){const a=x.action;maxNodes=Math.max(maxNodes,nodes(x.judgement.formula));maxDepth=Math.max(maxDepth,depth(x.judgement.formula));if(a.op==="AX"){ts.push(intern(treeIntern,treeLen,a.axiom,1));ss.push(intern(shapeIntern,shapeLen,"A",1));ds.push(0);shape.push("A")}else{refs[a.p]++;refs[a.q]++;ts.push(intern(treeIntern,treeLen,"D:"+ts[a.q]+":"+ts[a.p],1+treeLen[ts[a.q]]+treeLen[ts[a.p]]));ss.push(intern(shapeIntern,shapeLen,"D:"+ss[a.q]+":"+ss[a.p],1+shapeLen[ss[a.q]]+shapeLen[ss[a.p]]));ds.push(1+Math.max(ds[a.q],ds[a.p]));const q=shape[a.q],p=shape[a.p];shape.push(q!==null&&p!==null&&q.length+p.length+1<=100000?"D"+q+p:null);if(i<cert.steps.length-1)sub.add(ts[i])}}
  return {tree:ts.at(-1),shapeId:ss.at(-1),shape:shape.at(-1),expandedLines:treeLen[ts.at(-1)],lines:cert.steps.length,depth:ds.at(-1),maxNodes,maxFormulaDepth:maxDepth,reusedDerived:refs.filter((n,i)=>n>1&&cert.steps[i].action.op==="MP").length,sub}
 }
 const base=[...bank.records,...alts.records],blocked=[...base.map(r=>r.teacher.endpoint),...publicFresh.map(r=>r.goal),...b005.filter(r=>r.certificate).map(r=>r.goal),...b006.filter(r=>r.type==="derive").map(r=>r.observation.goal)],uniqueBlocked=[...new Map(blocked.map(t=>[akey(t),t])).values()];
 const blockedShape=new Set([...base.map(r=>r.metadata.shape),...publicFresh.map(r=>r.shape)]),baseInter=new Set(base.flatMap(r=>r.teacher.certificate.steps.map(s=>akey(s.judgement.formula))));
 const families=["composition","fork","permutation","contraction","higher_order","nested","branch_mix","random_normal"],byFamily=Object.fromEntries(families.map(f=>[f,0])),counters={attempts:0,untypable:0,boundRejected:0,knownEndpoint:0,knownIntermediate:0,panelEndpoint:0,knownShape:0,panelShape:0,copyRisk:0,retained:0},records=[],structures=[],acceptedShapes=new Set();
 for(let i=0;i<attempts;i++){const family=families[i%families.length];if(byFamily[family]>=quotaPerFamily)continue;counters.attempts++;const term=gen(family);let ty;
  try{ty=infer(term)}catch(e){if(e.message==="not simply typable"){counters.untypable++;continue}throw e}
  if(nodes(ty.goal)>129){counters.boundRejected++;continue}if(uniqueBlocked.some(t=>related(t,ty.goal))){counters.knownEndpoint++;continue}if(baseInter.has(akey(ty.goal))){counters.knownIntermediate++;continue}if(records.some(r=>related(r.goal,ty.goal))){counters.panelEndpoint++;continue}
  let cert;try{cert=compileND(term,ty)}catch(e){if(/limit|bound/.test(e.message)){counters.boundRejected++;continue}throw e}
  const st=structure(cert),g=ty.goal;if(cert.steps.at(-1).action.op!=="MP"||cert.steps.slice(0,-1).some(s=>eq(s.judgement.formula,g))||cert.steps.some(s=>s.action.op==="AX"&&Object.values(s.action.subst).some(t=>contains(t,g)))){counters.copyRisk++;continue}
  if(blockedShape.has(st.shape)){counters.knownShape++;continue}if(acceptedShapes.has(st.shapeId)){counters.panelShape++;continue}
  acceptedShapes.add(st.shapeId);byFamily[family]++;const id="a8-nd-"+String(records.length+1).padStart(4,"0");
  records.push({id,family,term,goal:g,certificate:cert,metrics:{lines:st.lines,depth:st.depth,expandedLines:st.expandedLines,maxNodes:st.maxNodes,maxFormulaDepth:st.maxFormulaDepth,reusedDerived:st.reusedDerived,shape:st.shape}});structures.push(st);counters.retained++;
 }
 // Correlation across accepted rows: shared exact labeled unfolded subtree >= half shorter unfolded root.
 const parent=records.map((_,i)=>i);function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}function union(i,j){i=find(i);j=find(j);if(i!==j)parent[Math.max(i,j)]=Math.min(i,j)}
 let sharedPairs=0;for(let i=0;i<structures.length;i++)for(let j=0;j<i;j++){const a=structures[i],b=structures[j];let max=0;for(const s of a.sub)if(b.sub.has(s))max=Math.max(max,treeLen[s]);if(max*2>=Math.min(a.expandedLines,b.expandedLines)){sharedPairs++;union(i,j)}}
 const clusters=new Map();for(let i=0;i<records.length;i++){const k=find(i);if(!clusters.has(k))clusters.set(k,[]);clusters.get(k).push(records[i].id)}
 const panel=records.reduce((m,r)=>{const l=r.metrics.lines>73,d=r.metrics.depth>18,k=l?(d?"long_deep":"long"):(d?"deep":"structural");m[k]=(m[k]??0)+1;return m},{});
 return {records,summary:{status:"public_development_only",seed,attempts,quotaPerFamily,byFamily,counters,panels:panel,clusters:[...clusters.values()].map(x=>x.length).sort((a,b)=>b-a),sharedPairs,rawLines:records.reduce((n,r)=>n+r.metrics.lines,0),maxLines:Math.max(0,...records.map(r=>r.metrics.lines)),maxDepth:Math.max(0,...records.map(r=>r.metrics.depth)),maxFormulaNodes:Math.max(0,...records.map(r=>r.metrics.maxNodes)),reusedDerivedRecords:records.filter(r=>r.metrics.reusedDerived>0).length,notes:["Implication-only simply typed lambda proof terms, not arbitrary classical natural deduction. AX3 not required. Dependency-aware deduction theorem compiles to AX1/AX2/MP; only closed terms admitted, actual E013 replay.","Known source/public fresh full tree and bidirectional positive endpoint instance screening, A1/A2 intermediate alpha check. Actual augmented training, historical archive and full B005/B006 witness checks remain separate. Pilot not sealed or scored."]},clusters:[...clusters.values()]}
}
export {buildNDPilot};
