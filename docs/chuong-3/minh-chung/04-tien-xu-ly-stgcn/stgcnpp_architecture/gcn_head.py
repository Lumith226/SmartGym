# Copyright (c) OpenMMLab. All rights reserved.
"""
File trích xuất từ: mmaction2/mmaction/models/heads/gcn_head.py
Chứa đầu phân loại hành động GCNHead.

CÁC ĐIỂM SỬA ĐỔI SO VỚI BẢN GỐC:
1. Bỏ kế thừa BaseHead (của OpenMMLab) -> Kế thừa nn.Module chuẩn PyTorch.
2. Bỏ @MODELS.register_module() -> Khởi tạo trực tiếp bằng Python OOP.
3. Mặc định num_classes: MMAction2 là 60 (tập NTU-60), ta đặt tham số cho đồ án là 4 (4 lớp Squat).
4. Logic AdaptiveAvgPool2d và self.fc = nn.Linear(in_channels, num_classes): GIỮ NGUYÊN 100%.
"""

import torch
import torch.nn as nn


class GCNHead(nn.Module):
    """The classification head for GCN from MMAction2."""

    def __init__(self,
                 num_classes: int = 4,
                 in_channels: int = 256,
                 dropout: float = 0.,
                 **kwargs) -> None:
        super().__init__()
        self.num_classes = num_classes
        self.in_channels = in_channels
        self.dropout_ratio = dropout

        if self.dropout_ratio != 0:
            self.dropout = nn.Dropout(p=self.dropout_ratio)
        else:
            self.dropout = None

        self.pool = nn.AdaptiveAvgPool2d(1)
        self.fc = nn.Linear(self.in_channels, self.num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """
        Forward features from the upstream network.
        x shape: (N, M, C, T, V)
        Returns: logits (N, num_classes)
        """
        N, M, C, T, V = x.shape
        x = x.view(N * M, C, T, V)
        x = self.pool(x)
        x = x.view(N, M, C)
        x = x.mean(dim=1)
        assert x.shape[1] == self.in_channels

        if self.dropout is not None:
            x = self.dropout(x)

        cls_scores = self.fc(x)
        return cls_scores
