"""Three-exercise rep training pipeline. No writes to original Dataset."""
import argparse
import hashlib
import importlib
import json
import os
from pathlib import Path
import random
import sys
import time
import traceback

import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset
from sklearn.metrics import average_precision_score, f1_score, precision_recall_fscore_support

ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'stgcn_squat_project'
APP=ROOT/'smart_gym_test_rtmpose_v4'
DATA=BASE/'data/v4_rep_no_context';OUTPUT=BASE/'outputs/v4/rep_no_context';MODELS=BASE/'models/v4/rep_no_context'
sys.path[:0]=[str(BASE),str(APP),str(Path(__file__).parent)]
from scipy_rep_cutter import cut_reps,VERSION as CUT_VERSION,CONFIGS
from rep_skeleton import prepare_skeleton,VERSION as PREP_VERSION
from squat_schema import sha256,video_id,write_json
from prepare_squat_v4_dataset import benchmark_inventory
from stgcnpp_isolated.squat_no_context_model import SquatNoContextRecognizer
from train_squat_v4_multihead import thresholds_from_validation

EX={'squat':('squat','pose_cache'),'pushup':('push_up','pose_cache_pushup'),'jumpjack':('jump_jack','pose_cache_jumpjack')}
EX.update({'crunch':('situp','pose_cache_crunch'),'highknees':('high_knees','pose_cache_highknees'),
           'buttkickers':('butt_kickers','pose_cache_buttkickers')})


def status(phase,**kw):write_json(OUTPUT/'status.json',dict(phase=phase,complete=phase=='complete',**kw))


def score(y,p,thresholds,labels,raw_labels):
    pred=p>=np.asarray(thresholds)
    pp,rr,ff,ss=precision_recall_fscore_support(y,pred,average=None,zero_division=0)
    return dict(samples=len(y),micro_f1=float(f1_score(y,pred,average='micro',zero_division=0)),
                macro_f1=float(ff.mean()),exact_match=float(np.all(y==pred,axis=1).mean()),
                hamming_loss=float(np.mean(y!=pred)),per_label={row[0]:dict(raw_label=raw_labels[i],name_vi=row[2],
                precision=float(pp[i]),recall=float(rr[i]),f1=float(ff[i]),support=int(ss[i]),threshold=float(thresholds[i])) for i,row in enumerate(labels)})


def prepare(stem):
    exercise,cache=EX[stem];dest=DATA/stem;dest.mkdir(parents=True,exist_ok=True)
    old=BASE/'data/v4';mp=old/f'manifest_{stem}_v4.json'
    manifest=json.loads(mp.read_text(encoding='utf-8'));schema=importlib.import_module(stem+'_schema')
    annotation=BASE/'Dataset/Qualcom dataset/fine_grained_labels.json'
    assert sha256(annotation)==manifest['annotation_sha256']
    ids,by_size,_,files=benchmark_inventory();forbidden=set().union(*by_size.values())
    assert ids and files
    records={r['video']:r for r in manifest['records']};all_rows=[];exclusions=[];arrays={}
    split_sets={};split_hashes={};sampling_stats=[]
    for split,names in manifest['splits'].items():
        xs=[];ys=[];weights=[];parents=[];kept=[];hashes=set();parent_targets=[];all_parents=[]
        for i,name in enumerate(names):
            r=records[name]
            if video_id(name) in ids or r['sha256'] in forbidden:
                exclusions.append(dict(video=name,split=split,reason='reserved_manual_or_benchmark'));continue
            assert sha256(Path(r['path']))==r['sha256']
            hashes.add(r['sha256']);all_parents.append(name);parent_targets.append(r['target'])
            cp=old/cache/(name+'.npz')
            with np.load(cp,allow_pickle=False) as c:
                assert str(c['fingerprint']).split(':')[0]==r['sha256']
                raw=c['raw'].copy();times=c['sample_times'].copy()
            # Reuse raw RTMPose coordinates and actual timestamps only; never
            # read cached context vectors or normalized classifier tensors.
            unique=np.r_[True,np.diff(times)>0];raw=raw[unique];times=times[unique]
            sample_hz=24 if stem in ('highknees','buttkickers') else 12
            grid=np.arange(times[0],times[-1]+1e-6,1/sample_hz)
            take=np.unique(np.clip(np.searchsorted(times,grid),0,len(times)-1))
            raw=raw[take];times=times[take]
            events,_=cut_reps(raw,times,exercise)
            local=[]
            for e in events:
                mask=(times>=e['start'])&(times<=e['end'])
                if mask.sum()<3:continue
                x,q=prepare_skeleton(raw[mask]);local.append((x,e,int(mask.sum()),q))
            row=dict(video=name,sha256=r['sha256'],split=split,target=r['target'],raw_labels=r['raw_labels'],
                     rep_count=len(local),label_source='parent_video',supervision='weak',
                     source_cache=str(cp),sampled_pose_count=len(raw),events=[])
            if not local:row['no_rep_reason']='no_confirmed_complete_cycle';kept.append(name)
            for j,(x,e,n,q) in enumerate(local):
                xs.append(x);ys.append(r['target']);parents.append(name);weights.append(1/len(local))
                row['events'].append(dict(e,raw_pose_count=n,quality=q,rep_index=j))
                sampling_stats.append(n)
            if local:kept.append(name)
            all_rows.append(row)
            if i%500==0:print('PREPARE',stem,split,i,len(names),'reps',len(xs),flush=True)
        if not xs:raise RuntimeError(f'No rep samples for {stem}/{split}')
        arrays[split]=(np.asarray(xs,np.float32),np.asarray(ys,np.float32),np.asarray(weights,np.float32),np.asarray(parents))
        np.savez_compressed(dest/(split+'.npz'),skeleton=arrays[split][0],targets=arrays[split][1],
                            sample_weights=arrays[split][2],parent_videos=arrays[split][3],
                            all_parent_videos=np.asarray(all_parents),all_parent_targets=np.asarray(parent_targets,np.float32))
        split_sets[split]=set(all_parents);split_hashes[split]=hashes
    for a,b in [('train','validation'),('train','test'),('validation','test')]:
        assert not split_sets[a]&split_sets[b] and not split_hashes[a]&split_hashes[b]
    report=dict(exercise=exercise,stem=stem,annotation_sha256=sha256(annotation),
        cut_version=CUT_VERSION,preprocess_version=PREP_VERSION,frames=64,requires_context=False,
        label_policy='All parent-video labels inherited by each rep; weak supervision.',
        sampling=f'Raw timestamped caches reused; approx {sample_hz}Hz selected, no context/tensor reuse.',
        splits={s:dict(videos=len(split_sets[s]),reps=len(arrays[s][1]),
                       videos_without_reps=sum(r['rep_count']==0 and r['split']==s for r in all_rows)) for s in arrays},
        rep_pose_count_quantiles=np.quantile(sampling_stats,[0,.1,.5,.9,1]).tolist(),
        excluded_reserved_videos=exclusions,reserved_overlap_after_filter=0,records=all_rows)
    write_json(dest/'manifest.json',report)
    print('DATA_READY',stem,json.dumps(report['splits']),flush=True)


