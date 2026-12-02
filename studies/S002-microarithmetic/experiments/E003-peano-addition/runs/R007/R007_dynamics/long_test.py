from experiment import *
@torch.inference_mode()
def main():
 start=time.perf_counter();torch.set_num_threads(1);rng=np.random.default_rng(43);az=BASE.parent/'micro_adder_977_v3.zip';out={};before=sha(az)
 with zipfile.ZipFile(az) as z:
  for seed in (42,43,44):
   a=Adder().eval();a.load_state_dict(torch.load(io.BytesIO(z.read(f'v3_seed{seed}.pt')),weights_only=True));a.requires_grad_(False)
   bits=rng.integers(0,2,(64,32,2));carry=np.zeros(64,dtype=int)
   for t in range(32):carry=(bits[:,t,:].sum(1)+carry)//2
   _,h=a.gru(torch.tensor(bits,dtype=torch.float32));idx=np.r_[np.flatnonzero(carry==0)[:8],np.flatnonzero(carry==1)[:8]];h=h[:,idx].contiguous();c=carry[idx];expected=torch.tensor(1-c,dtype=torch.bool);n=len(c);data={}
   for pattern in ('01','10','alternating'):
    hh=h.clone();valid=torch.ones(n,dtype=torch.bool);first=np.full(n,-1,dtype=int);progress={};done=0
    for target in (64,256,1024,2048,10000,100000):
     while done<target:
      k=min(1024,target-done);x=np.tile([0,1],(k,1)) if pattern!='10' else np.tile([1,0],(k,1))
      if pattern=='alternating':x[(np.arange(k)+done)%2==1]=[1,0]
      seq=torch.tensor(x,dtype=torch.float32).unsqueeze(0).expand(n,-1,-1).contiguous();states,hh=a.gru(seq,hh);logits=a.out(states).squeeze(-1);ok=(logits>0)==expected[:,None];valid &=ok.all(1)
      for i in range(n):
       if first[i]<0 and not ok[i].all():first[i]=done+int((~ok[i]).nonzero()[0])+1
      done+=k
     progress[str(target)]={'all_steps_correct':int(valid.sum()),'centroid_distance':float((hh[0,c==0].mean(0)-hh[0,c==1].mean(0)).norm()),'min_signed_logit':float((a.out(hh[0]).flatten()*torch.tensor(1-2*c)).min())}
    data[pattern]={'progress':progress,'first_error':first.tolist()}
   # A one-dimensional slice through reachable carry centroids; not a global basin estimate.
   f=Map(a.gru,np.array([0,1]));left=h[0,c==0].mean(0).double().numpy();right=h[0,c==1].mean(0).double().numpy();alphas=np.linspace(0,1,101);hh=left[None,:]*(1-alphas[:,None])+right[None,:]*alphas[:,None];initial=hh.copy();w=a.out.weight.detach().double().numpy().ravel();b=float(a.out.bias.detach());slices={}
   for t in range(1,4097):
    hh=f(hh)
    if t in (1,64,256,1024,4096):slices[str(t)]=(hh@w+b).tolist()
   data['slice_01']={'alpha':alphas.tolist(),'initial_state':initial.tolist(),'logits':slices};data['n']=n;data['initial_carry']=c.tolist();out[str(seed)]=data;print(seed,{k:(v['progress']['100000'],v['first_error']) for k,v in data.items() if k in ('01','10','alternating')},flush=True)
 assert sha(az)==before;(BASE/'long_metrics.json').write_text(json.dumps({'seed':43,'weights_sha256':before,'optimizer_updates':0,'precision':'native PyTorch FP32 for propagation; FP64 for line slice','results':out,'seconds':time.perf_counter()-start},indent=2)+'\n')
if __name__=='__main__':main()
