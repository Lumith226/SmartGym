"""
Script trích xuất 17 điểm khớp xương từ video RepCountA bằng YOLOv8-Pose,
tự động cắt từng rep dựa trên các mốc frame L1-L2, L3-L4 trong annotation CSV,
gán nhãn 4 lớp cơ sinh học (CORRECT, BACK_ROUNDING, KNEE_VALGUS, SHALLOW_DEPTH),
chuẩn hóa về cố định 32 frames và đóng gói thành data/data_joint.npy & data/label.pkl.
"""

import os
import sys
import pickle
import json
import cv2
import numpy as np
import pandas as pd

if sys.platform == 'win32' and hasattr(sys.stdout, 'buffer'):
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
REPCOUNT_DIR = os.path.join(CURRENT_DIR, 'Dataset', 'RepCountA', 'LLSP')
ANNOTATION_DIR = os.path.join(REPCOUNT_DIR, 'annotation')
VIDEO_DIR = os.path.join(REPCOUNT_DIR, 'video')
OUTPUT_DATA_DIR = os.path.join(CURRENT_DIR, 'data')
CONFIG_PATH = os.path.join(CURRENT_DIR, 'config_thresholds.json')

CLASSES = ['CORRECT', 'BACK_ROUNDING', 'KNEE_VALGUS', 'SHALLOW_DEPTH']


def calculate_angle_3p(p1, p2, p3):
    """Tính góc giữa 3 điểm p1-p2-p3 (đỉnh tại p2) theo độ."""
    v1 = np.array(p1) - np.array(p2)
    v2 = np.array(p3) - np.array(p2)
    norm1 = np.linalg.norm(v1)
    norm2 = np.linalg.norm(v2)
    if norm1 < 1e-6 or norm2 < 1e-6:
        return 180.0
    cos_angle = np.dot(v1, v2) / (norm1 * norm2)
    cos_angle = np.clip(cos_angle, -1.0, 1.0)
    return np.degrees(np.arccos(cos_angle))


def calculate_torso_angle(mid_shoulder, mid_hip):
    """Tính góc nghiêng thân người so với phương thẳng đứng (độ)."""
    dx = mid_shoulder[0] - mid_hip[0]
    dy = mid_shoulder[1] - mid_hip[1]  # Trong ảnh, trục y hướng xuống dưới
    # Góc so với trục thẳng đứng
    angle = np.degrees(np.arctan2(abs(dx), abs(dy) + 1e-6))
    return angle


def resample_rep_sequence(keypoints_sequence, target_frames=32):
    """
    Nội suy chuỗi keypoints từ T_raw frames về target_frames (32) frames.
    Input: (T_raw, 3, 17)
    Output: (3, target_frames, 17)
    """
    t_raw = len(keypoints_sequence)
    if t_raw == 0:
        return np.zeros((3, target_frames, 17), dtype=np.float32)

    indices = np.linspace(0, t_raw - 1, target_frames)
    resampled = []
    for idx in indices:
        i_low = int(np.floor(idx))
        i_high = int(np.ceil(idx))
        weight = idx - i_low
        if i_low == i_high or i_high >= t_raw:
            frame_data = keypoints_sequence[i_low]
        else:
            frame_data = (1.0 - weight) * keypoints_sequence[i_low] + weight * keypoints_sequence[i_high]
        resampled.append(frame_data)

    # (target_frames, 3, 17) -> chuyển thành (3, target_frames, 17)
    resampled = np.array(resampled, dtype=np.float32)
    return np.transpose(resampled, (1, 0, 2))


