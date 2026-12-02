import hashlib,json,sys,time,platform
from pathlib import Path
import numpy as np
import torch
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'E003_R004'))
from pilot import Model,nat,prefix,suffix,candidates

def term(a,r,d):
 t=(5,nat(a),nat(r))
 for _ in range(d):t=(4,t)
 return t
def rows(A,R,D):return [(a,r,d) for a in A for r in R for d in D]
def pct(x):return round(float(np.mean(x))*100,4)
def fit(X,y):
 mu=X.mean(0);sd=X.std(0)+1e-6;z=np.column_stack([(X-mu)/sd,np.ones(len(X))]);w=np.linalg.solve(z.T@z+np.eye(z.shape[1])*.1,z.T@y);return mu,sd,w
def pred(f,X):
 mu,sd,w=f;return ((X-mu)/sd)@w[:-1]+w[-1]
def rank(f):return np.argsort(-np.abs(f[2][:-1]))
@torch.inference_mode()
def main():
 start=time.perf_counter();root=Path(__file__).resolve().parent;ck=root.parent/'E003_R004'/'checkpoint.pt';torch.set_num_threads(1);torch.manual_seed(42);rng=np.random.default_rng(42)
 sha=lambda:hashlib.sha256(ck.read_bytes()).hexdigest();before=sha();assert before=='f47aa008f2db9c4ec610ab195623cc8ef752d7346cbe523dbe6fe240c085f3e8';m=Model();m.load_state_dict(torch.load(ck,weights_only=True,map_location='cpu'));m.eval();m.requires_grad_(False)
 def hidden(rs):return m.states([prefix(term(*v),(6,7)) for v in rs])
 train=rows(range(0,8,2),(0,1,3,5),range(0,8,2));near=rows((1,3,5,7),(0,2,4,6),(1,3,5,7));far=rows((9,15,23),(0,1,8,16),(8,12,16,24));sets={'fit':train,'near':near,'far':far};H={k:hidden(v) for k,v in sets.items()}
 labels=lambda rs:np.array([[r==0,d] for a,r,d in rs],float)
 fits=[fit(H['fit'].numpy(),labels(train)[:,i]) for i in range(2)];probes={}
 for k,rs in sets.items():
  y=labels(rs);p=pred(fits[0],H[k].numpy());q=pred(fits[1],H[k].numpy());probes[k]={'n':len(rs),'rule_balanced_accuracy':round((pct(p[y[:,0]==1]>=.5)+pct(p[y[:,0]==0]<.5))/2,4),'zero_recall':pct(p[y[:,0]==1]>=.5),'successor_recall':pct(p[y[:,0]==0]<.5),'depth_mae':float(abs(q-y[:,1]).mean()),'depth_rounded_exact':pct(np.rint(q)==y[:,1]),'depth_constant_mae':float(abs(y[:,1]-3).mean())}
 rs=near;h=H['near'];cs=[candidates(term(*v)) for v in rs];counts=[len(c) for c in cs];ix=torch.repeat_interleave(torch.arange(len(rs)),torch.tensor(counts));seq=[suffix(c) for group in cs for c in group];gold=[c.index((9 if r==0 else 10,(14,)*d)) for c,(a,r,d) in zip(cs,rs)]
 def stats(z):
  ss=m.score(m.states(seq,z[ix].unsqueeze(0))).flatten().split(counts);p=[c[int(s.argmax())] for c,s in zip(cs,ss)];return {'action':pct([v==c[g] for v,c,g in zip(p,cs,gold)]),'path':pct([v[1]==c[g][1] for v,c,g in zip(p,cs,gold)]),'rule_at_gold_path':pct([(s[g]>s[g^1]).item() for s,g in zip(ss,gold)]),'mean_gold_margin':float(np.mean([float(s[g]-torch.cat((s[:g],s[g+1:])).max()) for s,g in zip(ss,gold)]))}
 baseline=stats(h);abl=[]
 for j in range(48):
  z=h.clone();z[:,j]=0;abl.append({'unit':j,**stats(z)})
 def contrast(z,actions):
  ss=[suffix(a) for pair in actions for a in pair];v=m.score(m.states(ss,z.repeat_interleave(2,0).unsqueeze(0))).reshape(-1,2);return (v[:,1]-v[:,0]).numpy()
 patch={}
 for kind in ('rule','depth'):
  if kind=='rule':
   left=rows((1,3,5,7),(0,),(0,2,4,6));right=[(a,1,d) for a,r,d in left];actions=[((9,(14,)*d),(10,(14,)*d)) for a,r,d in left];f=fits[0]
  else:
   left=rows((1,3,5,7),(0,2,4,6),(1,3));right=[(a,r,d+2) for a,r,d in left];actions=[((9 if r==0 else 10,(14,)*d),(9 if r==0 else 10,(14,)*(d+2))) for a,r,d in left];f=fits[1]
  l=hidden(left);rr=hidden(right);base=contrast(l,actions);donor=contrast(rr,actions);gap=donor-base
  def intervention(idx):
   z=l.clone();z[:,idx]=rr[:,idx];v=contrast(z,actions);return {'units':[int(j) for j in idx],'mean_shift':float((v-base).mean()),'toward_donor':pct((v-base)*gap>0),'donor_choice':pct(v>0),'margin_mae_to_donor':float(abs(v-donor).mean())}
  controls=[intervention(rng.choice(48,4,replace=False)) for _ in range(20)];patch[kind]={'n':len(left),'recipient_margin':float(base.mean()),'donor_margin':float(donor.mean()),'recipient_donor_choice':pct(base>0),'donor_donor_choice':pct(donor>0),'top4':intervention(rank(f)[:4]),'random4':controls,'full':intervention(np.arange(48)),'raw_recipient_margins':base.tolist(),'raw_donor_margins':donor.tolist()}
 def gates(h,tok):
  x=m.embedding(torch.full((len(h),),tok));gi=x@m.gru.weight_ih_l0.T+m.gru.bias_ih_l0;gh=h@m.gru.weight_hh_l0.T+m.gru.bias_hh_l0;ir,iz,inn=gi.chunk(3,1);hr,hz,hn=gh.chunk(3,1);r=(ir+hr).sigmoid();z=(iz+hz).sigmoid();n=(inn+r*hn).tanh();return r,z,(1-z)*n+z*h
 l=hidden(rows((1,3,5,7),(0,),(0,2,4,6)));rr=hidden(rows((1,3,5,7),(1,),(0,2,4,6)));l=m.states([[10]]*len(l),l.unsqueeze(0));rr=m.states([[10]]*len(rr),rr.unsqueeze(0));gate=[];initial=(l-rr).norm(dim=1);assert torch.allclose(gates(l,14)[2],m.states([[14]]*len(l),l.unsqueeze(0)),atol=1e-6)
 for i in range(65):
  r,z,n=gates(l,14);dist=(l-rr).norm(dim=1)
  if i in (0,1,2,4,8,16,32,64):gate.append({'depth':i,'mean_distance':float(dist.mean()),'median_distance_ratio':float((dist/(initial+1e-12)).median()),'mean_update_retention':float(z.mean()),'mean_reset':float(r.mean())})
  l=n;rr=gates(rr,14)[2]
 result={'id':'R006','parent_run':'R004','checkpoint_sha256_before':before,'checkpoint_sha256_after':sha(),'parameters':sum(p.numel() for p in m.parameters()),'optimizer_updates':0,'python':platform.python_version(),'torch':torch.__version__,'numpy':np.__version__,'seed':42,'probes':probes,'probe_top4':[[int(i) for i in rank(f)[:4]] for f in fits],'ablation_baseline':baseline,'ablation':abl,'patch':patch,'gates':gate,'seconds':time.perf_counter()-start};assert result['checkpoint_sha256_after']==before;(root/'metrics.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({k:v for k,v in result.items() if k not in ('ablation','patch')},indent=2));print('worst ablations',sorted(abl,key=lambda v:v['action'])[:5]);print('patch summaries',{k:{x:v[x] for x in ('n','recipient_margin','donor_margin','recipient_donor_choice','donor_donor_choice','top4','full')}|{'random_mean_shift':float(np.mean([r['mean_shift'] for r in v['random4']])),'random_max_shift':max(r['mean_shift'] for r in v['random4'])} for k,v in patch.items()})
if __name__=='__main__':main()
