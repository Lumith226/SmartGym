"""One baseline run per remaining exercise, read-only production references."""
import sys
sys.dont_write_bytecode=True
from pathlib import Path
import os,json,hashlib,random,time,traceback,shutil,gc,importlib,argparse
EXP=Path(__file__).resolve().parent;ROOT=EXP.parents[1];BASE=ROOT/'stgcn_squat_project'
os.environ['MPLCONFIGDIR']=str(EXP/'cache/matplotlib')
os.environ['TORCH_HOME']=str(EXP/'cache/torch')
sys.path[:0]=[str(EXP/'vendor'),str(EXP)]
import numpy as np
import torch
from torch import nn
from torch.utils.data import TensorDataset,DataLoader
from sklearn.metrics import f1_score,precision_recall_fscore_support,average_precision_score
from stgcnpp_isolated.squat_no_context_model import SquatNoContextRecognizer
from preprocess import prepare
from rep_skeleton import prepare_skeleton
from squat_schema import video_id

ORDER=['pushup','jumpjack','crunch','highknees','buttkickers']
NAMES={'squat':'Squat','pushup':'Chống đẩy','jumpjack':'Bật nhảy dang tay chân','crunch':'Gập bụng ngược','highknees':'Nâng cao gối','buttkickers':'Chạy gót chạm mông'}
SPLITS=['train','validation','test']

def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
def sha(p):
    h=hashlib.sha256()
    with Path(p).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()
def write(p,value):
    p=Path(p);assert p.resolve().is_relative_to(EXP.resolve()),p
    p.parent.mkdir(parents=True,exist_ok=True);temp=p.with_suffix(p.suffix+'.tmp')
    temp.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8');temp.replace(p)
def status(phase,**kw):write(EXP/'status.json',dict(phase=phase,complete=phase=='complete',**kw))
def save_torch(path,value):
    assert path.resolve().is_relative_to(EXP.resolve())
    temp=path.with_suffix('.tmp');torch.save(value,temp);temp.replace(path)
def model_hash(model):
    h=hashlib.sha256()
    for k,v in model.state_dict().items():h.update(k.encode());h.update(v.cpu().numpy().tobytes())
    return h.hexdigest()
def snapshot(stem):
    dest=EXP/stem/'reference';dest.mkdir(parents=True,exist_ok=True)
    out=BASE/'outputs/v4/rep_no_context'/stem;models=BASE/'models/v4/rep_no_context'/stem
    files={'manifest.json':BASE/'data/v4_rep_no_context'/stem/'manifest.json',
        'video_manifest.json':BASE/'data/v4'/f'manifest_{stem}_v4.json',
        'improved.onnx':models/f'best_stgcnpp_{stem}_v4_multihead.onnx',
        'improved_contract.json':models/f'{stem}_v4_contract.json',
        'improved_config.json':out/'run_config.json','improved_report.json':out/f'test_report_{stem}_v4_multihead.json',
        'improved_history.json':out/f'training_history_{stem}_v4.json',
        'improved_predictions.npz':out/f'test_predictions_{stem}_v4.npz',
        'improved_class_weights.json':out/f'class_weights_{stem}_v4.json',
        'production_trainer.py':BASE/'train_pipeline/train_rep_no_context_v4.py'}
    inventory={}
    for name,path in files.items():
        digest=sha(path)
        if (dest/name).exists():assert sha(dest/name)==digest,(stem,name,'Source changed since freeze')
        else:shutil.copy2(path,dest/name)
        inventory[name]=dict(source=str(path),sha256=digest)
    for split in SPLITS:
        path=BASE/'data/v4_rep_no_context'/stem/(split+'.npz')
        inventory[split+'.npz']=dict(source=str(path),sha256=sha(path))
    contract=read(dest/'improved_contract.json');config=read(dest/'improved_config.json')
    assert sha(dest/'improved.onnx')==contract['onnx_sha256']
    assert config['seed']==42 and config['input_shape']==['batch',3,64,17]
    assert contract['frames']==64 and contract.get('input_scope')=='rep'
    assert config['noise_sigma']==.008 and config['mirror']==(stem!='highknees')
    for key,value in dict(lr=.001,weight_decay=.0002,dropout=.35,batch_size=32,epochs_max=70,patience=16).items():assert config[key]==value,(stem,key)
    assert sha(dest/'manifest.json')==config['manifest_sha256']
    write(EXP/stem/'source_inventory.json',inventory)
    return inventory

