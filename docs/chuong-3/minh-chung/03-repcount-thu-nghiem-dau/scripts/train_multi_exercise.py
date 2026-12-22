"""
KỊCH BẢN HUẤN LUYỆN ĐA ĐỘNG TÁC (MULTI-EXERCISE TRAINING SCRIPT)
Huấn luyện mô hình ST-GCN++ trên GPU RTX 3080 cho từng bài tập cụ thể.
Tự động áp dụng Class Weights, lưu weights vào ai_squat_deploy và xuất biểu đồ kết quả.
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
import numpy as np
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

EXERCISE_CLASSES = {
    'push_up': ['CORRECT', 'HIP_SAGGING', 'ELBOW_FLARING', 'SHALLOW_DEPTH'],
    'pull_up': ['CORRECT', 'KIPPING_SWINGING', 'SHALLOW_PULL', 'INCOMPLETE_EXTENSION'],
    'bench_pressing': ['CORRECT', 'ASYMMETRIC_BAR', 'ELBOW_OVERFLARE', 'SHALLOW_PRESS'],
    'situp': ['CORRECT', 'NECK_PULLING', 'SHALLOW_CRUNCH', 'LOWER_BACK_ARCH'],
    'jump_jack': ['CORRECT', 'ARMS_INCOMPLETE', 'LEGS_TOO_NARROW', 'ASYMMETRIC_JUMP'],
    'squat': ['CORRECT', 'BACK_ROUNDING', 'KNEE_VALGUS', 'SHALLOW_DEPTH']
}


def train_single_exercise(exercise_key: str, epochs: int = 50):
    classes = EXERCISE_CLASSES.get(exercise_key, ['C0', 'C1', 'C2', 'C3'])
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

    print("\n" + "=" * 75)
    print(f"   HUẤN LUYỆN MÔ HÌNH ST-GCN++ CHO BÀI TẬP: {exercise_key.upper()}")
    print("=" * 75)
    print(f">>> Thiết bị: {device} ({torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'})")

    data_dir = os.path.join(BASE_DIR, 'data')
    deploy_weights_dir = os.path.join(BASE_DIR, 'ai_squat_deploy', 'weights')
    models_dir = os.path.join(BASE_DIR, 'models')
    outputs_dir = os.path.join(BASE_DIR, 'outputs')
    os.makedirs(deploy_weights_dir, exist_ok=True)
    os.makedirs(models_dir, exist_ok=True)
    os.makedirs(outputs_dir, exist_ok=True)

    data_path = os.path.join(data_dir, f'data_{exercise_key}.npy')
    label_path = os.path.join(data_dir, f'label_{exercise_key}.pkl')

    if not os.path.exists(data_path) or not os.path.exists(label_path):
        raise FileNotFoundError(f"Chưa tìm thấy dữ liệu: {data_path} hoặc {label_path}. Hãy chạy trích xuất trước!")

    train_loader, val_loader, test_loader, (X_test, y_test) = get_dataloaders(
        data_path, label_path, batch_size=16, random_state=42
    )

    model = STGCNPlusRecognizer(num_classes=4).to(device)
    num_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f">>> Mô hình ST-GCN++: {num_params:,} tham số (~{num_params * 4 / (1024*1024):.2f} MB)")

    # Class weights
    labels_train = train_loader.dataset.labels.numpy()
    class_counts = np.bincount(labels_train, minlength=4)
    total_samples = len(labels_train)
    class_weights = total_samples / (4.0 * np.maximum(class_counts, 1))
    class_weights_tensor = torch.tensor(class_weights, dtype=torch.float32).to(device)
    print(f">>> Trọng số phạt các lớp (Class Weights): {class_weights.round(2).tolist()}")

    criterion = nn.CrossEntropyLoss(weight=class_weights_tensor)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=1e-5)

    history = {'train_loss': [], 'val_loss': [], 'train_acc': [], 'val_acc': []}
    best_val_acc = 0.0
    best_model_deploy_path = os.path.join(deploy_weights_dir, f'best_stgcnpp_{exercise_key}.pth')
    best_model_root_path = os.path.join(models_dir, f'best_stgcnpp_{exercise_key}.pth')

    print(f"\n>>> BẮT ĐẦU HUẤN LUYỆN ({epochs} EPOCHS):")
    start_time = time.time()

    for epoch in range(1, epochs + 1):
        # Train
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

        # Validation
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
            torch.save(model.state_dict(), best_model_deploy_path)
            torch.save(model.state_dict(), best_model_root_path)

        if epoch % 10 == 0 or epoch == 1 or epoch == epochs:
            print(f"Epoch [{epoch:02d}/{epochs}] | Train Loss: {epoch_train_loss:.4f}, Acc: {epoch_train_acc*100:5.1f}% | "
                  f"Val Loss: {epoch_val_loss:.4f}, Acc: {epoch_val_acc*100:5.1f}%")

    total_time = time.time() - start_time
    print(f"\n[DONE] Hoàn tất huấn luyện trong {total_time:.1f}s | Val Acc cao nhất: {best_val_acc*100:.2f}%")
    print(f">>> Đã lưu mô hình tốt nhất vào: {best_model_deploy_path}")

    # Đánh giá trên Test Set
    model.load_state_dict(torch.load(best_model_deploy_path, weights_only=True))
    model.eval()
    y_preds, y_trues = [], []
    with torch.no_grad():
        for x_b, y_b in test_loader:
            x_b = x_b.to(device)
            preds = model(x_b).argmax(dim=1).cpu().numpy()
            y_preds.extend(preds)
            y_trues.extend(y_b.numpy())

    overall_acc = accuracy_score(y_trues, y_preds)
    print(f"\n>>> ĐỘ CHÍNH XÁC TEST SET: {overall_acc*100:.2f}%\n")
    print(classification_report(y_trues, y_preds, target_names=classes, digits=4))

    # Lưu biểu đồ Loss Curve
    loss_curve_path = os.path.join(outputs_dir, f'loss_curve_{exercise_key}.png')
    plt.figure(figsize=(12, 5))
    plt.subplot(1, 2, 1)
    plt.plot(history['train_loss'], label='Train Loss', lw=2)
    plt.plot(history['val_loss'], label='Val Loss', lw=2, linestyle='--')
    plt.title(f'{exercise_key.upper()} Loss')
    plt.grid(True, alpha=0.3); plt.legend()

    plt.subplot(1, 2, 2)
    plt.plot(history['train_acc'], label='Train Acc', lw=2, color='green')
    plt.plot(history['val_acc'], label='Val Acc', lw=2, color='red', linestyle='--')
    plt.title(f'{exercise_key.upper()} Accuracy')
    plt.grid(True, alpha=0.3); plt.legend()

    plt.tight_layout()
    plt.savefig(loss_curve_path, dpi=300)
    plt.close()

    # Lưu Ma trận nhầm lẫn
    cm_path = os.path.join(outputs_dir, f'confusion_matrix_{exercise_key}.png')
    cm = confusion_matrix(y_trues, y_preds)
    plt.figure(figsize=(7, 6))
    sns.heatmap(cm, annot=True, fmt='d', cmap='Blues',
                xticklabels=classes, yticklabels=classes, cbar=False,
                annot_kws={"size": 13, "weight": "bold"})
    plt.title(f'Confusion Matrix - {exercise_key.upper()}', fontsize=12, fontweight='bold', pad=12)
    plt.xlabel('Dự đoán'); plt.ylabel('Thực tế')
    plt.tight_layout()
    plt.savefig(cm_path, dpi=300)
    plt.close()
    print(f"[SAVED] Biểu đồ đã lưu vào: {loss_curve_path} & {cm_path}")


if __name__ == '__main__':
    target = 'push_up'
    if len(sys.argv) > 1:
        target = sys.argv[1]
    train_single_exercise(target)
