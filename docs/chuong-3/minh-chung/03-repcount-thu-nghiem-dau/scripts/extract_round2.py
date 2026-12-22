"""
Script trích xuất 17 điểm khớp xương và gán nhãn tự động cho ĐỢT 2:
1. BENCH PRESS (bench_pressing) - Đẩy ngực nằm
2. SIT-UP (situp) - Gập bụng
3. JUMPING JACK (jump_jack) - Bật nhảy

Sử dụng YOLOv8n-Pose trên GPU RTX 3080 và các mốc rep frame trong RepCountA.
"""

import os
import sys
import pickle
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

CONFIG_EXERCISES_R2 = {
    'bench_pressing': {
        'pattern': 'bench_pressing|benchpressing|benchpress|bench_press',
        'classes': ['CORRECT', 'ASYMMETRIC_BAR', 'ELBOW_OVERFLARE', 'SHALLOW_PRESS'],
        'name_vi': 'Đẩy ngực nằm (Bench Press)'
    },
    'situp': {
        'pattern': 'situp|sit_up|situps',
        'classes': ['CORRECT', 'NECK_PULLING', 'SHALLOW_CRUNCH', 'LOWER_BACK_ARCH'],
        'name_vi': 'Gập bụng (Sit-up)'
    },
    'jump_jack': {
        'pattern': 'jump_jack|jumpjacks|jumping_jack|jumpingjack|jumping_jacks',
        'classes': ['CORRECT', 'ARMS_INCOMPLETE', 'LEGS_TOO_NARROW', 'ASYMMETRIC_JUMP'],
        'name_vi': 'Bật nhảy (Jumping Jack)'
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


def angle_between_vectors(v1, v2):
    """Tính góc giữa 2 vector theo độ."""
    n1, n2 = np.linalg.norm(v1), np.linalg.norm(v2)
    if n1 < 1e-6 or n2 < 1e-6:
        return 0.0
    return float(np.degrees(np.arccos(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))))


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


def label_bench_rep(rep_kpts):
    """
    Quy tắc cơ sinh học đánh giá 1 rep Bench Press:
    0: CORRECT (Đều tay, cùi chỏ an toàn, hạ sâu)
    1: ASYMMETRIC_BAR (Lệch thanh tạ / đẩy không đều 2 tay)
    2: ELBOW_OVERFLARE (Banh cùi chỏ quá rộng > 75 độ gây chấn thương vai)
    3: SHALLOW_PRESS (Đẩy nửa vời, khuỷu chưa gập đủ sâu > 95 độ)
    """
    min_elbow_ang = 180.0
    max_flare_ang = 0.0
    max_arm_diff = 0.0

    for kpt in rep_kpts:
        l_sh, r_sh = kpt[:2, 5], kpt[:2, 6]
        l_el, r_el = kpt[:2, 7], kpt[:2, 8]
        l_wr, r_wr = kpt[:2, 9], kpt[:2, 10]
        l_hip, r_hip = kpt[:2, 11], kpt[:2, 12]

        mid_sh = (l_sh + r_sh) / 2.0
        mid_hip = (l_hip + r_hip) / 2.0
        torso_v = mid_hip - mid_sh

        # 1. Góc gập khuỷu tay (Độ sâu)
        l_ang = calculate_angle_3p(l_sh, l_el, l_wr)
        r_ang = calculate_angle_3p(r_sh, r_el, r_wr)
        avg_el = (l_ang + r_ang) / 2.0
        if avg_el < min_elbow_ang:
            min_elbow_ang = avg_el

        # 2. Độ chênh lệch giữa 2 tay
        arm_diff = abs(l_ang - r_ang)
        if arm_diff > max_arm_diff:
            max_arm_diff = arm_diff

        # 3. Góc banh cùi chỏ so với thân người
        l_arm_v = l_el - l_sh
        r_arm_v = r_el - r_sh
        flare = (angle_between_vectors(torso_v, l_arm_v) + angle_between_vectors(torso_v, r_arm_v)) / 2.0
        if flare > max_flare_ang:
            max_flare_ang = flare

    # Cây quyết định
    if min_elbow_ang > 80.0:
        return 3  # SHALLOW_PRESS (Hạ chưa đủ sâu)
    elif max_flare_ang > 120.0:
        return 2  # ELBOW_OVERFLARE (Banh cùi chỏ quá rộng)
    elif max_arm_diff > 100.0:
        return 1  # ASYMMETRIC_BAR (Đẩy lệch tay)
    else:
        return 0  # CORRECT


def label_situp_rep(rep_kpts):
    """
    Quy tắc cơ sinh học đánh giá 1 rep Sit-up:
    0: CORRECT (Lên đủ biên độ, gập bụng bằng cơ core)
    1: NECK_PULLING (Kéo giật cổ / bẻ gáy)
    2: SHALLOW_CRUNCH (Gập nông / chưa nâng đủ thân người)
    3: LOWER_BACK_ARCH (Võng lưng dưới khi hạ)
    """
    min_hip_flex = 180.0
    min_neck_ang = 180.0
    max_hip_flex = 0.0

    for kpt in rep_kpts:
        nose = kpt[:2, 0]
        l_sh, r_sh = kpt[:2, 5], kpt[:2, 6]
        l_hip, r_hip = kpt[:2, 11], kpt[:2, 12]
        l_knee, r_knee = kpt[:2, 13], kpt[:2, 14]

        mid_sh = (l_sh + r_sh) / 2.0
        mid_hip = (l_hip + r_hip) / 2.0
        mid_knee = (l_knee + r_knee) / 2.0

        # 1. Góc gập hông (Biên độ ngồi dậy)
        hip_ang = calculate_angle_3p(mid_sh, mid_hip, mid_knee)
        if hip_ang < min_hip_flex:
            min_hip_flex = hip_ang
        if hip_ang > max_hip_flex:
            max_hip_flex = hip_ang

        # 2. Góc đầu - vai - hông (Kiểm tra kéo cổ)
        neck_ang = calculate_angle_3p(nose, mid_sh, mid_hip)
        if neck_ang < min_neck_ang:
            min_neck_ang = neck_ang

    # Cây quyết định
    if min_hip_flex > 75.0:
        return 2  # SHALLOW_CRUNCH (Chưa nâng đủ biên độ)
    elif min_neck_ang < 65.0:
        return 1  # NECK_PULLING (Gập/kéo cổ quá mức)
    elif max_hip_flex > 165.0:
        return 3  # LOWER_BACK_ARCH (Võng lưng / nhấc lưng quá phẳng khi hạ)
    else:
        return 0  # CORRECT


def label_jumpjack_rep(rep_kpts):
    """
    Quy tắc cơ sinh học đánh giá 1 rep Jumping Jack:
    0: CORRECT (Tay vỗ đỉnh đầu, chân mở rộng đều)
    1: ARMS_INCOMPLETE (Tay chưa vỗ đủ cao lên đỉnh)
    2: LEGS_TOO_NARROW (Chân mở quá hẹp)
    3: ASYMMETRIC_JUMP (Bật nhảy lệch nhịp tay/chân)
    """
    max_arm_elevation = 0.0
    max_leg_ratio = 0.0
    max_arm_diff = 0.0

    for kpt in rep_kpts:
        l_sh, r_sh = kpt[:2, 5], kpt[:2, 6]
        l_wr, r_wr = kpt[:2, 9], kpt[:2, 10]
        l_hip, r_hip = kpt[:2, 11], kpt[:2, 12]
        l_ank, r_ank = kpt[:2, 15], kpt[:2, 16]

        sh_dist = np.linalg.norm(l_sh - r_sh) + 1e-6
        ank_dist = np.linalg.norm(l_ank - r_ank)
        leg_ratio = ank_dist / sh_dist
        if leg_ratio > max_leg_ratio:
            max_leg_ratio = leg_ratio

        # Góc giơ tay so với thân người
        l_arm_ang = calculate_angle_3p(l_hip, l_sh, l_wr)
        r_arm_ang = calculate_angle_3p(r_hip, r_sh, r_wr)
        avg_arm = (l_arm_ang + r_arm_ang) / 2.0
        if avg_arm > max_arm_elevation:
            max_arm_elevation = avg_arm

        diff = abs(l_arm_ang - r_arm_ang)
        if diff > max_arm_diff:
            max_arm_diff = diff

    # Cây quyết định
    if max_arm_elevation < 135.0:
        return 1  # ARMS_INCOMPLETE (Tay chưa giơ đủ cao)
    elif max_leg_ratio < 1.35:
        return 2  # LEGS_TOO_NARROW (Chân mở quá hẹp)
    elif max_arm_diff > 25.0:
        return 3  # ASYMMETRIC_JUMP (Lệch nhịp giữa 2 tay)
    else:
        return 0  # CORRECT


def process_exercise(exercise_key: str):
    from ultralytics import YOLO

    cfg = CONFIG_EXERCISES_R2[exercise_key]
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

                if exercise_key == 'bench_pressing':
                    label = label_bench_rep(rep_kpts)
                elif exercise_key == 'situp':
                    label = label_situp_rep(rep_kpts)
                else:
                    label = label_jumpjack_rep(rep_kpts)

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
    target = 'bench_pressing'
    if len(sys.argv) > 1:
        target = sys.argv[1]

    if target in ['bench_pressing', 'all']:
        process_exercise('bench_pressing')
    if target in ['situp', 'all']:
        process_exercise('situp')
    if target in ['jump_jack', 'all']:
        process_exercise('jump_jack')
