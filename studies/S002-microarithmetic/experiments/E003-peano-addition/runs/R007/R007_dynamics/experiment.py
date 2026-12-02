import hashlib, io, json, platform, time, zipfile, sys
from pathlib import Path
import numpy as np
import torch
from scipy.special import expit
from scipy.optimize import root
BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE.parent/'E003_R004'))
from pilot import Model,Adder,nat,prefix

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
class Map:
 def __init__(self,gru,x):
  self.W=gru.weight_hh_l0.detach().double().numpy(); self.b=gru.bias_hh_l0.detach().double().numpy();self.i=gru.weight_ih_l0.detach().double().numpy()@x+gru.bias_ih_l0.detach().double().numpy();self.n=len(self.b)//3
 def __call__(self,h):
  a=h@self.W.T+self.b;ir,iz,inn=np.split(self.i,3);hr,hz,hn=np.split(a,3,axis=-1);r=expit(ir+hr);z=expit(iz+hz);n=np.tanh(inn+r*hn);return z*h+(1-z)*n
 def jac(self,h):
  hr,hz,hn=np.split(self.W@h+self.b,3);ir,iz,inn=np.split(self.i,3);wr,wz,wn=np.split(self.W,3);r=expit(ir+hr);z=expit(iz+hz);n=np.tanh(inn+r*hn);dr=(r*(1-r))[:,None]*wr;dz=(z*(1-z))[:,None]*wz;dn=(1-n*n)[:,None]*(hn[:,None]*dr+r[:,None]*wn);return np.diag(z)+(h-n)[:,None]*dz+(1-z)[:,None]*dn

def examine(f,starts):
 h=starts.copy();tr={}
 for t in range(1,2049):
  h=f(h)
  if t in (1,8,16,32,64,128,256,512,1024,2048):tr[str(t)]={'diameter':float(np.linalg.norm(h[:,None]-h[None,:],axis=-1).max()),'max_step':float(np.linalg.norm(f(h)-h,axis=1).max())}
 roots=[];labels=[];residuals=[]
 for end in h:
  sol=root(lambda v:f(v)-v,end,jac=lambda v:f.jac(v)-np.eye(f.n),tol=1e-10);v=sol.x;err=float(np.linalg.norm(f(v)-v));residuals.append(err)
  if err>1e-8:labels.append(-1);continue
  k=next((i for i,w in enumerate(roots) if np.linalg.norm(v-w)<1e-5),None)
  if k is None:k=len(roots);roots.append(v)
  labels.append(k)
 details=[]
 for k,v in enumerate(roots):
  J=f.jac(v);ev=np.linalg.eigvals(J);details.append({'id':k,'state':v.tolist(),'residual':float(np.linalg.norm(f(v)-v)),'spectral_radius':float(abs(ev).max()),'singular_max':float(np.linalg.svd(J,compute_uv=False)[0]),'eigenvalues':[[float(x.real),float(x.imag)] for x in ev],'n_assigned':labels.count(k),'n_endpoint_near':int((np.linalg.norm(h-v,axis=1)<1e-5).sum())})
 return {'trajectory':tr,'roots':details,'assignments':labels,'root_residuals':residuals},roots

