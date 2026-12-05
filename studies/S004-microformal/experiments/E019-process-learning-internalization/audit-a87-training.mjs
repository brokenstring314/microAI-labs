// Final public closeout: check actual A7-R stream, selected diagnostic exposure,
// and exact observation/supervision contract without training a model.
export function auditA87Training(deps,assets,upstream){
 const {systems,compile,buildBank,buildAlternatives,buildA7R,materializeFreshPanel,auditFollowup}=deps;
 const {panel,final,scale,reservationV1,strictPilot,freshManifest,freshReservation,b005,b006}=assets;
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},keys=(x,ks)=>eq(Object.keys(x).sort(),ks.split(" ").sort());
 const bank=buildBank(upstream,systems,compile),alts=buildAlternatives(bank,systems,compile),fresh=freshManifest.records,reservation={...reservationV1,evalRecipes:strictPilot.evalRecipes};
 const retained=new Set(final.retainedInternalIds),retainedFresh=new Set(final.retainedFreshIds),partitionByGroup=new Map(final.groups.map(g=>[g.group,g.partition]));
 const counts={},ids=new Set(),observations=new Set(),partitionGroups=new Map(),excluded=[],prefixes={},sourceRows=new Set(),copyHits=[],contractFailures=[],byPartition={};
 function add(row,partition){
  ok(!ids.has(row.id),"duplicate ID "+row.id);ids.add(row.id);
  const o=row.observation,s0=row.V0,s1=row.V1,s2=row.V2,m=row.metadata;
  ok(keys(o,"task system program action_interface step_budget")&&o.task==="execute_hidden_judgements"&&o.action_interface==="execute_given_AX_MP_program"&&o.step_budget===o.program.length&&eq(o.system,systems().hilbert),"observation shape "+row.id);
  ok(keys(s0,"endpoint")&&keys(s1,"endpoint process")&&keys(s2,"endpoint process axiomPartials")&&keys(s0.endpoint,"formula"),"supervision shape "+row.id);
  ok(eq(s0.endpoint,s1.endpoint)&&eq(s1.endpoint,s2.endpoint)&&eq(s1.process,s2.process),"aligned views "+row.id);
  ok(s1.process.length===o.program.length-1&&s1.process.every((x,i)=>keys(x,"line formula")&&x.line===i),"trace alignment "+row.id);
  const contains=(t,g)=>eq(t,g)||t[0]!=="v"&&t.slice(1).some(x=>contains(x,g));
  const g=s0.endpoint.formula;let expectedPartials=0;
  for(const [i,a] of o.program.entries()){if(a.op==="AX"){ok(keys(a,"op axiom subst"),"AX shape");expectedPartials+=Object.keys(a.subst).length-1;if(Object.values(a.subst).some(t=>contains(t,g)))copyHits.push({id:row.id,line:i,reason:"endpoint_in_binding"})}else ok(a.op==="MP"&&keys(a,"op p q")&&Number.isInteger(a.p)&&Number.isInteger(a.q)&&a.p>=0&&a.q>=0&&a.p<i&&a.q<i,"MP shape")}
  ok(s2.axiomPartials.length===expectedPartials&&s2.axiomPartials.every(x=>keys(x,"line afterBinding template")&&o.program[x.line]?.op==="AX"&&x.afterBinding>=1&&x.afterBinding<Object.keys(o.program[x.line].subst).length),"partial labels "+row.id);
  if(o.program.at(-1).op!=="MP"||s1.process.some(x=>eq(x.formula,g)))copyHits.push({id:row.id,reason:"direct_endpoint_copy"});
  const k=J(o);ok(!observations.has(k),"identical observation across final rows "+row.id);observations.add(k);
  if(partition!=="fresh_public"){ok(partitionByGroup.get(m.group)===partition,"group partition drift "+row.id);if(!partitionGroups.has(partition))partitionGroups.set(partition,new Set());partitionGroups.get(partition).add(m.group)}
  const c=byPartition[partition]??={rows:0,programLines:0,intermediateJudgments:0,partialTemplates:0};c.rows++;c.programLines+=o.program.length;c.intermediateJudgments+=s1.process.length;c.partialTemplates+=s2.axiomPartials.length;counts[partition]=c.rows;
  if(partition==="train"){sourceRows.add(m.parent);if([1000,4000,16000].includes(c.rows))prefixes[c.rows]={first: "a7r-train-000001",last:row.id,...c}}
 }
 const wrapped=(...args)=>{const opt=args.pop(),emit=opt.emit;return buildA7R(...args,{...opt,emit(row){const p=row.metadata.partition;if(p==="train"||retained.has(row.id))add(row,p);else excluded.push({id:row.id,partition:p,group:row.metadata.group,reason:"excluded_by_final_A7R_reservation"});emit(row)}})};
 const selected=panel.selected.map(r=>({id:r.id,family:r.family,goal:r.goal,metrics:{shape:r.metrics.shape}}));
 const exposure=auditFollowup(selected,bank,alts,reservation,fresh,freshReservation,b005,b006,systems,compile,wrapped,scale.fingerprintFNV1a32);
 materializeFreshPanel(fresh.filter(r=>retainedFresh.has(r.id)),systems,compile,row=>add(row,"fresh_public"));
 for(const [p,n] of Object.entries(final.counts))if(p!=="total")ok(counts[p]===n,"partition count "+p);ok(ids.size===final.counts.total,"total");
 ok(!copyHits.length,"endpoint copy in final A7R");const groups=[...partitionGroups].map(([k,v])=>[k,[...v].sort()]);
 const disjoint=new Set();for(const [,g] of groups)for(const x of g){ok(!disjoint.has(x),"cross partition group");disjoint.add(x)}
 const perPanel={};const hits=new Set(exposure.quarantine);
 for(const [name,units] of Object.entries(panel.panelPairs)){const kept=units.filter(u=>["id","base","challenge","low","high"].every(k=>!u[k]||!hits.has(u[k])));perPanel[name]={units:units.length,screenPassing:kept.length,excluded:units.filter(u=>!kept.includes(u))}}
 return {summary:{status:"actual_V8_generation_and_contract_audit_not_native",counts,byPartition,prefixes,distinctObservations:observations.size,groupCounts:Object.fromEntries(groups.map(([k,g])=>[k,g.length])),trainingParents:sourceRows.size,endpointCopyHits:copyHits.length,contractFailures:contractFailures.length,trainReplayFingerprint:exposure.summary.trainReplayFingerprint,publicExposure:exposure.summary,panels:perPanel},groups,excluded,copyHits,contractFailures,exposure,notes:["A7R generator itself independently verifies certificates and partial templates; this layer validates emitted final row interface and grouping, exact no-copy and no identical observations, without opening any teacher field in future model inputs.","Only A7-R primary rows in training; auxiliary A3/A4 omitted. Final reserved dev/test are development/validation roles, not sealed. Public diagnostic exposure checks are per-row counts, and paired units fail together; B005/B006 calibration overlap and legacy cross-check separate.","The distinct observation check is exact, not proof of semantic independence. In-memory V8 check is not native filesystem export or file reader validation."]}
}
