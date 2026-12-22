"""Measured six-exercise summaries; never invent values for unfinished runs."""
import sys
sys.dont_write_bytecode=True
from pathlib import Path
import os,json,csv
EXP=Path(__file__).resolve().parent;ROOT=EXP.parents[1]
os.environ['MPLCONFIGDIR']=str(EXP/'cache/matplotlib')
sys.path.insert(0,str(EXP))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from run import NAMES,ORDER,read,write,sha

def build(complete=False):
    results={};pending=[]
    original=ROOT/'comparison_A_AB/squat_A_vs_V4'
    assert read(original/'runs/A/complete.json')['complete']
    results['squat']=dict(name=NAMES['squat'],original=read(original/'runs/A/test_report_squat_v4_multihead.json'),
        improved=read(original/'reference/evaluated_report.json'),original_history=read(original/'runs/A/training_history_squat_v4.json'),
        improved_history=read(original/'reference/v4_history.json'),original_config=read(original/'runs/A/run_config.json'),
        improved_config=read(original/'reference/v4_run_config.json'),data=read(original/'data/verification.json')['splits'],
        original_folder=str(original/'runs/A'),improved_folder=str(original/'reference'))
    for stem in ORDER:
        folder=EXP/stem;out=folder/'runs/original'
        if not (out/'complete.json').exists() or not (folder/'reference/evaluated_report.json').exists():pending.append(stem);continue
        assert read(out/'complete.json')['complete']
        assert read(folder/'reports/control_checks.json')['passed']
        verification=read(out/'verification.json');assert verification['passed'] and verification['pytorch_onnx_max_probability_error']<1e-5
        results[stem]=dict(name=NAMES[stem],original=read(out/f'test_report_{stem}_v4_multihead.json'),
            improved=read(folder/'reference/evaluated_report.json'),original_history=read(out/f'training_history_{stem}_v4.json'),
            improved_history=read(folder/'reference/improved_history.json'),original_config=read(out/'run_config.json'),
            improved_config=read(folder/'reference/improved_config.json'),data=read(folder/'data/verification.json')['splits'],
            original_folder=str(out),improved_folder=str(folder/'reference'))
    if complete:assert not pending,pending
    fields=['macro_f1','micro_f1','exact_match','macro_ap_present','hamming_loss']
    for stem,r in results.items():
        assert r['original']['test']['samples']==r['improved']['test']['samples']
        r['delta']={k:r['improved']['test'][k]-r['original']['test'][k] for k in fields}
        keys=list(r['original']['test']['per_label']);assert keys==list(r['improved']['test']['per_label'])
        r['label_count']=len(keys)
        for k in keys:assert r['original']['test']['per_label'][k]['support']==r['improved']['test']['per_label'][k]['support']
    write(EXP/'reports/comparison.json',dict(complete=complete,completed_exercises=list(results),pending_exercises=pending,
        primary='improved minus original; all-label macro F1',seed=42,runs_per_configuration=1,results=results))
    with (EXP/'reports/comparison.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(['exercise','variant','test_reps','best_epoch','epochs_run',*fields])
        for stem,r in results.items():
            for v in ['original','improved']:w.writerow([stem,v,r[v]['test']['samples'],r[v]['best_epoch'],len(r[v+'_history']),*[r[v]['test'][k] for k in fields]])
    lines=['# So sánh mô hình gốc và mô hình cải tiến trên sáu bài','',
      'Mô hình gốc giữ kiến trúc ST-GCN++ đa nhãn và các bước chung, tắt chuẩn hóa theo cơ thể cùng tăng cường dữ liệu. '
      'Mô hình cải tiến là cấu hình đầy đủ đang có. Cùng seed 42 và chính sách bộ nạp mặc định PyTorch. Mỗi cấu hình một lần học.','',
      '| Bài | F1 TB gốc | F1 TB cải tiến | Chênh lệch, điểm % | F1 gộp gốc | F1 gộp cải tiến | Khớp toàn bộ gốc | Khớp toàn bộ cải tiến |',
      '|---|---:|---:|---:|---:|---:|---:|---:|']
    for stem,r in results.items():
        a=r['original']['test'];b=r['improved']['test']
        lines.append(f"| {r['name']} | {a['macro_f1']*100:.2f}% | {b['macro_f1']*100:.2f}% | {r['delta']['macro_f1']*100:+.2f} | {a['micro_f1']*100:.2f}% | {b['micro_f1']*100:.2f}% | {a['exact_match']*100:.2f}% | {b['exact_match']*100:.2f}% |")
    if pending:lines+=['','Đang chờ kết quả: '+', '.join(NAMES[s] for s in pending)+'. Không điền điểm dự kiến.']
    lines+=['','## Thiết lập và giới hạn','',
      'Nâng cao gối không dùng lật trái–phải ở cấu hình cải tiến; các bài khác giữ cách tăng cường đã lưu. '
      'Cắt lượt, 64 vị trí, độ tin cậy và nhãn giữ chung. Nhãn từng lượt kế thừa từ video theo giả định giám sát yếu. '
      'Các mô hình cải tiến được tái sử dụng từ lần học đã có; không khẳng định tái lập nguyên vẹn mọi mã nguồn lịch sử. '
      'Tập kiểm tra đã được quan sát trước đó; chỉ dùng xác thực để chọn trọng số và ngưỡng.','',
      'Các bài có thể khác độ khó, số nhãn và phân bố mẫu. Không lấy trung bình gộp sáu bài để che khuất bài giảm điểm. '
      'Chưa có bằng chứng ổn định qua nhiều lần khởi tạo.','',
      '## Số vòng học','', '| Bài | Gốc: chọn / đã học | Cải tiến: chọn / đã học |','|---|---:|---:|']
    for stem,r in results.items():lines.append(f"| {r['name']} | {r['original']['best_epoch']} / {len(r['original_history'])} | {r['improved']['best_epoch']} / {len(r['improved_history'])} |")
    plt.rcParams.update({'font.family':'DejaVu Sans','axes.spines.top':False,'axes.spines.right':False})
    fig,axes=plt.subplots(1,3,figsize=(16,5));x=np.arange(len(results));names=[r['name'] for r in results.values()]
    for ax,key,title in zip(axes,['macro_f1','micro_f1','exact_match'],['F1 trung bình nhãn','F1 gộp','Khớp toàn bộ']):
        for offset,v,label,color in [(-.18,'original','Mô hình gốc','#527d9a'),(.18,'improved','Mô hình cải tiến','#539578')]:
            vals=[r[v]['test'][key]*100 for r in results.values()];ax.bar(x+offset,vals,width=.34,label=label,color=color)
        ax.set(title=title,xticks=x,xticklabels=names,ylim=(0,100),ylabel='Điểm (%)');ax.tick_params(axis='x',labelrotation=35)
        for label in ax.get_xticklabels():label.set_ha('right')
        ax.legend(fontsize=8)
    fig.tight_layout();fig.savefig(EXP/'reports/six_metrics.png',dpi=220,bbox_inches='tight');plt.close(fig)
    lines+=['','![So sánh kết quả các bài đã hoàn tất](six_metrics.png)','']
    for stem,r in results.items():
        folder=EXP/'reports'/stem;folder.mkdir(exist_ok=True)
        fig,axes=plt.subplots(1,2,figsize=(12,4))
        for v,color,label in [('original','#527d9a','Mô hình gốc'),('improved','#539578','Mô hình cải tiến')]:
            h=r[v+'_history'];xx=[a['epoch'] for a in h]
            axes[0].plot(xx,[a['train_loss'] for a in h],color=color,label=label+' học')
            axes[0].plot(xx,[a['validation_loss'] for a in h],color=color,ls='--',label=label+' xác thực')
            axes[1].plot(xx,[a['validation_macro_ap'] for a in h],color=color,label=label)
        axes[0].set(title=r['name']+' — loss (sai số)',xlabel='Vòng học');axes[1].set(title='AP xác thực',xlabel='Vòng học')
        for ax in axes:ax.legend(fontsize=8);ax.grid(alpha=.15)
        fig.tight_layout();fig.savefig(folder/'learning.png',dpi=220,bbox_inches='tight');plt.close(fig)
        with (folder/'per_label.csv').open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.writer(f);w.writerow(['label','raw_label','support','original_f1','improved_f1','delta_pp'])
            for key,a in r['original']['test']['per_label'].items():
                b=r['improved']['test']['per_label'][key];w.writerow([a['name_vi'],a['raw_label'],a['support'],a['f1'],b['f1'],100*(b['f1']-a['f1'])])
    (EXP/'reports/BAO_CAO_SO_SANH_SAU_BAI.md').write_text('\n'.join(lines),encoding='utf-8')
    print('SUMMARY_UPDATED',list(results),'pending',pending,flush=True)
    return results

if __name__=='__main__':build(complete=all((EXP/s/'reference/evaluated_report.json').exists() for s in ORDER))