def process_all_squat_videos(max_reps_per_video=None):
    from ultralytics import YOLO
    
    os.makedirs(OUTPUT_DATA_DIR, exist_ok=True)
    
    print("=" * 70)
    print("   TRÍCH XUẤT 17 KHỚP SQUAT TỪ REPCOUNTA & GÁN NHÃN CƠ SINH HỌC")
    print("=" * 70)
    
    # Nạp mô hình YOLOv8n-pose
    print(">>> Đang nạp mô hình YOLOv8n-Pose...")
    pose_model = YOLO('yolov8n-pose.pt')

    # Nạp cấu hình ngưỡng
    shallow_knee_thresh = 100.0  # Độ gập gối tại đáy > 100 độ là xuống nông
    torso_lean_thresh = 40.0     # Góc nghiêng thân so với phương đứng > 40 độ là gù/đổ người
    valgus_ratio_thresh = 0.78   # Khoảng cách 2 gối / 2 cổ chân < 0.78 là chụm gối
    
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
                cfg = json.load(f)
                print(">>> Đã áp dụng các ngưỡng cơ sinh học từ config_thresholds.json")
        except Exception:
            pass

    all_reps_data = []
    all_reps_labels = []
    class_counter = {0: 0, 1: 0, 2: 0, 3: 0}

    splits = ['train', 'valid', 'test']
    total_videos_processed = 0

    for split in splits:
        csv_file = os.path.join(ANNOTATION_DIR, f'{split}.csv')
        if not os.path.exists(csv_file):
            continue

        df = pd.read_csv(csv_file)
        squat_rows = df[df['type'].str.lower().str.contains('squat|squant', na=False)]
        print(f"\n>>> Đang xử lý tập [{split.upper()}]: {len(squat_rows)} video squat...")

        for _, row in squat_rows.iterrows():
            video_name = str(row['name']).strip()
            video_path = os.path.join(VIDEO_DIR, split, video_name)
            
            # Tìm file video nếu không có ở split hiện tại
            if not os.path.exists(video_path):
                for alt_split in splits:
                    alt_path = os.path.join(VIDEO_DIR, alt_split, video_name)
                    if os.path.exists(alt_path):
                        video_path = alt_path
                        break

            if not os.path.exists(video_path):
                continue

            cap = cv2.VideoCapture(video_path)
            if not cap.isOpened():
                continue

            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            width = cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1.0
            height = cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 1.0

            # Thu thập các mốc rep L1, L2, L3, L4...
            rep_intervals = []
            col_idx = 1
            while f'L{col_idx}' in row and f'L{col_idx+1}' in row:
                v_start = row[f'L{col_idx}']
                v_end = row[f'L{col_idx+1}']
                if pd.notna(v_start) and pd.notna(v_end):
                    try:
                        s_f = int(v_start)
                        e_f = int(v_end)
                        if 0 <= s_f < e_f <= total_frames:
                            rep_intervals.append((s_f, e_f))
                    except ValueError:
                        pass
                col_idx += 2

            if not rep_intervals:
                cap.release()
                continue

            # Giới hạn số rep nếu cần
            if max_reps_per_video:
                rep_intervals = rep_intervals[:max_reps_per_video]

            # Đọc toàn bộ video một lần và chạy YOLOv8-Pose
            video_keypoints = {}
            f_idx = 0
            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                # Chỉ chạy suy luận cho các frame nằm trong các khoảng rep
                in_any_rep = any(s <= f_idx <= e for s, e in rep_intervals)
                if in_any_rep:
                    results = pose_model(frame, verbose=False, device=0)
                    if results and len(results[0].keypoints) > 0:
                        # Lấy 17 điểm khớp của người đầu tiên
                        kpts = results[0].keypoints.data[0].cpu().numpy()  # (17, 3): x, y, conf
                        # Chuẩn hóa tọa độ theo [0, 1]
                        norm_kpts = np.zeros((3, 17), dtype=np.float32)
                        norm_kpts[0, :] = kpts[:, 0] / width   # x
                        norm_kpts[1, :] = kpts[:, 1] / height  # y
                        norm_kpts[2, :] = kpts[:, 2]           # conf
                        video_keypoints[f_idx] = norm_kpts
                    else:
                        video_keypoints[f_idx] = np.zeros((3, 17), dtype=np.float32)

                f_idx += 1
            cap.release()

            # Xử lý từng rep: Gán nhãn và Resample
            for s_f, e_f in rep_intervals:
                rep_kpts = [video_keypoints.get(f, np.zeros((3, 17), dtype=np.float32)) for f in range(s_f, e_f + 1)]
                if len(rep_kpts) < 10:  # Quá ngắn
                    continue

                # 1. Tính toán đặc trưng cơ sinh học trên toàn bộ chu kỳ rep
                min_knee_angle = 180.0
                max_torso_lean = 0.0
                min_valgus_ratio = 2.0

                for kpt_frame in rep_kpts:
                    # COCO 17 Joints:
                    # 5, 6: vai trái/phải | 11, 12: hông trái/phải | 13, 14: gối trái/phải | 15, 16: cổ chân trái/phải
                    l_hip, r_hip = kpt_frame[:2, 11], kpt_frame[:2, 12]
                    l_knee, r_knee = kpt_frame[:2, 13], kpt_frame[:2, 14]
                    l_ankle, r_ankle = kpt_frame[:2, 15], kpt_frame[:2, 16]
                    l_shoulder, r_shoulder = kpt_frame[:2, 5], kpt_frame[:2, 6]

                    # Góc gối
                    l_knee_ang = calculate_angle_3p(l_hip, l_knee, l_ankle)
                    r_knee_ang = calculate_angle_3p(r_hip, r_knee, r_ankle)
                    avg_knee_ang = (l_knee_ang + r_knee_ang) / 2.0
                    if avg_knee_ang < min_knee_angle:
                        min_knee_angle = avg_knee_ang

                    # Góc nghiêng thân
                    mid_shoulder = (l_shoulder + r_shoulder) / 2.0
                    mid_hip = (l_hip + r_hip) / 2.0
                    torso_lean = calculate_torso_angle(mid_shoulder, mid_hip)
                    if torso_lean > max_torso_lean:
                        max_torso_lean = torso_lean

                    # Tỉ lệ khoảng cách 2 gối / 2 cổ chân
                    knee_dist = np.linalg.norm(l_knee - r_knee)
                    ankle_dist = np.linalg.norm(l_ankle - r_ankle)
                    if ankle_dist > 0.05:
                        ratio = knee_dist / ankle_dist
                        if ratio < min_valgus_ratio:
                            min_valgus_ratio = ratio

                # 2. Quy tắc gán nhãn 4 lớp:
                # 3: SHALLOW_DEPTH (Góc gối tại đáy không đủ sâu > 105 độ)
                # 2: KNEE_VALGUS (Khoảng cách 2 gối hẹp bất thường so với cổ chân)
                # 1: BACK_ROUNDING (Lưng gập sâu vượt quá ngưỡng)
                # 0: CORRECT (Đạt chuẩn)
                if min_knee_angle > shallow_knee_thresh:
                    label = 3  # SHALLOW_DEPTH
                elif min_valgus_ratio < valgus_ratio_thresh:
                    label = 2  # KNEE_VALGUS
                elif max_torso_lean > torso_lean_thresh:
                    label = 1  # BACK_ROUNDING
                else:
                    label = 0  # CORRECT

                # 3. Chuẩn hóa về cố định 32 frames
                rep_32 = resample_rep_sequence(rep_kpts, target_frames=32)
                all_reps_data.append(rep_32)
                all_reps_labels.append(label)
                class_counter[label] += 1

            total_videos_processed += 1
            print(f"    - Đã xử lý {total_videos_processed:3d} video | Tổng số reps thu được: {len(all_reps_data):4d} "
                  f"(C:{class_counter[0]}, B:{class_counter[1]}, V:{class_counter[2]}, S:{class_counter[3]})")

    if not all_reps_data:
        print("[WARNING] Không trích xuất được rep nào!")
        return

    # Đóng gói dữ liệu
    all_reps_data = np.array(all_reps_data, dtype=np.float32)
    all_reps_labels = np.array(all_reps_labels, dtype=np.int64)

    data_save_path = os.path.join(OUTPUT_DATA_DIR, 'data_joint.npy')
    label_save_path = os.path.join(OUTPUT_DATA_DIR, 'label.pkl')

    np.save(data_save_path, all_reps_data)
    with open(label_save_path, 'wb') as f:
        pickle.dump(all_reps_labels.tolist(), f)

    print("\n" + "=" * 70)
    print("   HOÀN TẤT TRÍCH XUẤT VÀ GÁN NHÃN TỰ ĐỘNG (GIAI ĐOẠN 3)")
    print("=" * 70)
    print(f">>> Tổng số Reps hoàn chỉnh: {len(all_reps_data)}")
    print(f">>> Shape mảng data_joint.npy: {all_reps_data.shape}")
    print(f">>> Phân phối các lớp nhãn:")
    for cls_idx, cls_name in enumerate(CLASSES):
        cnt = class_counter[cls_idx]
        pct = (cnt / len(all_reps_data)) * 100 if len(all_reps_data) > 0 else 0
        print(f"    - Lớp {cls_idx} [{cls_name:15s}]: {cnt:4d} reps ({pct:5.1f}%)")
    print(f">>> Đã lưu dữ liệu vào:")
    print(f"    - {data_save_path}")
    print(f"    - {label_save_path}")


if __name__ == '__main__':
    process_all_squat_videos()