def main():
 start=time.perf_counter();torch.set_num_threads(1);torch.manual_seed(42);rng=np.random.default_rng(42);ck=BASE.parent/'E003_R004/checkpoint.pt';az=BASE.parent/'micro_adder_977_v3.zip';before=[sha(ck),sha(az)];assert before[0]=='f47aa008f2db9c4ec610ab195623cc8ef752d7346cbe523dbe6fe240c085f3e8';assert before[1]=='9cd9f697150a50c76d61cb4d719d81f443052da6ba096a5ffa3a681ef75c0e7a'
 m=Model().eval();m.load_state_dict(torch.load(ck,weights_only=True));m.requires_grad_(False)
 terms=[]
 for a in (1,3,5,7):
  for r in (0,1,4,8):
   for d in (0,3,8,16):
    t=(5,nat(a),nat(r))
    for _ in range(d):t=(4,t)
    terms.append(prefix(t,(6,7)))
 with torch.no_grad():H=m.states(terms);H=m.states([[10]]*len(H),H.unsqueeze(0)).double().numpy()
 result={'id':'R007','parent':'R006','seed':42,'optimizer_updates':0,'hashes_before':before,'environment':{'python':platform.python_version(),'torch':torch.__version__,'numpy':np.__version__,'threads':1},'peano':{},'adder':{}}
 def verify(f,gru,x,h):
  with torch.no_grad():out=gru(torch.tensor(x,dtype=torch.float32).reshape(1,1,-1),torch.tensor(h,dtype=torch.float32).reshape(1,1,-1))[1].numpy().reshape(-1)
  err=float(abs(f(h)-out).max());eps=1e-5;fd=np.column_stack([(f(h+eps*e)-f(h-eps*e))/(2*eps) for e in np.eye(f.n)]);jerr=float(abs(fd-f.jac(h)).max());assert err<2e-6 and jerr<1e-7;return [err,jerr]
 for tok in (14,12,13,4,3):
  x=m.embedding.weight[tok].detach().double().numpy();f=Map(m.gru,x);res,roots=examine(f,np.vstack([H,rng.uniform(-1,1,(64,48))]));res['verification']=verify(f,m.gru,x,H[0]);result['peano'][str(tok)]=res
  print('Peano',tok,[(v['n_assigned'],v['n_endpoint_near'],v['spectral_radius']) for v in res['roots']],res['trajectory']['2048'],flush=True)
 with zipfile.ZipFile(az) as z:
  for seed in (42,43,44):
   a=Adder().eval();a.load_state_dict(torch.load(io.BytesIO(z.read(f'v3_seed{seed}.pt')),weights_only=True));a.requires_grad_(False);maps={f'{i}{j}':Map(a.gru,np.array([i,j])) for i in (0,1) for j in (0,1)};h=np.zeros((256,16));carry=np.zeros(256,dtype=int)
   for _ in range(32):
    bits=rng.integers(0,2,(256,2));new=h.copy()
    for k,f in maps.items():mask=(bits[:,0]==int(k[0]))&(bits[:,1]==int(k[1]));new[mask]=f(h[mask])
    carry=(bits.sum(1)+carry)//2;h=new
   R={};w=a.out.weight.detach().double().numpy().ravel();bias=float(a.out.bias.detach());
   for k,f in maps.items():
    res,roots=examine(f,np.vstack([h[:128],rng.uniform(-1,1,(64,16))]));res['verification']=verify(f,a.gru,np.array(list(map(int,k))),h[0]);res['reachable_initial_carry']=carry[:128].tolist();res['carry_by_root']={str(i):[sum(c==v and l==i for c,l in zip(carry[:128],res['assignments'][:128])) for v in (0,1)] for i in range(len(roots))};res['root_output_logits']=[float(w@v+bias) for v in roots];R[k]=res
    print('Adder',seed,k,[(v['n_assigned'],v['n_endpoint_near'],v['spectral_radius']) for v in res['roots']],res['carry_by_root'],flush=True)
   prop={}
   for pattern in ('01','10','alternating'):
    hh=h.copy();ok=np.ones(len(h),bool);samples={};initial=carry.copy()
    for t in range(1,2049):
     k=pattern if pattern!='alternating' else ('01' if t%2 else '10');hh=maps[k](hh);correct=((hh@w+bias)>0)==(1-initial);ok &=correct
     if t in (1,8,32,64,256,1024,2048):samples[str(t)]={'step_correct':int(correct.sum()),'all_steps_correct':int(ok.sum()),'centroid_distance':float(np.linalg.norm(hh[initial==0].mean(0)-hh[initial==1].mean(0))),'min_signed_logit':float(np.min((hh@w+bias)*(1-2*initial)))}
    prop[pattern]=samples
   sv=np.linalg.svd(h-h.mean(0),compute_uv=False);result['adder'][str(seed)]={'n':len(h),'carry_counts':np.bincount(carry,minlength=2).tolist(),'maps':R,'propagate':prop,'pca_variance_first3':(sv[:3]**2/(sv**2).sum()).tolist()}
 result['hashes_after']=[sha(ck),sha(az)];assert result['hashes_after']==before;result['seconds']=time.perf_counter()-start;(BASE/'metrics.json').write_text(json.dumps(result,indent=2,default=lambda x:x.item())+'\n');print('seconds',result['seconds'])
if __name__=='__main__':main()
