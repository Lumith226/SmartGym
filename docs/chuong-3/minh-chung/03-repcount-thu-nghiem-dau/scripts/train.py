"""
Kịch bản huấn luyện mô hình ST-GCN++ TRÍCH XUẤT TỪ MMACTION2 trên GPU RTX 3080.
Bao gồm:
- Tải dữ liệu và phân chia Train/Val/Test (70/15/15).
- Tối ưu hóa mô hình với AdamW và Cosine Annealing trong 60 Epochs.
- Lưu mô hình tốt nhất vào thư mục models/best_stgcnpp.pth.
- Đánh giá trên tập kiểm thử (Test Set).
- Xuất biểu đồ Loss Curve và Ma trận nhầm lẫn (Confusion Matrix) vào outputs/.
"""

import os
import sys
import time

if sys.platform == 'win32' and hasattr(sys.stdout, 'buffer'):
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

import torch
import torch.nn as nn
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_DIR = os.path.dirname(CURRENT_DIR)
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from dataset import get_dataloaders
from stgcnpp_isolated.model import STGCNPlusRecognizer

CLASSES = ['CORRECT', 'BACK_ROUNDING', 'KNEE_VALGUS', 'SHALLOW_DEPTH']


def train_stgcnpp():
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print("=" * 70)
    print("   HUẤN LUYỆN MÔ HÌNH ST-GCN++ (TRÍCH XUẤT NGUYÊN BẢN TỪ MMACTION2)")
    print("=" * 70)
    print(f">>> Thiết bị phần cứng: {device}")
    if torch.cuda.is_available():
        print(f"    GPU: {torch.cuda.get_device_name(0)}")
        print(f"    VRAM khả dụng: {torch.cuda.get_device_properties(0).total_memory / (1024**3):.2f} GB")

    data_dir = os.path.join(BASE_DIR, 'data')
    models_dir = os.path.join(BASE_DIR, 'models')
    outputs_dir = os.path.join(BASE_DIR, 'outputs')
    os.makedirs(models_dir, exist_ok=True)
    os.makedirs(outputs_dir, exist_ok=True)

    data_path = os.path.join(data_dir, 'data_joint.npy')
    label_path = os.path.join(data_dir, 'label.pkl')

    train_loader, val_loader, test_loader, (X_test, y_test) = get_dataloaders(
        data_path, label_path, batch_size=16, random_state=42
    )

    # Khởi tạo mô hình ST-GCN++ nguyên bản trích xuất từ MMAction2
    model = STGCNPlusRecognizer(num_classes=4).to(device)
    num_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f">>> Mô hình ST-GCN++ Recognizer: {num_params:,} tham số (~{num_params * 4 / (1024*1024):.2f} MB)")

    # Tính trọng số phạt các lớp để xử lý mất cân bằng mẫu (Class Imbalance)
    import numpy as np
    labels_train = train_loader.dataset.labels.numpy()
    class_counts = np.bincount(labels_train, minlength=4)
    total_samples = len(labels_train)
    class_weights = total_samples / (4.0 * np.maximum(class_counts, 1))
    class_weights_tensor = torch.tensor(class_weights, dtype=torch.float32).to(device)
    print(f">>> Trọng số phạt các lớp (Class Weights): {class_weights.round(2).tolist()}")

    criterion = nn.CrossEntropyLoss(weight=class_weights_tensor)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)
    EPOCHS = 60
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=EPOCHS, eta_min=1e-5)

    history = {'train_loss': [], 'val_loss': [], 'train_acc': [], 'val_acc': []}
    best_val_acc = 0.0
    best_model_path = os.path.join(models_dir, 'best_stgcnpp.pth')

    print("\n>>> BẮT ĐẦU VÒNG LẶP HUẤN LUYỆN (60 EPOCHS):")
    start_train_time = time.time()

    for epoch in range(1, EPOCHS + 1):
        # Pha Train
        model.train()
        train_loss, train_correct, train_total = 0.0, 0, 0
        for x_b, y_b in train_loader:
            x_b, y_b = x_b.to(device), y_b.to(device)
            optimizer.zero_grad()
            logits = model(x_b)
            loss = criterion(logits, y_b)
            loss.backward()
            optimizer.step()

            train_loss += loss.item() * len(y_b)
            train_correct += (logits.argmax(dim=1) == y_b).sum().item()
            train_total += len(y_b)

        scheduler.step()
        epoch_train_loss = train_loss / train_total
        epoch_train_acc = train_correct / train_total

        # Pha Validation
        model.eval()
        val_loss, val_correct, val_total = 0.0, 0, 0
        with torch.no_grad():
            for x_b, y_b in val_loader:
                x_b, y_b = x_b.to(device), y_b.to(device)
                logits = model(x_b)
                loss = criterion(logits, y_b)
                val_loss += loss.item() * len(y_b)
                val_correct += (logits.argmax(dim=1) == y_b).sum().item()
                val_total += len(y_b)

        epoch_val_loss = val_loss / val_total
        epoch_val_acc = val_correct / val_total

        history['train_loss'].append(epoch_train_loss)
        history['val_loss'].append(epoch_val_loss)
        history['train_acc'].append(epoch_train_acc)
        history['val_acc'].append(epoch_val_acc)

        if epoch_val_acc > best_val_acc:
            best_val_acc = epoch_val_acc
            torch.save(model.state_dict(), best_model_path)

        if epoch % 10 == 0 or epoch == 1 or epoch == EPOCHS:
            print(f"Epoch [{epoch:02d}/{EPOCHS}] | Train Loss: {epoch_train_loss:.4f}, Acc: {epoch_train_acc*100:5.1f}% | "
                  f"Val Loss: {epoch_val_loss:.4f}, Acc: {epoch_val_acc*100:5.1f}%")

    total_time = time.time() - start_train_time
    print(f"\n[DONE] Huấn luyện hoàn tất trong: {total_time:.2f} giây!")
    print(f">>> Trọng số tốt nhất được lưu tại: {best_model_path}")
    print(f">>> Độ chính xác Validation cao nhất: {best_val_acc * 100:.2f}%\n")

    # Đánh giá trên tập Kiểm thử
    print("=" * 70)
    print("   ĐÁNH GIÁ THỰC NGHIỆM TRÊN TẬP KIỂM THỬ ĐỘC LẬP (TEST SET)")
    print("=" * 70)
    model.load_state_dict(torch.load(best_model_path, weights_only=True))
    model.eval()

    y_preds, y_trues = [], []
    with torch.no_grad():
        for x_b, y_b in test_loader:
            x_b = x_b.to(device)
            preds = model(x_b).argmax(dim=1).cpu().numpy()
            y_preds.extend(preds)
            y_trues.extend(y_b.numpy())

    overall_acc = accuracy_score(y_trues, y_preds)
    print(f">>> ĐỘ CHÍNH XÁC TỔNG THỂ (OVERALL ACCURACY): {overall_acc * 100:.2f}%\n")
    print(classification_report(y_trues, y_preds, target_names=CLASSES, digits=4))

    # Vẽ và lưu biểu đồ
    loss_curve_path = os.path.join(outputs_dir, 'loss_curve.png')
    plt.figure(figsize=(12, 5))
    plt.subplot(1, 2, 1)
    plt.plot(history['train_loss'], label='Train Loss', color='#1f77b4', lw=2)
    plt.plot(history['val_loss'], label='Val Loss', color='#ff7f0e', lw=2, linestyle='--')
    plt.title('ST-GCN++ Training & Validation Loss', fontsize=12, fontweight='bold')
    plt.xlabel('Epochs')
    plt.ylabel('CrossEntropy Loss')
    plt.grid(True, alpha=0.3)
    plt.legend()

    plt.subplot(1, 2, 2)
    plt.plot(history['train_acc'], label='Train Acc', color='#2ca02c', lw=2)
    plt.plot(history['val_acc'], label='Val Acc', color='#d62728', lw=2, linestyle='--')
    plt.title('ST-GCN++ Training & Validation Accuracy', fontsize=12, fontweight='bold')
    plt.xlabel('Epochs')
    plt.ylabel('Accuracy')
    plt.grid(True, alpha=0.3)
    plt.legend()

    plt.tight_layout()
    plt.savefig(loss_curve_path, dpi=300)
    plt.close()

    cm_path = os.path.join(outputs_dir, 'confusion_matrix.png')
    cm = confusion_matrix(y_trues, y_preds)
    plt.figure(figsize=(7, 6))
    sns.heatmap(cm, annot=True, fmt='d', cmap='Blues',
                xticklabels=CLASSES, yticklabels=CLASSES, cbar=False,
                annot_kws={"size": 14, "weight": "bold"})
    plt.title('Ma Trận Nhầm Lẫn (Confusion Matrix) - ST-GCN++', fontsize=13, fontweight='bold', pad=15)
    plt.xlabel('Dự đoán (Predicted Class)', fontsize=11, fontweight='bold')
    plt.ylabel('Thực tế (Ground Truth)', fontsize=11, fontweight='bold')
    plt.tight_layout()
    plt.savefig(cm_path, dpi=300)
    plt.close()
    print(f"[SAVED] Đã lưu biểu đồ Loss Curve và Ma trận nhầm lẫn vào: {outputs_dir}")


if __name__ == "__main__":
    train_stgcnpp()
