export function library(){
 const key=t=>JSON.stringify(t);
 const same=(a,b)=>key(a)===key(b);
 const variable=t=>typeof t==="string"&&/^\?[A-Za-z][A-Za-z0-9_]*$/.test(t);
 const fail=m=>{throw Error(m)};
 function compile(spec){
  const arities=spec.signature;
  function check(t,pattern=false){if(pattern&&variable(t))return;if(!Array.isArray(t)||!Object.hasOwn(arities,t[0])||t.length!==arities[t[0]]+1)fail("invalid term "+key(t));for(const c of t.slice(1))check(c,pattern)}
  const vars=(t,out=new Set())=>{if(variable(t))out.add(t);else for(const c of t.slice(1))vars(c,out);return out};
  const rules=new Map();
  for(const r of spec.rules){if(rules.has(r.id))fail("duplicate rule");check(r.lhs,true);check(r.rhs,true);const l=vars(r.lhs),rr=vars(r.rhs);if([...rr].some(v=>!l.has(v)))fail("unbound rhs");rules.set(r.id,{...r,reversible:[...l].every(v=>rr.has(v))})}
  function match(p,t,env){if(variable(p)){if(env.has(p))return same(env.get(p),t);env.set(p,t);return true}return p[0]===t[0]&&p.length===t.length&&p.slice(1).every((c,i)=>match(c,t[i+1],env))}
  function subst(p,env){if(variable(p)){if(!env.has(p))fail("unbound");return env.get(p)}return [p[0],...p.slice(1).map(c=>subst(c,env))]}
  function walk(t,p=[],out=[]){out.push({node:t,path:p});t.slice(1).forEach((c,i)=>walk(c,[...p,i],out));return out}
  function at(t,p){for(const i of p){if(!Number.isInteger(i)||i<0||i>=t.length-1)fail("invalid path");t=t[i+1]}return t}
  function replace(t,p,u){if(!p.length)return u;const [i,...rest]=p;const a=t.slice();a[i+1]=replace(a[i+1],rest,u);return a}
  function apply(t,action){check(t);const r=rules.get(action.rule);if(!r||!Array.isArray(action.path)||!["forward","reverse"].includes(action.direction))fail("bad action");const rev=action.direction==="reverse";if(rev&&!r.reversible)fail("unbound reverse variables");const env=new Map();if(!match(rev?r.rhs:r.lhs,at(t,action.path),env))fail("no match");const u=replace(t,action.path,subst(rev?r.lhs:r.rhs,env));check(u);return u}
  function candidates(t){check(t);return walk(t).flatMap(({path})=>[...rules.keys()].map(rule=>({rule,path,direction:"forward"})))}
  function legal(t,direction="forward"){check(t);if(!["forward","reverse"].includes(direction))fail("bad direction");const out=[];for(const {node,path} of walk(t))for(const r of rules.values()){if(direction==="reverse"&&!r.reversible)continue;if(match(direction==="forward"?r.lhs:r.rhs,node,new Map()))out.push({rule:r.id,path,direction})}return out}
  function stats(t){check(t);const w=walk(t);return {nodes:w.length,depth:Math.max(...w.map(x=>x.path.length)),symbols:Object.fromEntries(Object.keys(arities).map(s=>[s,w.filter(x=>x.node[0]===s).length]))}}
  function verify(c){if(c.system!==spec.id||c.version!==1)fail("certificate system");check(c.start);let t=c.start;for(const step of c.steps){if(step.action.direction!=="forward")fail("nonforward certificate");if(!same(t,step.before))fail("before mismatch");t=apply(t,step.action);if(!same(t,step.after))fail("after mismatch")}if(!same(t,c.goal))fail("goal mismatch");if(c.normal_form&&legal(t).length)fail("not normal");return t}
  return {id:spec.id,check,walk,apply,candidates,legal,stats,verify};
 }
 function random(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
 function generate(system,goal,config,rng,counters){
  system.check(goal);if(system.legal(goal).length)fail("goal must be normal");let t=goal;const undo=[],seen=new Set([key(t)]);
  for(let i=0;i<config.steps;i++){
   const valid=[];for(const a of system.legal(t,"reverse")){counters.inverse_candidates++;const u=system.apply(t,a),s=system.stats(u);if(s.nodes<=config.maxNodes&&s.depth<=config.maxDepth&&!seen.has(key(u)))valid.push({a,u})}
   if(!valid.length)return null;
   // Rule-balanced choice, followed by uniform position within the selected rule.
   const groups=new Map();for(const v of valid){if(!groups.has(v.a.rule))groups.set(v.a.rule,[]);groups.get(v.a.rule).push(v)}
   const gs=[...groups.values()],g=gs[Math.floor(rng()*gs.length)],v=g[Math.floor(rng()*g.length)];
   undo.push({before:v.u,action:{...v.a,direction:"forward"},after:t});t=v.u;seen.add(key(t));
  }
  const cert={version:1,system:system.id,start:t,goal,normal_form:true,steps:undo.reverse()};system.verify(cert);counters.certificates_checked++;
  const labels=cert.steps.map(s=>({term:s.before,legal_actions:system.legal(s.before),candidate_count:system.candidates(s.before).length}));
  return {certificate:cert,labels,complexity:system.stats(t)};
 }
 function splitAudit(records){const owner=new Map();let within=0;for(const r of records){const states=new Set([key(r.certificate.start),...r.certificate.steps.flatMap(s=>[key(s.before),key(s.after)]),key(r.certificate.goal)]);for(const k of states){if(owner.has(k)){if(owner.get(k)!==r.split)fail("cross-split state leakage");within++}else owner.set(k,r.split)}}return {distinct_states:owner.size,within_split_repeated_states:within,cross_split_exact_state_collisions:0}}
 return {compile,generate,random,splitAudit,key};
}