def prepare_data(stem):
    dest=EXP/stem;folder=dest/'data';folder.mkdir(exist_ok=True)
    if (folder/'verification.json').exists():return
    manifest=read(dest/'reference/manifest.json');original={r['video']:r for r in read(dest/'reference/video_manifest.json')['records']}
    reserved=read(EXP/'reserved_inventory.json');ids=set(reserved['ids']);forbidden=set(reserved['hashes'])
    assert sha(BASE/'Dataset/Qualcom dataset/fine_grained_labels.json')==manifest['annotation_sha256']
    sets={};hashes={};summary={};sources={};schema=importlib.import_module(stem+'_schema')
    hz=24 if stem in ['highknees','buttkickers'] else 12
    for split in SPLITS:
        status('preparing',exercise=stem,split=split)
        rows=[r for r in manifest['records'] if r['split']==split];sets[split]={r['video'] for r in rows};hashes[split]={r['sha256'] for r in rows}
        assert not hashes[split]&forbidden and not any(video_id(r['video']) in ids for r in rows)
        x=[];parents=[];targets=[];weights=[]
        for i,r in enumerate(rows):
            o=original[r['video']];assert r['target']==o['target'] and len(r['target'])==len(schema.LABELS)
            assert sha(Path(o['path']))==r['sha256']
            cachepath=Path(r['source_cache']);sources[str(cachepath)]=sha(cachepath)
            with np.load(cachepath,allow_pickle=False) as cache:
                assert str(cache['fingerprint']).split(':')[0]==r['sha256']
                raw=cache['raw'].copy();times=cache['sample_times'].copy()
            unique=np.r_[True,np.diff(times)>0];raw=raw[unique];times=times[unique]
            take=np.unique(np.clip(np.searchsorted(times,np.arange(times[0],times[-1]+1e-6,1/hz)),0,len(times)-1));raw=raw[take];times=times[take]
            for event in r['events']:
                k=raw[(times>=event['start'])&(times<=event['end'])];assert len(k)==event['raw_pose_count']>=3
                a,qa=prepare(k,'A');b,qb=prepare(k,'AB');reference,_=prepare_skeleton(k)
                np.testing.assert_array_equal(b,reference);assert qa==qb
                x.append(a);parents.append(r['video']);targets.append(r['target']);weights.append(1/r['rep_count'])
                # Verify against the exact B-enabled tensor used for the existing improved model.
                if 'expected' not in locals():
                    with np.load(BASE/'data/v4_rep_no_context'/stem/(split+'.npz'),allow_pickle=False) as z:
                        expected={key:z[key].copy() for key in z.files}
                np.testing.assert_array_equal(b,expected['skeleton'][len(x)-1])
            if i%500==0:print('PREPARE',stem,split,i,'reps',len(x),flush=True)
        if 'expected' not in locals():raise RuntimeError('No reps')
        arrays=dict(A=np.asarray(x,np.float32),targets=np.asarray(targets,np.float32),sample_weights=np.asarray(weights,np.float32),
            parent_videos=np.asarray(parents),all_parent_videos=np.asarray([r['video'] for r in rows]),all_parent_targets=np.asarray([r['target'] for r in rows],np.float32))
        for key in ['targets','sample_weights','parent_videos','all_parent_videos','all_parent_targets']:np.testing.assert_array_equal(arrays[key],expected[key])
        assert np.isfinite(arrays['A']).all()
        for parent in set(parents):assert np.isclose(arrays['sample_weights'][arrays['parent_videos']==parent].sum(),1)
        np.savez_compressed(folder/(split+'.npz'),**arrays)
        summary[split]=dict(videos=len(rows),reps=len(x),npz_sha256=sha(folder/(split+'.npz')),videos_without_reps=sum(not r['events'] for r in rows))
        del expected,x,arrays;gc.collect()
    for a,b in [('train','validation'),('train','test'),('validation','test')]:assert not sets[a]&sets[b] and not hashes[a]&hashes[b]
    write(folder/'verification.json',dict(passed=True,improved_tensors_match_bitwise=True,identical_targets_weights_parent_order=True,
        original_video_and_cache_hashes_verified=True,source_caches=sources,splits=summary,reserved_overlap=0,split_content_overlap=0,sample_hz=hz))
    print('DATA_VERIFIED',stem,summary,flush=True)

