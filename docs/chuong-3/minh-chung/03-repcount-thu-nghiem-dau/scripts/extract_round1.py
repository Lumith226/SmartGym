"""
Script trích xuất 17 điểm khớp xương và gán nhãn tự động cho ĐỢT 1:
1. PUSH-UP (Chống đẩy)
2. PULL-UP (Hít xà đơn)
Sử dụng YOLOv8n-Pose trên GPU và các mốc rep frame trong RepCountA.
"""

import os
import sys
import pickle
import time
import cv2
import numpy as np
import pandas as pd

if sys.platform == 'win32' and hasattr(sys.stdout, 'buffer'):
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_DIR = os.path.dirname(CURRENT_DIR)
REPCOUNT_DIR = os.path.join(BASE_DIR, 'Dataset', 'RepCountA', 'LLSP')
ANNOTATION_DIR = os.path.join(REPCOUNT_DIR, 'annotation')
VIDEO_DIR = os.path.join(REPCOUNT_DIR, 'video')
OUTPUT_DATA_DIR = os.path.join(BASE_DIR, 'data')
os.makedirs(OUTPUT_DATA_DIR, exist_ok=True)

# Cấu hình nhãn cho 2 bài tập
CONFIG_EXERCISES = {
    'push_up': {
        'pattern': 'push_up|pushup|push-up|pushups',
        'classes': ['CORRECT', 'HIP_SAGGING', 'ELBOW_FLARING', 'SHALLOW_DEPTH'],
        'name_vi': 'Chống đẩy (Push-up)'
    },
    'pull_up': {
        'pattern': 'pull_up|pullup|pull-up|pullups',
        'classes': ['CORRECT', 'KIPPING_SWINGING', 'SHALLOW_PULL', 'INCOMPLETE_EXTENSION'],
        'name_vi': 'Hít xà đơn (Pull-up)'
    }
}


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
    return float(np.degrees(np.arccos(cos_angle)))


def resample_rep_sequence(keypoints_sequence, target_frames=32):
    """Nội suy đều chuỗi khung xương về 32 frames. Shape: (3, 32, 17)"""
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

    resampled = np.array(resampled, dtype=np.float32)
    return np.transpose(resampled, (1, 0, 2))


def label_pushup_rep(rep_kpts):
    """
    Quy tắc cơ sinh học đánh giá 1 rep Push-up:
    0: CORRECT (Thân thẳng, ngực hạ sâu)
    1: HIP_SAGGING (Võng lưng / sụp hông)
    2: ELBOW_FLARING (Banh cùi chỏ quá rộng > 75 độ)
    3: SHALLOW_DEPTH (Chống nửa vời, khuỷu tay chưa gập đủ sâu)
    """
    min_elbow_ang = 180.0
    min_hip_line_ang = 180.0
    max_flare_ang = 0.0

    for kpt in rep_kpts:
        # 5, 6: Vai | 7, 8: Khuỷu | 9, 10: Cổ tay | 11, 12: Hông | 15, 16: Cổ chân
        l_sh, r_sh = kpt[:2, 5], kpt[:2, 6]
        l_el, r_el = kpt[:2, 7], kpt[:2, 8]
        l_wr, r_wr = kpt[:2, 9], kpt[:2, 10]
        l_hip, r_hip = kpt[:2, 11], kpt[:2, 12]
        l_ank, r_ank = kpt[:2, 15], kpt[:2, 16]

        # 1. Góc khuỷu tay (Độ sâu)
        l_ang = calculate_angle_3p(l_sh, l_el, l_wr)
        r_ang = calculate_angle_3p(r_sh, r_el, r_wr)
        avg_el = (l_ang + r_ang) / 2.0
        if avg_el < min_elbow_ang:
            min_elbow_ang = avg_el

        # 2. Độ thẳng hàng của thân (Vai - Hông - Cổ chân)
        mid_sh = (l_sh + r_sh) / 2.0
        mid_hip = (l_hip + r_hip) / 2.0
        mid_ank = (l_ank + r_ank) / 2.0
        hip_line = calculate_angle_3p(mid_sh, mid_hip, mid_ank)
        if hip_line < min_hip_line_ang:
            min_hip_line_ang = hip_line

        # 3. Góc banh cùi chỏ so với thân người
        torso_v = mid_hip - mid_sh
        l_arm_v = l_el - l_sh
        r_arm_v = r_el - r_sh
        
        def angle_between_vectors(v1, v2):
            n1, n2 = np.linalg.norm(v1), np.linalg.norm(v2)
            if n1 < 1e-6 or n2 < 1e-6:
                return 0.0
            return float(np.degrees(np.arccos(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))))

        flare = (angle_between_vectors(torso_v, l_arm_v) + angle_between_vectors(torso_v, r_arm_v)) / 2.0
        if flare > max_flare_ang:
            max_flare_ang = flare

    # Cây quyết định
    if min_elbow_ang > 102.0:
        return 3  # SHALLOW_DEPTH (Khuỷu chưa gập đủ sâu)
    elif min_hip_line_ang < 152.0:
        return 1  # HIP_SAGGING (Võng lưng / sụp hông)
    elif max_flare_ang > 75.0:
        return 2  # ELBOW_FLARING (Banh cùi chỏ quá rộng)
    else:
        return 0  # CORRECT