def train(stem, export_only=False):
    out=OUTPUT/stem;model_dir=MODELS/stem
    out.mkdir(parents=True,exist_ok=True);model_dir.mkdir(parents=True,exist_ok=True)
    schema=importlib.import_module(stem+'_schema');labels=schema.LABELS;raw_labels=schema.RAW_LABELS
    random.seed(42);np.random.seed(42);torch.manual_seed(42);torch.cuda.manual_seed_all(42)
    torch.set_num_threads(2);torch.backends.cudnn.deterministic=True;torch.backends.cudnn.benchmark=False
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    if device.type!='cuda':raise RuntimeError('GPU expected for this authorized run')
    arrays={};loaders={}
    for split in ['train','validation','test']:
        with np.load(DATA/stem/(split+'.npz'),allow_pickle=False) as d:
            arrays[split]={key:d[key].copy() for key in d.files}
        a=arrays[split]
        loaders[split]=DataLoader(TensorDataset(torch.from_numpy(a['skeleton']),torch.from_numpy(a['targets']),torch.from_numpy(a['sample_weights'])),batch_size=32,shuffle=split=='train',num_workers=0,pin_memory=True)
    manifest=json.loads((DATA/stem/'manifest.json').read_text(encoding='utf-8'))
    y=arrays['train']['targets'];sw=arrays['train']['sample_weights'];weighted_counts=(y*sw[:,None]).sum(0)
    pos=np.clip(np.sqrt(np.maximum(sw.sum()-weighted_counts,0)/np.maximum(weighted_counts,1)),.75,8).astype(np.float32)
    config=dict(architecture='ST-GCN++ skeleton-only multi-label',input_shape=['batch',3,64,17],seed=42,
                epochs_max=70,patience=16,batch_size=32,lr=.001,weight_decay=.0002,dropout=.35,
                optimizer='AdamW',scheduler='CosineAnnealingLR eta_min=.00002',loss='weighted BCEWithLogitsLoss',
                sample_weights='inverse reps per parent video; batch-normalized',
                positive_weights='sqrt train weighted negative/positive ratio clipped .75..8',
                label_policy=manifest['label_policy'],cut_version=CUT_VERSION,preprocess_version=PREP_VERSION,
                noise_sigma=.008,mirror=not any('left' in r or 'right' in r for r in raw_labels),
                manifest_sha256=sha256(DATA/stem/'manifest.json'),
                source_hashes={p.name:sha256(p) for p in [Path(__file__),APP/'scipy_rep_cutter.py',APP/'rep_skeleton.py',BASE/'stgcnpp_isolated/squat_no_context_model.py']})
    if not export_only:write_json(out/'run_config.json',config)
    write_json(out/f'class_weights_{stem}_v4.json',dict(source='train_only',weights=pos.tolist()))
    model=SquatNoContextRecognizer(len(labels)).to(device)
    assert not any('context' in k for k in model.state_dict())
    criterion=nn.BCEWithLogitsLoss(pos_weight=torch.tensor(pos,device=device),reduction='none')
    optimizer=torch.optim.AdamW(model.parameters(),lr=.001,weight_decay=.0002)
    scheduler=torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,T_max=70,eta_min=.00002)
    scaler=torch.amp.GradScaler('cuda');started=time.time();history=[];best=-1;stale=0
    pth=model_dir/f'best_stgcnpp_{stem}_v4_multihead.pth'
    def evaluate(split):
        model.eval();ps=[];ys=[];ls=[]
        with torch.inference_mode():
            for x,y,w in loaders[split]:
                z=model(x.to(device));ps.append(torch.sigmoid(z).cpu().numpy());ys.append(y.numpy())
                ls.append(float(criterion(z,y.to(device)).mean().item()))
        return np.concatenate(ys),np.concatenate(ps),float(np.mean(ls))
    if export_only:history=json.loads((out/f'training_history_{stem}_v4.json').read_text(encoding='utf-8'))
    for epoch in ([] if export_only else range(1,71)):
        model.train();loss_sum=0.;n=0
        for x,y,w in loaders['train']:
            x=x.to(device);y=y.to(device);w=w.to(device)
            if config['mirror']:
                flip=torch.rand(len(x),device=device)<.5
                mirrored=x[flip].clone()[:,:,:,[0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15]]
                mirrored[:,0]*=-1;x[flip]=mirrored
            x[:,:2]+=torch.randn_like(x[:,:2])*.008*(x[:,2:3]>=.2)
            optimizer.zero_grad(set_to_none=True)
            with torch.autocast(device_type='cuda'):
                z=model(x);sample_loss=criterion(z,y).mean(1);loss=(sample_loss*w).sum()/w.sum()
            scaler.scale(loss).backward();scaler.unscale_(optimizer);nn.utils.clip_grad_norm_(model.parameters(),5.)
            scaler.step(optimizer);scaler.update();loss_sum+=loss.item()*len(x);n+=len(x)
        scheduler.step();vy,vp,vl=evaluate('validation');supported=vy.sum(0)>0
        ap=float(average_precision_score(vy[:,supported],vp[:,supported],average='macro'))
        row=dict(epoch=epoch,train_loss=loss_sum/n,validation_loss=vl,validation_macro_ap=ap,
                 validation_macro_f1_at_05=float(f1_score(vy,vp>=.5,average='macro',zero_division=0)),elapsed_seconds=time.time()-started)
        history.append(row);write_json(out/f'training_history_{stem}_v4.json',history)
        if ap>best+1e-5:
            best=ap;stale=0;torch.save(dict(model_state_dict=model.state_dict(),epoch=epoch,config=config),pth)
        else:stale+=1
        status('training',exercise=stem,epoch=epoch,best_epoch=max(history,key=lambda r:r['validation_macro_ap'])['epoch'],elapsed_seconds=time.time()-started)
        print('EPOCH',stem,epoch,'loss',round(loss_sum/n,4),'valAP',round(ap,4),'stale',stale,flush=True)
        if stale>=16:break
    checkpoint=torch.load(pth,map_location='cpu',weights_only=False)
    model=model.cpu();device=torch.device('cpu');model.load_state_dict(checkpoint['model_state_dict']);model.eval()
    # Evaluation closure uses current device; loss tensor must also move to CPU.
    criterion=nn.BCEWithLogitsLoss(pos_weight=torch.tensor(pos),reduction='none')
    onnx_path=model_dir/f'best_stgcnpp_{stem}_v4_multihead.onnx'
    torch.onnx.export(model,torch.zeros(2,3,64,17),str(onnx_path),opset_version=14,
        input_names=['skeleton'],output_names=['label_logits'],dynamic_axes={'skeleton':{0:'batch'},'label_logits':{0:'batch'}})
    import onnxruntime as ort
    opts=ort.SessionOptions();opts.intra_op_num_threads=2
    session=ort.InferenceSession(str(onnx_path),sess_options=opts,providers=['CPUExecutionProvider'])
    def predict(split):
        a=arrays[split];values=[]
        for i in range(0,len(a['targets']),32):values.append(session.run(None,{'skeleton':a['skeleton'][i:i+32]})[0])
        return 1/(1+np.exp(-np.clip(np.concatenate(values),-50,50)))
    vy,vpt,_=evaluate('validation');ty,tpt,_=evaluate('test');vp=predict('validation');tp=predict('test')
    np.testing.assert_allclose(tp,tpt,atol=1e-5,rtol=1e-4)
    thresholds=thresholds_from_validation(vy,vp)
    for i in range(len(labels)):
        if weighted_counts[i]==0:thresholds[i]=1.01
    rep_metrics=score(ty,tp,thresholds,labels,raw_labels)
    # Keep EVERY parent test video in an additional aggregate assessment, even
    # when its cutter emitted no reps. No-prediction videos have zero scores.
    a=arrays['test'];pv=[]
    for name in a['all_parent_videos']:
        mask=a['parent_videos']==name
        pv.append(tp[mask].max(0) if mask.any() else np.zeros(len(labels)))
    report=dict(schema_version=schema.SCHEMA_VERSION+'-rep-no-context-v1',best_epoch=int(checkpoint['epoch']),
                architecture='skeleton_only',threshold_source='validation_only',target_semantics=manifest['label_policy'],
                split_counts={s:arrays[s]['targets'].sum(0).astype(int).tolist() for s in arrays},
                validation=score(vy,vp,thresholds,labels,raw_labels),test=rep_metrics,
                parent_video_test=score(a['all_parent_targets'],np.asarray(pv),thresholds,labels,raw_labels),
                coverage=manifest['splits'],cpu_onnx_probability_max_error=float(np.abs(tp-tpt).max()),
                warning='Rep targets are inherited clip labels, not independently verified per-rep form labels.')
    contract=json.loads((BASE/'data/v4'/f'{stem}_v4_contract.json').read_text(encoding='utf-8'))
    contract.update(schema_version=report['schema_version'],base_schema_version=schema.SCHEMA_VERSION,
                    context_size=0,requires_context=False,input_names=['skeleton'],frames=64,
                    input_scope='rep',cut_version=CUT_VERSION,preprocess_version=PREP_VERSION,
                    onnx_sha256=sha256(onnx_path),label_supervision='parent_video_weak',best_epoch=report['best_epoch'])
    for i,label in enumerate(contract['labels']):
        label.update(threshold=thresholds[i],train_positive_samples=int(arrays['train']['targets'][:,i].sum()),
                     validation_positive_samples=int(vy[:,i].sum()),calibrated=bool(weighted_counts[i]>0 and vy[:,i].sum()>0),
                     rep_supported=True,window_supported=False,weak_rep_label=True)
    write_json(model_dir/f'{stem}_v4_contract.json',contract)
    write_json(out/f'test_report_{stem}_v4_multihead.json',report)
    np.savez_compressed(out/f'test_predictions_{stem}_v4.npz',targets=ty,probabilities=tp,thresholds=thresholds,parent_videos=a['parent_videos'])
    from export_qualcomm_v4_figures import export
    export(stem,source_dir=out,contract_file=model_dir/f'{stem}_v4_contract.json')
    write_json(out/'complete.json',dict(complete=True,test=rep_metrics,best_epoch=report['best_epoch'],deployed=False))
    print('MODEL_COMPLETE',stem,json.dumps(rep_metrics),flush=True)


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--stage',choices=['prepare','train','all'],default='all')
    parser.add_argument('--resume',action='store_true')
    parser.add_argument('--exercises',nargs='+',choices=list(EX),default=['squat','pushup','jumpjack'])
    args=parser.parse_args();OUTPUT.mkdir(parents=True,exist_ok=True);DATA.mkdir(parents=True,exist_ok=True)
    for stem in args.exercises:
        if args.resume and (OUTPUT/stem/'complete.json').exists():
            if json.loads((OUTPUT/stem/'complete.json').read_text(encoding='utf-8')).get('complete'):continue
        prepared=(DATA/stem/'manifest.json').exists()
        if args.stage in ('all','prepare') and not (args.resume and prepared):prepare(stem)
        if args.stage in ('all','train'):
            history_path=OUTPUT/stem/f'training_history_{stem}_v4.json'
            reuse=False
            if args.resume and history_path.exists():
                history=json.loads(history_path.read_text(encoding='utf-8'))
                best_epoch=max(history,key=lambda r:r['validation_macro_ap'])['epoch']
                if history[-1]['epoch']>=70 or history[-1]['epoch']-best_epoch>=16:reuse=True
                else:raise RuntimeError('Partial training history; refusing to silently restart this run')
            train(stem,export_only=reuse)
    status('complete',exercises=args.exercises,deployed=False)


if __name__=='__main__':
    try:main()
    except Exception:
        status('failed',error=traceback.format_exc());raise