def metrics(y,p,thresholds,schema):
    pred=p>=np.asarray(thresholds);pp,rr,ff,ss=precision_recall_fscore_support(y,pred,average=None,zero_division=0);supported=y.sum(0)>0
    return dict(samples=len(y),macro_f1=float(ff.mean()),micro_f1=float(f1_score(y,pred,average='micro',zero_division=0)),
        exact_match=float((y==pred).all(1).mean()),hamming_loss=float((y!=pred).mean()),
        macro_ap_present=float(average_precision_score(y[:,supported],p[:,supported],average='macro')),ap_supported_labels=int(supported.sum()),
        per_label={row[0]:dict(raw_label=schema.RAW_LABELS[i],name_vi=row[2],precision=float(pp[i]),recall=float(rr[i]),f1=float(ff[i]),support=int(ss[i]),threshold=float(thresholds[i])) for i,row in enumerate(schema.LABELS)})
def calibrate(y,p,counts):
    values=[]
    for i in range(y.shape[1]):
        if counts[i]==0 or y[:,i].sum()==0:values.append(1.01);continue
        pairs=[(f1_score(y[:,i],p[:,i]>=t,zero_division=0),float(t)) for t in np.linspace(.1,.9,33)]
        values.append(max(pairs,key=lambda x:(x[0],-abs(x[1]-.5)))[1])
    return values
def report_for(stem,arrays,p,ts,best_epoch,variant):
    schema=importlib.import_module(stem+'_schema');test=arrays['test'];width=len(schema.LABELS)
    parent=[]
    for video in test['all_parent_videos']:
        mask=test['parent_videos']==video;parent.append(p[mask].max(0) if mask.any() else np.zeros(width))
    return dict(variant=variant,best_epoch=best_epoch,threshold_source='validation_only',target_semantics='All parent-video labels inherited by each rep; weak supervision.',
        test=metrics(test['targets'],p,ts,schema),parent_video_test=metrics(test['all_parent_targets'],np.asarray(parent),ts,schema),
        split_counts={s:a['targets'].sum(0).astype(int).tolist() for s,a in arrays.items()})
def load_data(stem):
    arrays={}
    for s in SPLITS:
        with np.load(EXP/stem/'data'/(s+'.npz'),allow_pickle=False) as z:arrays[s]={k:z[k].copy() for k in z.files}
    return arrays