def label_pullup_rep(rep_kpts):
    """
    Quy tắc cơ sinh học đánh giá 1 rep Pull-up:
    0: CORRECT (Cằm qua xà, nhả hết tay, thân ổn định)
    1: KIPPING_SWINGING (Đong đưa / quăng người lấy đà)
    2: SHALLOW_PULL (Kéo nửa vời, khuỷu chưa gập đủ sâu ở đỉnh > 62 độ)
    3: INCOMPLETE_EXTENSION (Chưa nhả thẳng tay ở đáy < 150 độ)
    """
    min_elbow_ang = 180.0
    max_elbow_ang = 0.0
    hip_x_coords = []

    for kpt in rep_kpts:
        l_sh, r_sh = kpt[:2, 5], kpt[:2, 6]
        l_el, r_el = kpt[:2, 7], kpt[:2, 8]
        l_wr, r_wr = kpt[:2, 9], kpt[:2, 10]
        l_hip, r_hip = kpt[:2, 11], kpt[:2, 12]

        mid_hip_x = (l_hip[0] + r_hip[0]) / 2.0
        hip_x_coords.append(mid_hip_x)

        # Góc khuỷu tay
        l_ang = calculate_angle_3p(l_sh, l_el, l_wr)
        r_ang = calculate_angle_3p(r_sh, r_el, r_wr)
        avg_el = (l_ang + r_ang) / 2.0
        if avg_el < min_elbow_ang:
            min_elbow_ang = avg_el
        if avg_el > max_elbow_ang:
            max_elbow_ang = avg_el

    # Độ lắc ngang của hông
    horizontal_swing = max(hip_x_coords) - min(hip_x_coords) if hip_x_coords else 0.0

    # Cây quyết định
    if min_elbow_ang > 62.0:
        return 2  # SHALLOW_PULL (Kéo nửa vời)
    elif max_elbow_ang < 150.0:
        return 3  # INCOMPLETE_EXTENSION (Chưa duỗi hết tay ở đáy)
    elif horizontal_swing > 0.15:
        return 1  # KIPPING_SWINGING (Đong đưa quăng người)
    else:
        return 0  # CORRECT


