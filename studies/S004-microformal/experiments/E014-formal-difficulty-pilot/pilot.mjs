import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
function pilot(systems,compile){
 const S=systems(),J=JSON.stringify,cl=t=>JSON.parse(J(t)),eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)};
 const v=n=>["v",n],p=v("p"),q=v("q"),r=v("r"),x="?x",y="?y",z="?z",I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]),M=(a,b)=>["mul",a,b],F=a=>["f",a],U=(a,b)=>["join",a,b],C=(a,b)=>["comp",a,b],V=a=>["conv",a],B=a=>["neg",a];
 const witnessLimits={maxNodes:4096,maxDepth:128,maxLines:4096},limits={maxNodes:128,maxDepth:32,maxLines:4096},rewriteLimits={maxNodes:48,maxDepth:16,maxLines:4096},budgets=[128,512,2048],tasks=[],negatives=[],pairs=[];
 const ax=(axiom,subst)=>({op:"AX",axiom,subst}),mp=(p,q)=>({op:"MP",p,q}),H=compile(S.hilbert,witnessLimits);
 function identity(A,off=0){return [ax("AX1",{"?x":A,"?y":I(A,A)}),ax("AX2",{"?x":A,"?y":I(A,A),"?z":A}),mp(off,off+1),ax("AX1",{"?x":A,"?y":A}),mp(off+3,off+2)]}
 function hp(id,group,actions,goal){const cert=H.certificate(actions);ok(eq(H.verify(cert),{formula:goal}),id);tasks.push({id,family:"H",group,system:S.hilbert,goal,certificate:cert,witnessSteps:cert.steps.length})}
 hp("H01","axiom",[ax("AX1",{"?x":p,"?y":q})],I(p,I(q,p)));
 hp("H02","axiom",[ax("AX2",{"?x":p,"?y":q,"?z":r})],I(I(p,I(q,r)),I(I(p,q),I(p,r))));
 hp("H03","axiom",[ax("AX3",{"?x":p,"?y":q})],I(I(N(p),N(q)),I(q,p)));
 hp("H04","identity",identity(p),I(p,p));hp("H05","nested_identity",identity(I(p,q)),I(I(p,q),I(p,q)));
 hp("H06","lift",[...identity(p),ax("AX1",{"?x":I(p,p),"?y":q}),mp(4,5)],I(q,I(p,p)));
 hp("H07","nested_lift",[...identity(p),ax("AX1",{"?x":I(p,p),"?y":q}),mp(4,5),ax("AX1",{"?x":I(q,I(p,p)),"?y":r}),mp(6,7)],I(r,I(q,I(p,p))));
 // Construct a Hilbert witness using deduction theorem, then replay only AX/MP.
 function makeProof(){let ls=[];return {ls,add(a){const f=a.op==="ASSUME"?a.formula:H.derive(ls.map(x=>({formula:x.f})),a).formula;ls.push({a,f});return ls.length-1}}}
 function discharge(ls,A){const o=makeProof(),ids=[];for(const {a,f} of ls){
   if(eq(f,A)){let i;for(const x of identity(A,o.ls.length))i=o.add(x);ids.push(i)}
   else if(a.op!=="MP"){const i=o.add(a),j=o.add(ax("AX1",{"?x":f,"?y":A}));ids.push(o.add(mp(i,j)))}
   else {const X=ls[a.p].f,i=o.add(ax("AX2",{"?x":A,"?y":X,"?z":f})),j=o.add(mp(ids[a.q],i));ids.push(o.add(mp(ids[a.p],j)))}
  }return o.ls}
 function prune(ls){const kept=new Set();function visit(i){if(kept.has(i))return;kept.add(i);const a=ls[i].a;if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(ls.length-1);const all=[...kept].sort((a,b)=>a-b),map=new Map(all.map((x,i)=>[x,i]));return all.map(i=>{const a=cl(ls[i].a);ok(a.op!=="ASSUME","undischarged");if(a.op==="MP"){a.p=map.get(a.p);a.q=map.get(a.q)}return a})}
 function from(id,group,A,body,goal){const o=makeProof(),ix=A.map(formula=>o.add({op:"ASSUME",formula}));body(o,ix);let ls=o.ls;for(const a of [...A].reverse())ls=discharge(ls,a);hp(id,group,prune(ls),goal)}
 from("H08","contraction",[I(p,I(p,q)),p],(o,[a,b])=>o.add(mp(b,o.add(mp(b,a)))),I(I(p,I(p,q)),I(p,q)));
 from("H09","composition",[I(p,q),I(q,r),p],(o,[a,b,c])=>o.add(mp(o.add(mp(c,a)),b)),I(I(p,q),I(I(q,r),I(p,r))));
 from("H10","double_neg_intro",[p,N(p)],(o,[a,b])=>o.add(mp(a,b)),I(p,N(N(p))));
 const law=(id,lhs,rhs)=>({id,lhs,rhs}),mk=(id,axioms,signature={mul:2,f:1})=>({id,kind:"equality",signature,axioms});
 const cm=law("COMM",M(x,y),M(y,x)),as=law("ASSOC",M(M(x,y),z),M(x,M(y,z))),im=law("IDEM",M(x,x),x);
 const EC=mk("comm",[cm]),EA=mk("assoc",[as]),ECA=mk("comm-assoc",[cm,as]),ECI=mk("comm-idem",[cm,im]),E0=mk("no-laws",[]),EF=mk("involution",[law("INV",F(F(x)),x)]);
 const fw=(a,path=[])=>[a,"forward",path],rv=(a,path=[])=>[a,"reverse",path];
 function ep(id,family,group,system,start,route,goal){const e=compile(system,witnessLimits),actions=[{op:"REFL",term:start}];let t=start;
  for(const [axiom,direction,path] of route){const ms=e.moves(t).filter(m=>m.axiom===axiom&&m.direction===direction&&eq(m.path,path));ok(ms.length===1,id+" route "+axiom+J(path));const {next,...a}=ms[0];actions.push({op:"REWRITE",p:actions.length-1,...a});t=next}
  ok(eq(t,goal),id+" goal");const certificate=e.certificate(actions);ok(eq(e.verify(certificate),{lhs:start,rhs:goal}),id+" certificate");tasks.push({id,family,group,system,start,goal,certificate,witnessSteps:route.length})}
 ep("E01","E","reflexive",E0,p,[],p);ep("E02","E","comm",EC,M(p,q),[fw("COMM")],M(q,p));ep("E03","E","assoc",EA,M(M(p,q),r),[fw("ASSOC")],M(p,M(q,r)));
 ep("E04","E","reorder",ECA,M(M(p,q),r),[fw("ASSOC"),fw("COMM",[1])],M(p,M(r,q)));
 ep("E05","E","repeated_variable",ECI,M(M(p,q),M(q,p)),[fw("COMM",[1]),fw("IDEM")],M(p,q));
 ep("E06","E","involution",EF,F(F(F(F(p)))),[fw("INV"),fw("INV")],p);
 const sig={a:0,b:0,c:0,d:0,e:0,f:0},cs=n=>[n],edge=(id,a,b)=>law(id,cs(a),cs(b));
 const L=mk("switch-left",[edge("AB","a","b"),edge("AC","a","c"),edge("BD","b","d"),edge("DE","d","e"),edge("CF","c","f")],sig);
 const R=mk("switch-right",[edge("AB","a","b"),edge("AC","a","c"),edge("CD","c","d"),edge("DE","d","e"),edge("BF","b","f")],sig);
 ep("E07","E","axiom_switch",L,cs("a"),[fw("AB"),fw("BD"),fw("DE")],cs("e"));
 ep("E08","E","axiom_switch",R,cs("a"),[fw("AC"),fw("CD"),fw("DE")],cs("e"));
 ep("E09","E","goal_switch",L,cs("a"),[fw("AC"),fw("CF")],cs("f"));
 ep("E10","E","goal_switch",L,cs("a"),[fw("AB"),fw("BD")],cs("d"));
 pairs.push({id:"P-E1",kind:"axiom_switch",a:"E07",b:"E08"},{id:"P-E2",kind:"goal_switch",a:"E09",b:"E10"});
 const RA=S.relation;
 ep("R01","R","primitive",RA,C(p,["id"]),[fw("RA6")],p);
 ep("R02","R","primitive",RA,V(C(p,q)),[fw("RA9")],C(V(q),V(p)));
 ep("R03","R","primitive",RA,C(U(p,q),r),[fw("RA5")],U(C(p,r),C(q,r)));
 ep("R04","R","converse",RA,V(C(V(p),V(q))),[fw("RA9"),fw("RA7",[0]),fw("RA7",[1])],C(q,p));
 ep("R05","R","converse",RA,V(U(V(p),V(q))),[fw("RA8"),fw("RA7",[0]),fw("RA7",[1])],U(p,q));
 ep("R06","R","context",RA,C(V(V(p)),["id"]),[fw("RA7",[0]),fw("RA6")],p);
 ep("R07","R","distribution",RA,C(p,U(q,r)),[rv("RA7"),fw("RA9",[0]),fw("RA8",[0,0]),fw("RA5",[0]),fw("RA8"),fw("RA9",[0]),fw("RA9",[1]),fw("RA7",[0,0]),fw("RA7",[0,1]),fw("RA7",[1,0]),fw("RA7",[1,1])],U(C(p,q),C(p,r)));
 ep("R08","R","boolean",RA,U(B(U(B(p),B(q))),B(U(B(p),q))),[fw("RA3")],p);
 ep("R09","R","goal_switch",RA,U(V(V(p)),V(V(q))),[fw("RA7",[0])],U(p,V(V(q))));
 ep("R10","R","goal_switch",RA,U(V(V(p)),V(V(q))),[fw("RA7",[1])],U(V(V(p)),q));
 pairs.push({id:"P-R1",kind:"goal_switch",a:"R09",b:"R10"});
 function truth(t,e){return t[0]==="v"?e[t[1]]:t[0]==="bot"?false:!truth(t[1],e)||truth(t[2],e)}
 const assignments=Array.from({length:8},(_,n)=>({p:n&1,q:(n>>1)&1,r:(n>>2)&1}));
 for(const [id,goal] of [["HN1",p],["HN2",I(p,q)],["HN3",I(N(p),p)]]){const countermodel=assignments.find(e=>!truth(goal,e));ok(countermodel,id);negatives.push({id,family:"H",system:S.hilbert,goal,countermodel})}
 function magma(t,e,tab){return t[0]==="v"?e[t[1]]:tab[2*magma(t[1],e,tab)+magma(t[2],e,tab)]}
 const bind=t=>typeof t==="string"?v(t.slice(1).replace("x","p").replace("y","q").replace("z","r")):[t[0],...t.slice(1).map(bind)];
 // Unused f is interpreted as identity in every finite model.
 for(const [id,system,lhs,rhs] of [["EN1",E0,M(p,q),M(q,p)],["EN2",EA,M(p,q),M(q,p)],["EN3",EC,M(M(p,q),r),M(p,M(q,r))]]){
  let countermodel;for(let k=0;k<16;k++){const table=Array.from({length:4},(_,i)=>(k>>i)&1);if(!system.axioms.every(a=>assignments.every(e=>magma(bind(a.lhs),e,table)===magma(bind(a.rhs),e,table))))continue;const env=assignments.find(e=>magma(lhs,e,table)!==magma(rhs,e,table));if(env){countermodel={table,env,f:[0,1]};break}}
  ok(countermodel,id);negatives.push({id,family:"E",system,lhs,rhs,countermodel})
 }
 function rel(t,e){const op=t[0];if(op==="v")return e[t[1]];if(op==="id")return 9;const a=rel(t[1],e);if(op==="neg")return 15^a;if(op==="conv")return (a&1)|((a&2)<<1)|((a&4)>>1)|(a&8);const b=rel(t[2],e);if(op==="join")return a|b;let n=0;for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++)if((a&(1<<(2*i+j)))&&(b&(1<<(2*j+k))))n|=1<<(2*i+k);return n}
 for(const [id,lhs,rhs] of [["RN1",C(p,q),C(q,p)],["RN2",V(p),p],["RN3",C(p,q),U(p,q)]]){let countermodel;outer:for(let a=0;a<16;a++)for(let b=0;b<16;b++){const e={p:a,q:b,r:0};if(rel(lhs,e)!==rel(rhs,e)){countermodel={baseSize:2,relationMasks:e};break outer}}ok(countermodel,id);negatives.push({id,family:"R",system:RA,lhs,rhs,countermodel})}
 function tokens(t){return t[0]==="v"?["v:"+t[1]]:[t[0],...t.slice(1).flatMap(tokens)]}
 function dist(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const n=[i+1];for(let j=0;j<b.length;j++)n.push(Math.min(n[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=n}return row.at(-1)}
 function rw(task,policy,budget){
  const e=compile(task.system,rewriteLimits),g=J(task.goal),gt=tokens(task.goal),s=J(task.start),rec=new Map([[s,{term:task.start,route:[],h:dist(tokens(task.start),gt)}]]),Q=[s];
  let found=s===g?s:null,inspected=0,generated=0,expanded=0,peak=1,first=null,cut=false,status="frontier_exhausted";
  while(!found&&Q.length&&inspected<budget){let j=0;if(policy==="best")for(let i=1;i<Q.length;i++)if(rec.get(Q[i]).h<rec.get(Q[j]).h)j=i;const a=rec.get(Q.splice(j,1)[0]);
   if(a.route.length>=16){cut=true;continue}expanded++;const ms=e.moves(a.term);generated+=ms.length;const choices=[];
   for(const m of ms){if(inspected>=budget){cut=true;break}inspected++;const k=J(m.next);if(rec.has(k))continue;const {next,...act}=m,o={term:next,route:[...a.route,act],h:dist(tokens(next),gt)};if(policy==="greedy")choices.push([k,o]);else{rec.set(k,o);Q.push(k);if(k===g){found=k;break}}}
   if(policy==="greedy"&&choices.length&&inspected<=budget&&ms.length<=budget-(inspected-Math.min(ms.length,inspected))&&!cut){choices.sort((a,b)=>a[1].h-b[1].h);const [k,o]=choices[0];rec.set(k,o);Q.push(k);first??=o.route[0];if(k===g)found=k}
   peak=Math.max(peak,Q.length);
  }
  let steps=null;if(found){const route=rec.get(found).route,cert=e.certificate([{op:"REFL",term:task.start},...route.map((a,i)=>({op:"REWRITE",p:i,...a}))]);ok(eq(e.verify(cert),{lhs:task.start,rhs:task.goal}),task.id+" baseline");steps=route.length;first=route[0]??null;status="proved"}else status=inspected>=budget?"candidate_budget":cut?"depth_bound":"frontier_exhausted";
  return {proved:!!found,steps,first,inspected,generated,expanded,peakFrontier:peak,visited:rec.size,status}
 }
 function hs(task,policy,budget){
  const e=compile(task.system,limits),gt=tokens(task.goal),g=J(task.goal),P=[],poolKeys=new Set();function collect(t){const k=J(t);if(!poolKeys.has(k)){P.push(t);poolKeys.add(k)}if(t[0]!=="v")t.slice(1).forEach(collect)}collect(task.goal);P.sort((a,b)=>tokens(a).length-tokens(b).length);P.splice(10);
  const lines=[],actions=[],known=new Map(),idx=new Map(),Q=[],queued=new Set();let axGenerated=0,mpGenerated=0,rejected=0,inspected=0,peak=0,found=false;
  function offer(a){let j;try{j=e.derive(lines,a)}catch(err){if(err.message==="term limit"){rejected++;return}throw err}const k=J(j.formula);if(known.has(k)||queued.has(k))return;queued.add(k);Q.push({a,j,k,h:dist(tokens(j.formula),gt)});peak=Math.max(peak,Q.length)}
  for(const a of task.system.axioms){const n=a.id==="AX2"?3:2;function loop(env,i){if(i===n){axGenerated++;offer(ax(a.id,cl(env)));return}for(const t of P){env[["?x","?y","?z"][i]]=t;loop(env,i+1)}}loop({},0)}
  while(Q.length&&inspected<budget){let i=0;if(policy==="goal")for(let k=1;k<Q.length;k++)if(Q[k].h<Q[i].h)i=k;const {a,j,k}=Q.splice(i,1)[0];queued.delete(k);inspected++;const n=lines.length;lines.push(j);actions.push(a);known.set(k,n);if(k===g){found=true;break}
   for(const b of idx.get(k)??[]){mpGenerated++;offer(mp(n,b))}if(j.formula[0]==="imp"){const k2=J(j.formula[1]);if(!idx.has(k2))idx.set(k2,[]);idx.get(k2).push(n);if(known.has(k2)){mpGenerated++;offer(mp(known.get(k2),n))}}
  }
  let steps=null;if(found){const a=prune(actions.map((a,i)=>({a,f:lines[i].formula}))),cert=e.certificate(a);ok(eq(e.verify(cert),{formula:task.goal}),task.id+" baseline");steps=a.length}
  return {proved:found,steps,inspected,generated:axGenerated+mpGenerated,axGenerated,mpGenerated,rejected,peakFrontier:peak,visited:lines.length,pool:P.length,status:found?"proved":inspected>=budget?"candidate_budget":"pool_exhausted"}
 }
 const rows=[];for(const t of tasks)for(const budget of budgets)for(const policy of t.family==="H"?["fifo","goal"]:["greedy","best","bfs"])rows.push({id:t.id,family:t.family,budget,policy,...(t.family==="H"?hs(t,policy,budget):rw(t,policy,budget))});
 function firstSet(t){const e=compile(t.system,rewriteLimits),g=J(t.goal),s=J(t.start),map=new Map([[s,{t:t.start,d:0,f:new Set()}]]),Q=[s];let D=Infinity,processed=0;
  for(let i=0;i<Q.length;i++){const n=map.get(Q[i]);if(n.d>=D||n.d>=5)break;for(const {next,...a} of e.moves(n.t)){ok(++processed<=50000,"pair budget");const k=J(next),f=n.d===0?new Set([J(a)]):n.f;if(!map.has(k)){map.set(k,{t:next,d:n.d+1,f:new Set(f)});Q.push(k)}else if(map.get(k).d===n.d+1)for(const x of f)map.get(k).f.add(x);if(k===g)D=map.get(k).d}}
  ok(Number.isFinite(D),"pair absent");return {distance:D,first:[...map.get(g).f].map(JSON.parse),processed}
 }
 for(const pair of pairs){const a=tasks.find(t=>t.id===pair.a),b=tasks.find(t=>t.id===pair.b),A=firstSet(a),B=firstSet(b);ok(A.distance===B.distance&&A.first.every(a=>!B.first.some(b=>eq(a,b))),pair.id+" overlap");ok(eq(a.start,b.start),pair.id+" start");if(pair.kind==="axiom_switch")ok(eq(compile(a.system,rewriteLimits).moves(a.start),compile(b.system,rewriteLimits).moves(b.start))&&eq(a.goal,b.goal),"switch fixture");pair.labelsA=A;pair.labelsB=B;pair.results=[];for(const budget of budgets)for(const policy of ["greedy","best","bfs"]){const a=rows.find(t=>t.id===pair.a&&t.budget===budget&&t.policy===policy),b=rows.find(t=>t.id===pair.b&&t.budget===budget&&t.policy===policy);pair.results.push({budget,policy,bothProved:a.proved&&b.proved,bothFirstOptimal:A.first.some(x=>eq(x,a.first))&&B.first.some(x=>eq(x,b.first))})}}
 const summary=[];for(const family of ["H","E","R"])for(const budget of budgets)for(const policy of family==="H"?["fifo","goal"]:["greedy","best","bfs"]){const rr=rows.filter(r=>r.family===family&&r.budget===budget&&r.policy===policy);summary.push({family,budget,policy,proved:rr.filter(r=>r.proved).length,total:rr.length,inspected:rr.reduce((s,r)=>s+r.inspected,0),generated:rr.reduce((s,r)=>s+r.generated,0)})}
 return {config:{status:"public_exploratory",witnessLimits,limits,rewriteLimits,budgets,neuralParameters:0,hilbertPool:"goal subterms shortest first cap 10",rewriteDepth:16,labels:"verified positive witnesses; explicit negative models; witness length not globally minimal",seed:null},tasks,negatives,pairs,rows,summary}
}
export {pilot};
console.log(JSON.stringify(pilot(systems,compile),null,2));