def train(stem, *, body_normalization_ablation=False):
    dest=EXP/stem
    variant='without_body_normalization' if body_normalization_ablation else 'original'
    out=dest/'runs'/variant;out.mkdir(parents=True,exist_ok=True)
    if (out/'complete.json').exists():return
    random.seed(42);np.random.seed(42);torch.manual_seed(42);torch.cuda.manual_seed_all(42)
    torch.set_num_threads(2);torch.backends.cudnn.deterministic=True;torch.backends.cudnn.benchmark=False
    assert torch.cuda.is_available(),'CUDA required'
    arrays=load_data(stem);loaders={}
    for s,a in arrays.items():
        loaders[s]=DataLoader(TensorDataset(torch.from_numpy(a['A']),torch.from_numpy(a['targets']),torch.from_numpy(a['sample_weights'])),batch_size=32,shuffle=s=='train',num_workers=0,pin_memory=True)
    schema=importlib.import_module(stem+'_schema');width=len(schema.LABELS)
    y=arrays['train']['targets'];w=arrays['train']['sample_weights'];counts=(y*w[:,None]).sum(0)
    positive=np.clip(np.sqrt(np.maximum(w.sum()-counts,0)/np.maximum(counts,1)),.75,8).astype(np.float32)
    assert np.array_equal(positive,np.array(read(dest/'reference/improved_class_weights.json')['weights'],np.float32))
    model=SquatNoContextRecognizer(width)
    improved=read(dest/'reference/improved_config.json')
    config=dict(exercise=stem,variant=variant,architecture='ST-GCN++ skeleton-only multi-label',input_shape=['batch',3,64,17],num_labels=width,
        seed=42,data_loader_rng='PyTorch default CPU generator',epochs_max=70,patience=16,min_delta=1e-5,batch_size=32,lr=.001,weight_decay=.0002,dropout=.35,
        optimizer='AdamW',scheduler='CosineAnnealingLR eta_min=.00002',loss='weighted BCEWithLogitsLoss',person_normalization=False,mirror=False,noise_sigma=0.,
        parameters=sum(p.numel() for p in model.parameters()),initial_model_state_sha256=model_hash(model),
        cpu_rng_after_model_init_sha256=hashlib.sha256(torch.get_rng_state().numpy().tobytes()).hexdigest(),
        checkpoint_selection='validation macro AP on labels with positive support',primary_metric='macro F1 over all labels',
        data_files_sha256={s:sha(dest/'data'/(s+'.npz')) for s in SPLITS},
        source_hashes={'runner':sha(Path(__file__)),'preprocess':sha(EXP/'preprocess.py')},
        device=torch.cuda.get_device_name(0),torch_version=torch.__version__,numpy_version=np.__version__,
        sample_weights='inverse reps per parent video; batch-normalized',class_weights='train-only sqrt weighted negative/positive clipped .75..8')
    if body_normalization_ablation:
        config.update(mirror=improved['mirror'],noise_sigma=improved['noise_sigma'])
    existing=out/'run_config.json'
    if existing.exists():assert read(existing)==config,'Frozen run config changed; refusing restart'
    else:write(existing,config)
    write(out/f'class_weights_{stem}_v4.json',dict(source='train_only',weights=positive.tolist()))
    for key in ['architecture','input_shape','seed','epochs_max','patience','batch_size','lr','weight_decay','dropout','optimizer','scheduler','loss']:assert config[key]==improved[key],key
    control_path=out/'control_checks.json' if body_normalization_ablation else dest/'reports/control_checks.json'
    write(control_path,dict(passed=True,common_settings_match=True,class_weights_identical=True,
        current_architecture_source_matches_improved_record=sha(EXP/'vendor/stgcnpp_isolated/squat_no_context_model.py')==improved['source_hashes']['squat_no_context_model.py'],
        same_default_data_loader_policy=True,only_treatment='person normalization disabled; existing training augmentation uses image coordinates' if body_normalization_ablation else 'person normalization and existing train augmentation disabled in original',
        improved_mirror=improved['mirror'],improved_noise_sigma=improved['noise_sigma'],
        historical_source_file_hash_match=sha(dest/'reference/production_trainer.py')==improved['source_hashes']['train_rep_no_context_v4.py'],
        historical_source_note='Current trainer/settings audited; no claim of archived historical sample-order replay.'))
    model=model.cuda();device=torch.device('cuda');criterion=nn.BCEWithLogitsLoss(pos_weight=torch.tensor(positive,device=device),reduction='none')
    optimizer=torch.optim.AdamW(model.parameters(),lr=.001,weight_decay=.0002);scheduler=torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,T_max=70,eta_min=.00002)
    scaler=torch.amp.GradScaler('cuda');history=[];best=-1.;best_epoch=0;stale=0;elapsed=0.;start_epoch=1
    last=out/'last_training_state.pth';finished=out/'training_finished.json'
    if not finished.exists() and last.exists():
        ck=torch.load(last,map_location='cpu',weights_only=False);model.load_state_dict(ck['model']);optimizer.load_state_dict(ck['optimizer']);scheduler.load_state_dict(ck['scheduler']);scaler.load_state_dict(ck['scaler'])
        for state in optimizer.state.values():
            for k,value in state.items():
                if isinstance(value,torch.Tensor):state[k]=value.to(device)
        history=ck['history'];best=ck['best'];best_epoch=ck['best_epoch'];stale=ck['stale'];start_epoch=ck['epoch']+1;elapsed=ck['elapsed']
        random.setstate(ck['python_rng']);np.random.set_state(ck['numpy_rng']);torch.set_rng_state(ck['cpu_rng']);torch.cuda.set_rng_state_all(ck['cuda_rng'])
        print('RESUME_SAME_RUN',stem,start_epoch,flush=True)
    elif not finished.exists() and (out/f'training_history_{stem}_v4.json').exists():raise RuntimeError('Partial history without resumable state')
    started=time.perf_counter();bestpath=out/f'best_stgcnpp_{stem}_v4_multihead.pth'
    def evaluate(split):
        model.eval();ps=[];ys=[];ls=[]
        with torch.inference_mode():
            for x,y,w in loaders[split]:
                z=model(x.to(device));ps.append(torch.sigmoid(z).cpu().numpy());ys.append(y.numpy());ls.append(float(criterion(z,y.to(device)).mean().item()))
        return np.concatenate(ys),np.concatenate(ps),float(np.mean(ls))
    if finished.exists():history=read(out/f'training_history_{stem}_v4.json')
    for epoch in ([] if finished.exists() else range(start_epoch,71)):
        if stale>=16:break
        model.train();total=0.;n=0
        for x,y,w in loaders['train']:
            x=x.to(device);y=y.to(device);w=w.to(device);optimizer.zero_grad(set_to_none=True)
            if config['mirror']:
                flip=torch.rand(len(x),device=device)<.5
                mirrored=x[flip].clone()[:,:,:,[0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15]]
                mirrored[:,0]*=-1
                x[flip]=mirrored
            if config['noise_sigma']:
                x[:,:2]+=torch.randn_like(x[:,:2])*config['noise_sigma']*(x[:,2:3]>=.2)
            with torch.autocast(device_type='cuda'):
                z=model(x);loss=(criterion(z,y).mean(1)*w).sum()/w.sum()
            assert torch.isfinite(loss)
            scaler.scale(loss).backward();scaler.unscale_(optimizer);nn.utils.clip_grad_norm_(model.parameters(),5.);scaler.step(optimizer);scaler.update()
            total+=loss.item()*len(x);n+=len(x)
        scheduler.step();vy,vp,vl=evaluate('validation');supported=vy.sum(0)>0;ap=float(average_precision_score(vy[:,supported],vp[:,supported],average='macro'))
        row=dict(epoch=epoch,train_loss=total/n,validation_loss=vl,validation_macro_ap=ap,
            validation_macro_f1_at_05=float(f1_score(vy,vp>=.5,average='macro',zero_division=0)),elapsed_seconds=elapsed+time.perf_counter()-started)
        history.append(row)
        if ap>best+1e-5:
            best=ap;best_epoch=epoch;stale=0;save_torch(bestpath,dict(model_state_dict=model.state_dict(),epoch=epoch,config=config))
        else:stale+=1
        save_torch(last,dict(model=model.state_dict(),optimizer=optimizer.state_dict(),scheduler=scheduler.state_dict(),scaler=scaler.state_dict(),
            history=history,best=best,best_epoch=best_epoch,stale=stale,epoch=epoch,elapsed=row['elapsed_seconds'],
            python_rng=random.getstate(),numpy_rng=np.random.get_state(),cpu_rng=torch.get_rng_state(),cuda_rng=torch.cuda.get_rng_state_all()))
        write(out/f'training_history_{stem}_v4.json',history)
        progress=dict(exercise=stem,epoch=epoch,best_epoch=best_epoch,stale=stale,elapsed_seconds=row['elapsed_seconds'])
        if body_normalization_ablation:write(out/'status.json',dict(phase='training',**progress))
        else:status('training',**progress)
        print('EPOCH',stem,epoch,'loss',round(total/n,4),'valAP',round(ap,4),'stale',stale,flush=True)
        if stale>=16:break
    if not finished.exists():write(finished,dict(complete=True,epochs_run=len(history),best_epoch=best_epoch))
    checkpoint=torch.load(bestpath,map_location='cpu',weights_only=False);model=model.cpu();model.load_state_dict(checkpoint['model_state_dict']);model.eval();device=torch.device('cpu')
    criterion=nn.BCEWithLogitsLoss(pos_weight=torch.tensor(positive),reduction='none')
    onnx=bestpath.with_suffix('.onnx');torch.onnx.export(model,torch.zeros(2,3,64,17),str(onnx),opset_version=14,input_names=['skeleton'],output_names=['label_logits'],dynamic_axes={'skeleton':{0:'batch'},'label_logits':{0:'batch'}})
    import onnxruntime as ort
    options=ort.SessionOptions();options.intra_op_num_threads=2;session=ort.InferenceSession(str(onnx),sess_options=options,providers=['CPUExecutionProvider'])
    def predict(split):
        x=arrays[split]['A'];z=np.concatenate([session.run(None,{'skeleton':x[i:i+32]})[0] for i in range(0,len(x),32)])
        return 1/(1+np.exp(-np.clip(z,-50,50)))
    vy,vpt,_=evaluate('validation');ty,tpt,_=evaluate('test');vp=predict('validation');tp=predict('test')
    np.testing.assert_allclose(vp,vpt,atol=1e-5,rtol=1e-4);np.testing.assert_allclose(tp,tpt,atol=1e-5,rtol=1e-4)
    ts=calibrate(vy,vp,counts);report=report_for(stem,arrays,tp,ts,int(checkpoint['epoch']),variant)
    report.update(validation=metrics(vy,vp,ts,schema),cpu_onnx_probability_max_error=float(abs(tp-tpt).max()))
    write(out/f'test_report_{stem}_v4_multihead.json',report)
    np.savez_compressed(out/f'test_predictions_{stem}_v4.npz',targets=ty,probabilities=tp,thresholds=ts,parent_videos=arrays['test']['parent_videos'])
    contract=read(dest/'reference/improved_contract.json');contract.update(onnx_sha256=sha(onnx),normalization='image_height_only',experiment_variant=variant,schema_version=f'{stem}-{variant}-comparison-v1')
    for i,label in enumerate(contract['labels']):label.update(threshold=ts[i],calibrated=bool(counts[i]>0 and vy[:,i].sum()>0))
    write(out/f'{stem}_v4_contract.json',contract)
    from export_figures import export
    export(stem,source_dir=out,contract_file=out/f'{stem}_v4_contract.json')
    write(out/'verification.json',dict(passed=True,onnx_sha256=sha(onnx),input_names=[x.name for x in session.get_inputs()],input_shape=session.get_inputs()[0].shape,
        pytorch_onnx_max_probability_error=report['cpu_onnx_probability_max_error']))
    completion=dict(complete=True,best_epoch=int(checkpoint['epoch']),epochs_run=len(history))
    write(out/'complete.json',completion)
    if body_normalization_ablation:write(out/'status.json',dict(phase='complete',**completion))
    print('ORIGINAL_COMPLETE',stem,'macroF1',report['test']['macro_f1'],flush=True)
    del session,model,optimizer,criterion,arrays,loaders;gc.collect();torch.cuda.empty_cache()

