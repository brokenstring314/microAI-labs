// T4 goal-only inverse-axiom path baseline. No witnesses/chain metadata in search.
export function runInverseAxiomPilot(systems,compile,observations,labels,{budget=4096,maxProofLines=256,maxNodes=512,maxDepth=64}={}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)},I=(a,b)=>["imp",a,b],ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 const H=compile(systems().hilbert,{maxNodes,maxDepth,maxLines:maxProofLines}),schemas=H.spec.axioms;
 const node=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+node(x),0);
 const meta=t=>typeof t==="string"&&t[0]==="?";
 function match(pattern,t,env){if(meta(pattern)){if(Object.hasOwn(env,pattern))return eq(env[pattern],t);env[pattern]=t;return true}return Array.isArray(t)&&pattern[0]===t[0]&&pattern.length===t.length&&pattern.slice(1).every((x,i)=>match(x,t[i+1],env))}
 const subst=(t,e)=>meta(t)?e[t]:t[0]==="v"?t:[t[0],...t.slice(1).map(x=>subst(x,e))];
 const vars=t=>t[0]==="v"?[t[1]]:t.slice(1).flatMap(vars);
 // Match the consequent of each trusted AX schema to a desired formula,
 // then instantiate its antecedent. All schema variables must be bound.
 function inverse(schema,target){const e={};if(!match(schema.formula[2],target,e))return null;const f=subst(schema.formula[1],e);if(!f)return null;return {predecessor:f,action:{op:"AX",axiom:schema.id,subst:Object.fromEntries(Object.entries(e).sort(([a],[b])=>a.localeCompare(b)))}}}
 function proofPath(states,startIndex){const program=[],chain=[];let k=startIndex;while(states[k].next!==null){const s=states[k];chain.push(s.formula);program.push(s.action);k=s.next}chain.push(states[k].formula);
  let current=0;for(let i=1;i<chain.length-1;i++){const A=chain[0],B=chain[i],C=chain[i+1],right=i,j=I(B,C),lift=program.push(ax("AX1",j,A))-1,lifted=program.push(mp(right,lift))-1,dist=program.push(ax("AX2",A,B,C))-1,tail=program.push(mp(lifted,dist))-1;current=program.push(mp(current,tail))-1}
  return program
 }
 function identity(A){return [ax("AX1",A,A),ax("AX1",A,I(A,A)),ax("AX2",A,I(A,A),A),mp(1,2),mp(0,3)]}
 function search(o,mode){const goal=o.goal,allowed=new Set(o.allowedAtoms),valid=f=>{H.check(f);return vars(f).every(v=>allowed.has(v))};let attempts=0,kernel=0,matched=0,duplicates=0,invalid=0,stateExpanded=0,priorityCalls=0,proof=null,pathEdges=null;
  function finish(program,edges){if(program.length>maxProofLines||attempts+program.length>budget||kernel+program.length>budget)return false;attempts+=program.length;kernel+=program.length;
   const c=H.certificate(program);ok(eq(c.steps.at(-1).judgement,{formula:goal}),"wrong endpoint");for(const s of c.steps)ok(valid(s.judgement.formula),"foreign atom");proof=c;pathEdges=edges;return true}
  let status="finite_path_space_exhausted";
  if(goal[0]!=="imp")status="not_applicable_nonimplication";
  else {const A=goal[1],B=goal[2],target=J(A),aNodes=node(A);
   if(eq(A,B)){status=finish(identity(A),0)?"solved":"budget_exhausted"}
   else {
    const states=[],queue=[],best=new Map();let head=0;
    // Structural priority only: smaller node difference, matching roots,
    // and shallow path. No reference edge sequence or target-family data.
    function priority(t,d){priorityCalls++;function dist(a,b){if(eq(a,b))return 0;if(a[0]!==b[0]||a[0]==="v")return 1+Math.abs(node(a)-node(b));return 1+a.slice(1).reduce((s,x,i)=>s+dist(x,b[i+1]),0)}return d+2*dist(A,t)+Math.abs(aNodes-node(t))}
    function put(f,next,action,d){const key=J(f);if(best.has(key)&&best.get(key)<=d){duplicates++;return null}best.set(key,d);const i=states.length;states.push({formula:f,next,action,d,rank:mode==="goal"?priority(f,d):0});queue.push(i);return i}
    put(B,null,null,0);
    outer:while(head<queue.length&&attempts<budget&&kernel<budget){if(mode==="goal"){let b=head;for(let k=head+1;k<queue.length;k++){const x=states[queue[k]],y=states[queue[b]];if(x.rank<y.rank||x.rank===y.rank&&queue[k]<queue[b])b=k}[queue[head],queue[b]]=[queue[b],queue[head]]}
     const i=queue[head++],s=states[i];if(best.get(J(s.formula))!==s.d)continue;stateExpanded++;if(s.d>=Math.floor((maxProofLines+5)/6))continue;
     for(const schema of schemas){if(attempts>=budget||kernel>=budget){status="budget_exhausted";break outer}attempts++;const x=inverse(schema,s.formula);if(!x)continue;matched++;
      try{if(!valid(x.predecessor)){invalid++;continue}kernel++;const j=H.derive([],x.action);ok(eq(j,{formula:I(x.predecessor,s.formula)}),"inverse mismatch")}catch(e){if(e.message==="term limit"){invalid++;continue}throw e}
      const k=put(x.predecessor,i,x.action,s.d+1);if(k!==null&&J(x.predecessor)===target){if(finish(proofPath(states,k),s.d+1)){status="solved";break outer}status="budget_exhausted";break outer}
     }
    }
    if(!proof&&(attempts>=budget||kernel>=budget))status="budget_exhausted";
   }
  }
  let verificationCalls=0;if(proof){ok(eq(H.verify(proof),{formula:goal}),"independent verification");verificationCalls=proof.steps.length}
  return {status,solved:!!proof,proposalAttempts:attempts,kernelDeriveCalls:kernel,verificationCalls,totalKernelDerivations:kernel+verificationCalls,stateExpanded,matchedAxiomSchemas:matched,duplicates,invalid,priorityCalls,pathEdges,proofLines:proof?.steps.length??null,program:proof?.steps.map(s=>s.action)??null}
 }
 const byId=new Map(labels.map(r=>[r.id,r])),results=observations.map(({id,observation})=>{const label=byId.get(id);ok(label,"missing label");const fixed=search(observation,"fixed"),goal=search(observation,"goal");ok(label.positive||!fixed.solved&&!goal.solved,"negative solved");return {id,family:label.family,positive:label.positive,fixed,goal}});
 const summary={};for(const group of ["calibration","chain","all"]){const rr=results.filter(r=>group==="all"||(group==="chain")===(r.family==="chain_stress"));summary[group]={targets:rr.length,positives:rr.filter(r=>r.positive).length};for(const mode of ["fixed","goal"]){const status={};for(const r of rr)status[r[mode].status]=(status[r[mode].status]??0)+1;summary[group][mode]={solved:rr.filter(r=>r.positive&&r[mode].solved).length,falsePositive:rr.filter(r=>!r.positive&&r[mode].solved).length,proposalAttempts:rr.reduce((s,r)=>s+r[mode].proposalAttempts,0),kernelDerivations:rr.reduce((s,r)=>s+r[mode].totalKernelDerivations,0),statuses:status}}}
 return {summary,results,notes:["Search only reads goal-only observations; labels used solely for evaluation. No teacher substitutions or path supplied.","Inverse matching of AX consequents synthesizes exact substitutions; hand-coded transitivity and identity compilation are explicit symbolic operations. This is a restricted axiom-edge path prover, not a general Hilbert search or learned policy.","Each schema-match attempt including failed matches and each compiled proof instruction charged as a proposal; each derive call charged separately; certificate replay separate. Equal numerical cap 4096 but proposal semantics differ from prior baselines; no compute equivalence claim.","Existing chain stress goals were generated by AX-edge composition, so this solver is structurally aligned with that family. Results are public diagnostic only, not independent generalization."]};
}
