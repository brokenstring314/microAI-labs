function generateFreshPanel(bank,alts,b005,b006,systems,compile,{seed=20261206,attemptLimit=160000,quota=24,prior=[]}={}){
 const J=JSON.stringify,ok=(x,m)=>{if(!x)throw Error(m)},eq=(a,b)=>J(a)===J(b),V=n=>["v",n],I=(a,b)=>["imp",a,b],sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096});
 let state=seed>>>0;function rand(n){state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)}
 const ax=(id,subst)=>({op:"AX",axiom:id,subst}),mp=(p,q)=>({op:"MP",p,q});
 function norm(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],m.size);return V("a"+m.get(t[1]))}return [t[0],...t.slice(1).map(x=>norm(x,m))]}
 const alpha=t=>J(norm(t)),nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+nodes(x),0);
 const source=[...bank.records,...alts.records],positive=[...source.map(r=>r.teacher.endpoint),...b005.filter(r=>r.certificate).map(r=>r.goal),...b006.filter(r=>r.type==="derive").map(r=>r.observation.goal)],blocked=[...new Map(positive.map(t=>[alpha(t),t])).values()];
 const shapes=new Set([...source.map(r=>r.metadata.shape),...prior.map(r=>r.shape)]),accepted=[...prior],panels={structural:[],long:[],deep:[],long_deep:[]};for(const r of prior)panels[r.panel].push(r);
 function match(a,b,m){if(a[0]==="v"){const k=a[1],s=J(b);if(m.has(k))return m.get(k)===s;m.set(k,s);return true}return a[0]===b[0]&&a.length===b.length&&a.slice(1).every((x,i)=>match(x,b[i+1],m))}
 const related=(a,b)=>match(a,b,new Map())||match(b,a,new Map());
 function engine(){let next=0,env=new Map();const fresh=()=>++next,deref=t=>{while(typeof t==="number"&&env.has(t))t=env.get(t);return t};
  function occurs(v,t){t=deref(t);return v===t||Array.isArray(t)&&t.slice(1).some(x=>occurs(v,x))}
  function unify(a,b){a=deref(a);b=deref(b);if(a===b)return true;if(typeof a==="number"){if(occurs(a,b))return false;env.set(a,b);return true}if(typeof b==="number")return unify(b,a);if(a[0]!==b[0]||a.length!==b.length)return false;return a.slice(1).every((x,i)=>unify(x,b[i+1]))}
  function from(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],fresh());return m.get(t[1])}return [t[0],...t.slice(1).map(x=>from(x,m))]}
  function lower(t,m=new Map(),limit={n:0}){if(++limit.n>4096)throw Error("formula bound");t=deref(t);if(typeof t==="number"){if(!m.has(t))m.set(t,"a"+m.size);return V(m.get(t))}return [t[0],...t.slice(1).map(x=>lower(x,m,limit))]}
  return {fresh,unify,from,lower}
 }
 const templates=sys.axioms.map(a=>({id:a.id,formula:a.formula}));function instantiate(t,e){if(typeof t==="string"){if(!e.has(t))throw Error("missing metavariable");return e.get(t)}return [t[0],...t.slice(1).map(x=>instantiate(x,e))]}
 function schema(t){const m=new Map();function go(x){if(typeof x==="string"){if(!m.has(x))m.set(x,V("a"+m.size));return m.get(x)}return [x[0],...x.slice(1).map(go)]}return go(t)}
 function replay(tree){const e=engine(),ledger=[];let pos=0;
  function read(){const c=tree[pos++];if(c==="D"){const q=read(),p=read(),f=e.fresh();ok(e.unify(ledger[q].f,I(ledger[p].f,f)),"unification failed on full tree");ledger.push({f,a:mp(p,q)})}
   else{const template=templates[Number(c)-1],m=new Map();for(const k of c==="2"?["?x","?y","?z"]:["?x","?y"])m.set(k,e.fresh());ledger.push({f:instantiate(template.formula,m),a:{op:"AX",id:template.id,m}})}return ledger.length-1}
  read();ok(pos===tree.length,"tree trailing bytes");const vars=new Map(),goal=e.lower(ledger.at(-1).f,vars),program=ledger.map(({a})=>a.op==="MP"?a:ax(a.id,Object.fromEntries([...a.m].map(([k,v])=>[k,e.lower(v,vars)]))));
  const cert=H.certificate(program);ok(eq(H.verify(cert),{formula:goal}),"kernel endpoint");for(const [i,x] of ledger.entries())ok(eq(e.lower(x.f,vars),cert.steps[i].judgement.formula),"kernel line");return {goal,cert}
 }
 const contains=(t,x)=>eq(t,x)||t[0]!=="v"&&t.slice(1).some(y=>contains(y,x));
 const diag=(c,g)=>c.steps.at(-1).action.op!=="MP"||c.steps.slice(0,-1).some(s=>eq(s.judgement.formula,g))||c.steps.some(s=>s.action.op==="AX"&&Object.values(s.action.subst).some(t=>contains(t,g)));
 const pool=[],byDepth=new Map(),byLength=new Map(),shortDepth=new Map(),wideDepth=new Map(),small=[],seen=new Set(),audit={attempts:0,unificationSuccess:0,unificationFailure:0,oversize:0,duplicatePool:0,inserted:0,rejectedKnownShape:0,rejectedKnownEndpoint:0,rejectedPanelInstance:0,rejectedCopyRisk:0,rejectedReplayBound:0,retained:0};
 function insert(x){pool.push(x);if(x.tree.length<=19)small.push(x);const buckets=[[byDepth,x.depth],[byLength,Math.floor(x.tree.length/10)]];if(x.tree.length<=69)buckets.push([shortDepth,x.depth]);if(x.tree.length<=201)buckets.push([wideDepth,x.depth]);for(const [m,k] of buckets){if(!m.has(k))m.set(k,[]);m.get(k).push(x)}}
 for(const [i,a] of templates.entries()){const g=schema(a.formula);insert({tree:String(i+1),goal:g,depth:0});seen.add(alpha(g)+"|1")}
 const pick=a=>a[rand(a.length)],choose=m=>pick(pick([...m.values()]));function frontier(m){const ds=[...m.keys()].sort((a,b)=>b-a).slice(0,6);return pick(m.get(pick(ds)))}
 function kind(l,d){return l>73?d>18?"long_deep":"long":d>18?"deep":l>=25&&d>=6?"structural":null}
 for(let i=0;i<attemptLimit;i++){if(Object.values(panels).every(x=>x.length>=quota))break;audit.attempts++;
  let a,b;if(i%5<3&&panels.deep.length<quota){a=frontier(shortDepth);b=pick(small);if(rand(2))[a,b]=[b,a]}else if(i%5!==4&&panels.long_deep.length<quota){a=frontier(wideDepth);b=pick(small);if(rand(2))[a,b]=[b,a]}else{a=i%3===0?choose(byDepth):choose(byLength);b=i%4===0?pick(small):choose(byLength)}const len=a.tree.length+b.tree.length+1,d=1+Math.max(a.depth,b.depth);
  if(len>221||d>40){audit.oversize++;continue}const e=engine(),q=e.from(a.goal),p=e.from(b.goal),g=e.fresh();if(!e.unify(q,I(p,g))){audit.unificationFailure++;continue}audit.unificationSuccess++;
  let goal;try{goal=e.lower(g);if(nodes(goal)>129){audit.oversize++;continue}}catch{audit.oversize++;continue}
  const tree="D"+a.tree+b.tree,shape=tree.replace(/[123]/g,"A"),k=alpha(goal)+"|"+Math.floor(len/8)+"|"+Math.floor(d/3);if(seen.has(k)){audit.duplicatePool++;continue}seen.add(k);const x={tree,goal,depth:d};if(pool.length<45000){insert(x);audit.inserted++}
  const type=kind(len,d);if(!type||panels[type].length>=quota)continue;if(shapes.has(shape)){audit.rejectedKnownShape++;continue}if(blocked.some(t=>related(t,goal))){audit.rejectedKnownEndpoint++;continue}if(accepted.some(t=>related(t.goal,goal))){audit.rejectedPanelInstance++;continue}
  let cert;try{const r=replay(tree);ok(alpha(r.goal)===alpha(goal),"bottom-up/full replay disagrees");goal=r.goal;cert=r.cert}catch(e){if(/bound|limit|nodes|depth|size/i.test(String(e))){audit.rejectedReplayBound++;continue}throw e}
  if(diag(cert,goal)){audit.rejectedCopyRisk++;continue}const id="a7r-"+type+"-"+String(panels[type].length+1).padStart(3,"0");const rec={id,goal,tree,shape,depth:d,lines:len,panel:type};accepted.push(rec);panels[type].push(rec);shapes.add(shape);audit.retained++;
 }
 return {records:accepted,summary:{status:"public_fresh_candidate_not_sealed",seed,attemptLimit,quota,priorRows:prior.length,pool:pool.length,blockedPositiveEndpoints:blocked.length,audit,panels:Object.fromEntries(Object.entries(panels).map(([k,v])=>[k,{records:v.length,minLines:v.length?Math.min(...v.map(x=>x.lines)):null,maxLines:v.length?Math.max(...v.map(x=>x.lines)):null,minDepth:v.length?Math.min(...v.map(x=>x.depth)):null,maxDepth:v.length?Math.max(...v.map(x=>x.depth)):null}])),notes:["Independent seeded search from axioms, not imported proof skeletons. Native imp/bot unification with occurs check. Rejected exact full unlabeled source shapes and all bidirectional positive endpoint instances against A1/A2/B005/B006 derive targets, and prior retained panel goals. Full proof replay and A5 copy-risk check.","Length >73 and depth >18 are measured against strict source train bounds, not minimal proof length. Panel is public, not sealed. Historical archives and benchmark witness shapes require additional checks."]}}
}
export {generateFreshPanel};