def evaluate_improved(stem):
    dest=EXP/stem
    if (dest/'reference/evaluated_report.json').exists():return
    import onnxruntime as ort
    arrays=load_data(stem);options=ort.SessionOptions();options.intra_op_num_threads=2
    session=ort.InferenceSession(str(dest/'reference/improved.onnx'),sess_options=options,providers=['CPUExecutionProvider'])
    with np.load(BASE/'data/v4_rep_no_context'/stem/'test.npz',allow_pickle=False) as z:x=z['skeleton'].copy()
    logits=np.concatenate([session.run(None,{'skeleton':x[i:i+32]})[0] for i in range(0,len(x),32)]);p=1/(1+np.exp(-np.clip(logits,-50,50)))
    with np.load(dest/'reference/improved_predictions.npz',allow_pickle=False) as old:
        np.testing.assert_array_equal(old['targets'],arrays['test']['targets']);np.testing.assert_allclose(p,old['probabilities'],atol=1e-5,rtol=1e-4)
    c=read(dest/'reference/improved_contract.json');ts=[r['threshold'] for r in c['labels']]
    report=report_for(stem,arrays,p,ts,read(dest/'reference/improved_report.json')['best_epoch'],'improved')
    original=read(dest/'reference/improved_report.json')
    for k in ['macro_f1','micro_f1','exact_match']:assert abs(report['test'][k]-original['test'][k])<1e-10
    report['matches_saved_predictions']=True;write(dest/'reference/evaluated_report.json',report)
    print('IMPROVED_REFERENCE_VERIFIED',stem,flush=True)

