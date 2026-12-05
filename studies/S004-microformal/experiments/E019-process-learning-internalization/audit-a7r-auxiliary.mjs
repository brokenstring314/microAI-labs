function auditA7RAuxiliary(bank,alts,errors,cf,reservation,scoredGoals){
 const J=JSON.stringify,ok=(x,m)=>{if(!x)throw Error(m)},byId=new Map([...bank.records,...alts.records].map(r=>[r.id,r])),part=new Map();for(const g of reservation.groups)for(const id of g.members)part.set(id,g.partition);
 function ground(t){return Array.isArray(t)&&(t[0]==="v"&&t.length===2&&typeof t[1]==="string"||t[0]==="bot"&&t.length===1||t[0]==="imp"&&t.length===3&&ground(t[1])&&ground(t[2]))}
 function norm(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],m.size);return ["v","a"+m.get(t[1])]}return [t[0],...t.slice(1).map(x=>norm(x,m))]}
 const scored=new Set(scoredGoals.map(t=>J(norm(t))));
 function containsScored(x){if(ground(x))return scored.has(J(norm(x)));if(Array.isArray(x))return x.some(containsScored);if(x&&typeof x==="object")return Object.entries(x).some(([k,v])=>k!=="system"&&containsScored(v));return false}
 function normObject(x,m=new Map()){if(ground(x))return norm(x,m);if(Array.isArray(x))return x.map(t=>normObject(t,m));if(x&&typeof x==="object")return Object.fromEntries(Object.keys(x).sort().map(k=>[k,normObject(x[k],m)]));return x}
 function hash(s){let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619)>>>0;b=Math.imul(b^s.charCodeAt(i),0x85ebca6b)>>>0}return a+":"+b}
 const a3=[],a4=[],before={A3:{},A4:{}},removed={A3:{lineageConflict:0,goalExposure:0},A4:{lineageConflict:0,goalExposure:0,synthetic:0}};
 const inc=(o,k)=>o[k]=(o[k]??0)+1;
 for(const p of errors.pairs){const ps=new Set(p.lineage.map(x=>part.get(x)));ok(!ps.has(undefined),"missing A3 lineage");const orig=part.get(p.parent);let role=orig,reason=null;inc(before.A3,orig);if(ps.size!==1){role="quarantine";reason="lineage_conflict";removed.A3.lineageConflict++}
  if(role==="train"){const m=errors.materialize(p),alt=p.alternateRepairParent?byId.get(p.alternateRepairParent).teacher.certificate.steps:null;if(containsScored([m.goal,m.positive,m.negative,p.repair,alt])){role="quarantine";reason="scored_goal_exposure";removed.A3.goalExposure++}}
  a3.push({pairId:p.pairId,partition:role,parent:p.parent,lineage:p.lineage,reason});
 }
 const cfBy=new Map(cf.records.map(r=>[r.id,r]));
 for(const panel of cf.panels){const rows=panel.members.map(id=>cfBy.get(id));ok(rows.every(Boolean),"missing A4 panel");const sources=[...new Set(rows.flatMap(r=>r.metadata.lineage))],ps=new Set(sources.map(id=>part.get(id)));ok(!ps.has(undefined),"missing A4 lineage");const orig=sources.length?part.get(sources[0]):"quarantine";let role=orig,reason=null;inc(before.A4,orig);if(!sources.length){reason="synthetic_no_primary_lineage";removed.A4.synthetic++}else if(ps.size!==1){role="quarantine";reason="lineage_conflict";removed.A4.lineageConflict++}else if(role==="train"&&rows.some(r=>containsScored([r.observation,r.teacher,r.metadata.globalTheoremWitness]))){role="quarantine";reason="scored_goal_exposure";removed.A4.goalExposure++}
  a4.push({panel:panel.panel,partition:role,source:panel.source??null,members:panel.members,reason})
 }
 // Full observation equality checked on hash hits, with a single variable-renaming map per observation.
 function scan(items,get,quarantine){const map=new Map(),cross=new Set();let conflicts=0,dups=0,collisions=0,activeRows=0;
  for(const x of items){if(x.role.partition==="quarantine")continue;const {o,label}=get(x),s=J(normObject(o)),k=hash(s),ys=map.get(k)??[];activeRows++;let found=null;
   for(const bucket of ys){if(J(normObject(get(bucket.rep).o))!==s){collisions++;continue}found=bucket;break}
   if(found){dups++;if(J(label)!==J(found.label))conflicts++;found.roles.add(x.role)}else{ys.push({rep:x,label,roles:new Set([x.role])});map.set(k,ys)}
  }
  for(const ys of map.values())for(const b of ys)if(new Set([...b.roles].map(r=>r.partition)).size>1)for(const role of b.roles)cross.add(role);
  if(quarantine)for(const x of cross){x.partition="quarantine";x.reason="cross_role_alpha_observation"}
  return {activeRows,duplicates:dups,primaryLabelConflicts:conflicts,crossRoleGroups:cross.size,hashCollisions:collisions}
 }
 const a3items=errors.pairs.flatMap((p,i)=>[true,false].map(valid=>({p,valid,role:a3[i]}))),a3get=x=>{const m=errors.materialize(x.p);return {o:{goal:m.goal,steps:x.valid?m.positive:m.negative},label:{valid:x.valid}}};
 const a4items=a4.flatMap(role=>role.members.map(id=>({r:cfBy.get(id),role}))),a4get=x=>({o:x.r.observation,label:x.r.observation.task==="premise_entailment"?{entailed:x.r.teacher.entailed}:{reachableInOneMP:x.r.teacher.reachableInOneMP,legalGoalActions:x.r.teacher.legalGoalActions}});
 const pre={A3:scan(a3items,a3get,true),A4:scan(a4items,a4get,true)},post={A3:scan(a3items,a3get,false),A4:scan(a4items,a4get,false)};
 ok(post.A3.crossRoleGroups===0&&post.A4.crossRoleGroups===0,"cross role alpha observation");ok(!post.A3.primaryLabelConflicts&&!post.A4.primaryLabelConflicts,"conflicting primary labels");
 function counts(rows,weight){const out={};for(const r of rows){const k=r.partition;(out[k]??={groups:0,observations:0}).groups++;out[k].observations+=weight(r)}return out}
 return {summary:{status:"auxiliary_roles_audited_not_in_primary_training",scoredGoalCount:scored.size,before,removed,pre,post,counts:{A3:counts(a3,()=>2),A4:counts(a4,r=>r.members.length)},notes:["Group means A3 pair or A4 panel, not independent source proof. Synthetic premise chains remain quarantined. Primary label conflicts exclude witness nonuniqueness. Exact/alpha observation and scored-goal root exposure checks, not arbitrary subtree or semantic equivalence. Auxiliary data remain excluded from primary train and require their own experimental protocol."]},A3:a3,A4:a4}
}
export {auditA7RAuxiliary};
