// Joint correlation of public proof programs. One proof row is not one iid family.
export function auditFollowupCorrelation(rows, oldCount){
 const ok=(x,m)=>{if(!x)throw Error(m)},interned=new Map(),size=[];
 const intern=(key,n)=>{if(!interned.has(key)){interned.set(key,size.length);size.push(n)}return interned.get(key)};
 const structs=rows.map(r=>{const a=[],sub=new Set();for(const [i,s] of r.certificate.steps.entries()){const x=s.action;if(x.op==="AX")a.push(intern(x.axiom,1));else{const q=a[x.q],p=a[x.p];a.push(intern("D:"+q+":"+p,Math.min(Number.MAX_SAFE_INTEGER,1+size[q]+size[p])));if(i<r.certificate.steps.length-1)sub.add(a[i])}}return {root:a.at(-1),expanded:size[a.at(-1)],sub}});
 function dsu(n){const a=Array.from({length:n},(_,i)=>i);function find(i){while(a[i]!==i){a[i]=a[a[i]];i=a[i]}return i}return {find,union(i,j){i=find(i);j=find(j);if(i!==j)a[Math.max(i,j)]=Math.min(i,j)}}}
 const old=dsu(oldCount),all=dsu(rows.length),lineage=dsu(rows.length),strict=dsu(rows.length),counts={oldOld:0,oldNew:0,newNew:0},ids=new Map(rows.map((r,i)=>[r.id,i]));
 ok(ids.size===rows.length,"duplicate ids");
 for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){const a=structs[i],b=structs[j],small=a.sub.size<=b.sub.size?a:b,large=small===a?b:a,threshold=Math.min(a.expanded,b.expanded)/2;let hit=false;for(const s of small.sub)if(size[s]>=threshold&&large.sub.has(s)){hit=true;break}if(!hit)continue;
  counts[i<oldCount?"oldOld":j<oldCount?"oldNew":"newNew"]++;all.union(i,j);lineage.union(i,j);strict.union(i,j);if(i<oldCount)old.union(i,j)
 }
 let explicitLinks=0;for(const [i,r] of rows.entries())for(const target of r.lineage??[]){ok(ids.has(target),"missing lineage "+target);const j=ids.get(target);lineage.union(i,j);strict.union(i,j);explicitLinks++}
 // All chain-association controls share one high-level construction motif.
 const chain=rows.map((r,i)=>r.source==="chain_depth"?i:-1).filter(i=>i>=0);for(let k=1;k<chain.length;k++)strict.union(chain[0],chain[k]);
 function group(d,n){const m=new Map();for(let i=0;i<n;i++){const k=d.find(i);if(!m.has(k))m.set(k,[]);m.get(k).push(rows[i])}return [...m.values()].sort((a,b)=>b.length-a.length).map(g=>({size:g.length,sources:g.reduce((m,r)=>(m[r.source]=(m[r.source]??0)+1,m),{}),ids:g.map(r=>r.id)}))}
 const oldGroups=group(old,oldCount),allGroups=group(all,rows.length),lineageGroups=group(lineage,rows.length),strictGroups=group(strict,rows.length),sizes=g=>g.map(x=>x.size);
 return {summary:{status:"public_development_only",oldRows:oldCount,newPrograms:rows.length-oldCount,total:rows.length,counts,oldSizes:sizes(oldGroups),allSizes:sizes(allGroups),lineageSizes:sizes(lineageGroups),motifConservativeSizes:sizes(strictGroups),explicitLinks,chainPrograms:chain.length,chainLabeledRoots:new Set(chain.map(i=>structs[i].root)).size,notes:["An edge is a common nonfinal labeled MP subtree covering at least half the shorter unfolded proof. Components are conservative dependency proxies, not theorem-level independence.","Lineage joins same-goal chain sides and instance variants with their parent. Motif-conservative grouping additionally joins all chain controls; no independent family claim.","Only train-screen-passing follow-ups included. Benchmark/legacy/full source audit and hidden confirmation still pending."]},clusters:allGroups,lineageClusters:lineageGroups,motifConservativeClusters:strictGroups}
}