def verify_protected():
    sys.path.insert(0,str(ROOT/'comparison_A_AB/squat_A_vs_V4'))
    from setup import protected_inventory
    before=read(EXP/'protected_before.json');after=protected_inventory();changed=[p for p,v in before.items() if after.get(p)!=v];added=[p for p in after if p not in before]
    result=dict(passed=not changed and not added,files_checked=len(before),changed_or_missing=changed,new_files=added)
    write(EXP/'reports/project_integrity.json',result);assert result['passed'],result

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--stage',choices=['preflight','train','report','all'],default='all');args=parser.parse_args()
    if args.stage in ['preflight','all']:
        # Refresh reserved inventory from the current exclusion function; no source writes.
        sys.path.insert(0,str(BASE/'train_pipeline'))
        from prepare_squat_v4_dataset import benchmark_inventory
        ids,by_size,manifests,files=benchmark_inventory();assert ids and files
        write(EXP/'reserved_inventory.json',dict(ids=sorted(ids),hashes=sorted(set().union(*by_size.values())),manifests=manifests))
        for stem in ORDER:snapshot(stem)
        write(EXP/'protocol.json',dict(seed=42,runs_per_original=1,order=ORDER,squat_reused=True,improved_models_retrained=False,
            only_original_training=True,normalization_original=False,train_augmentation_original=False,default_data_loader_rng=True,
            source_dataset_write_allowed=False,production_deployment_allowed=False,checkpoint_selection='validation macro AP',
            primary_metric='all-label macro F1',test_already_observed=True,epochs_max=70,patience=16))
        print('PREFLIGHT_PASSED',flush=True)
    if args.stage in ['train','all']:
        for stem in ORDER:
            assert (EXP/stem/'source_inventory.json').exists()
            prepare_data(stem);train(stem);evaluate_improved(stem)
            from summarize import build
            build(complete=False)
            verify_protected()
    if args.stage in ['report','all']:
        from summarize import build
        build(complete=True);verify_protected()
        from finalize_report import finalize
        finalize()

if __name__=='__main__':
    try:main()
    except Exception:
        status('failed',error=traceback.format_exc());raise