def process_exercise(exercise_key: str):
    from ultralytics import YOLO

    cfg = CONFIG_EXERCISES[exercise_key]
    print("\n" + "=" * 75)
    print(f"   BẮT ĐẦU TRÍCH XUẤT & GÁN NHÃN: {cfg['name_vi'].upper()}")
    print("=" * 75)

    yolo_weight = os.path.join(BASE_DIR, 'ai_squat_deploy', 'weights', 'yolov8n-pose.pt')
    if not os.path.exists(yolo_weight):
        yolo_weight = 'yolov8n-pose.pt'
    pose_model = YOLO(yolo_weight)
    all_reps_data = []
    all_reps_labels = []
    class_counter = {0: 0, 1: 0, 2: 0, 3: 0}

    splits = ['train', 'valid', 'test']
    total_videos = 0

    for split in splits:
        csv_file = os.path.join(ANNOTATION_DIR, f'{split}.csv')
        if not os.path.exists(csv_file):
            continue

        df = pd.read_csv(csv_file)
        rows = df[df['type'].astype(str).str.lower().str.contains(cfg['pattern'], na=False)]
        print(f"\n>>> Đang xử lý tập [{split.upper()}]: {len(rows)} video...")

        for _, row in rows.iterrows():
            video_name = str(row['name']).strip()
            video_path = os.path.join(VIDEO_DIR, split, video_name)
            if not os.path.exists(video_path):
                for alt_s in splits:
                    alt_p = os.path.join(VIDEO_DIR, alt_s, video_name)
                    if os.path.exists(alt_p):
                        video_path = alt_p
                        break

            if not os.path.exists(video_path):
                continue

            cap = cv2.VideoCapture(video_path)
            if not cap.isOpened():
                continue

            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            width = cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1.0
            height = cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 1.0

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

            video_keypoints = {}
            f_idx = 0
            while True:
                ret, frame = cap.read()
                if not ret:
                    break
                in_rep = any(s <= f_idx <= e for s, e in rep_intervals)
                if in_rep:
                    results = pose_model(frame, verbose=False, device=0)
                    if results and len(results[0].keypoints) > 0:
                        kpts = results[0].keypoints.data[0].cpu().numpy()
                        norm_kpts = np.zeros((3, 17), dtype=np.float32)
                        norm_kpts[0, :] = kpts[:, 0] / width
                        norm_kpts[1, :] = kpts[:, 1] / height
                        norm_kpts[2, :] = kpts[:, 2]
                        video_keypoints[f_idx] = norm_kpts
                    else:
                        video_keypoints[f_idx] = np.zeros((3, 17), dtype=np.float32)
                f_idx += 1
            cap.release()

            # Gán nhãn cho từng rep
            for s_f, e_f in rep_intervals:
                rep_kpts = [video_keypoints.get(f, np.zeros((3, 17), dtype=np.float32)) for f in range(s_f, e_f + 1)]
                if len(rep_kpts) < 10:
                    continue

                if exercise_key == 'push_up':
                    label = label_pushup_rep(rep_kpts)
                else:
                    label = label_pullup_rep(rep_kpts)

                rep_32 = resample_rep_sequence(rep_kpts, target_frames=32)
                all_reps_data.append(rep_32)
                all_reps_labels.append(label)
                class_counter[label] += 1

            total_videos += 1
            if total_videos % 10 == 0 or total_videos == len(rows):
                print(f"    - Đã xử lý {total_videos:3d} video | Tổng số reps: {len(all_reps_data):4d} "
                      f"(C:{class_counter[0]}, L1:{class_counter[1]}, L2:{class_counter[2]}, L3:{class_counter[3]})")

    all_reps_data = np.array(all_reps_data, dtype=np.float32)
    all_reps_labels = np.array(all_reps_labels, dtype=np.int64)

    npy_path = os.path.join(OUTPUT_DATA_DIR, f'data_{exercise_key}.npy')
    pkl_path = os.path.join(OUTPUT_DATA_DIR, f'label_{exercise_key}.pkl')

    np.save(npy_path, all_reps_data)
    with open(pkl_path, 'wb') as f:
        pickle.dump(all_reps_labels.tolist(), f)

    print(f"\n[DONE] Hoàn tất {cfg['name_vi']}!")
    print(f"    - Tổng số reps: {len(all_reps_data):,}")
    print(f"    - Shape: {all_reps_data.shape}")
    print(f"    - Lưu vào: {npy_path}")
    for idx, cname in enumerate(cfg['classes']):
        cnt = class_counter[idx]
        pct = (cnt / len(all_reps_data)) * 100 if len(all_reps_data) > 0 else 0
        print(f"      + Lớp {idx} [{cname:22s}]: {cnt:4d} reps ({pct:5.1f}%)")


if __name__ == '__main__':
    target = 'all'
    if len(sys.argv) > 1:
        target = sys.argv[1]

    if target in ['push_up', 'all']:
        process_exercise('push_up')
    if target in ['pull_up', 'all']:
        process_exercise('pull_up')
