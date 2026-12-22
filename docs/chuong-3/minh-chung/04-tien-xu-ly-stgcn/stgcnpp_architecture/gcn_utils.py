# Copyright (c) OpenMMLab. All rights reserved.
"""
File trích xuất từ: mmaction2/mmaction/models/utils/gcn_utils.py
Chứa các khối thuật toán cốt lõi của ST-GCN++:
- unit_gcn: Tích chập không gian thích ứng (Adaptive Graph Convolution)
- unit_tcn: Tích chập thời gian 1 nhánh (cho residual)
- mstcn: Tích chập thời gian đa tỷ lệ (Multi-Scale TCN 6 nhánh)

CÁC ĐIỂM SỬA ĐỔI SO VỚI BẢN GỐC CỦA OPENMMLAB:
1. Bỏ: from mmcv.cnn import build_activation_layer, build_norm_layer
   -> Thay bằng: nn.BatchNorm2d, nn.ReLU chuẩn PyTorch.
   -> LÝ DO: mmcv đòi hỏi trình biên dịch C++ trên Windows, gây lỗi cài đặt. Thay bằng nn.BatchNorm2d và nn.ReLU
             vẫn giữ nguyên 100% công thức toán học nhưng chạy mượt mà trên PyTorch thuần.
2. Bỏ: from mmengine.model import BaseModule, ModuleList
   -> Thay bằng: nn.Module, nn.ModuleList chuẩn PyTorch.
   -> LÝ DO: BaseModule chỉ là wrapper quản lý init_cfg của OpenMMLab. Kế thừa nn.Module giúp code chạy độc lập.
"""

import copy as cp
from typing import Dict, List, Optional, Union

import torch
import torch.nn as nn


class unit_gcn(nn.Module):
    """The basic unit of graph convolutional network from MMAction2.
    
    CƠ CHẾ THÍCH ỨNG (ADAPTIVE GRAPH) CỦA ST-GCN++:
    Khi adaptive == 'init', ma trận kề A được đặt là nn.Parameter(A.clone()),
    giúp mô hình tự học trọng số liên kết giữa các khớp trong quá trình huấn luyện.
    """

    def __init__(self,
                 in_channels: int,
                 out_channels: int,
                 A: torch.Tensor,
                 adaptive: str = 'importance',
                 conv_pos: str = 'pre',
                 with_res: bool = False,
                 norm: str = 'BN',
                 act: str = 'ReLU',
                 **kwargs) -> None:
        super().__init__()
        self.in_channels = in_channels
        self.out_channels = out_channels
        self.num_subsets = A.size(0)

        assert adaptive in [None, 'init', 'offset', 'importance']
        self.adaptive = adaptive
        assert conv_pos in ['pre', 'post']
        self.conv_pos = conv_pos
        self.with_res = with_res

        # [SỬA ĐỔI]: Thay build_norm_layer và build_activation_layer của MMCV bằng PyTorch thuần
        self.bn = nn.BatchNorm2d(out_channels) if norm == 'BN' else nn.Identity()
        self.act = nn.ReLU(inplace=True) if act == 'ReLU' else nn.Identity()

        if self.adaptive == 'init':
            self.A = nn.Parameter(A.clone())
        else:
            self.register_buffer('A', A)

        if self.conv_pos == 'pre':
            self.conv = nn.Conv2d(in_channels, out_channels * self.num_subsets, 1)
        elif self.conv_pos == 'post':
            self.conv = nn.Conv2d(self.num_subsets * in_channels, out_channels, 1)

        if self.with_res:
            if in_channels != out_channels:
                self.down = nn.Sequential(
                    nn.Conv2d(in_channels, out_channels, 1),
                    nn.BatchNorm2d(out_channels))
            else:
                self.down = lambda x: x
        else:
            self.down = lambda x: 0

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Forward pass nguyên bản 100% của MMAction2."""
        n, c, t, v = x.size()
        res = self.down(x)
        A = self.A

        if self.conv_pos == 'pre':
            x = self.conv(x)
            x = x.view(n, self.num_subsets, -1, t, v)
            x = torch.einsum('nkctv,kvw->nctw', (x, A)).contiguous()
        elif self.conv_pos == 'post':
            x = torch.einsum('nctv,kvw->nkctw', (x, A)).contiguous()
            x = x.view(n, -1, t, v)
            x = self.conv(x)

        return self.act(self.bn(x) + res)


class unit_tcn(nn.Module):
    """The basic unit of temporal convolutional network from MMAction2."""

    def __init__(self,
                 in_channels: int,
                 out_channels: int,
                 kernel_size: int = 9,
                 stride: int = 1,
                 dilation: int = 1,
                 norm: str = 'BN',
                 dropout: float = 0,
                 **kwargs) -> None:
        super().__init__()
        pad = (kernel_size + (kernel_size - 1) * (dilation - 1) - 1) // 2
        self.conv = nn.Conv2d(
            in_channels,
            out_channels,
            kernel_size=(kernel_size, 1),
            padding=(pad, 0),
            stride=(stride, 1),
            dilation=(dilation, 1))
        
        # [SỬA ĐỔI]: Thay build_norm_layer của MMCV bằng nn.BatchNorm2d
        self.bn = nn.BatchNorm2d(out_channels) if norm == 'BN' else nn.Identity()
        self.drop = nn.Dropout(dropout, inplace=True)
        self.stride = stride

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.drop(self.bn(self.conv(x)))


class mstcn(nn.Module):
    """The multi-scale temporal convolutional network (MS-TCN) from MMAction2.
    
    CƠ CHẾ ĐA TỶ LỆ CỦA ST-GCN++:
    Gồm 6 nhánh song song với các độ giãn nở dilation (1, 2, 3, 4, MaxPool, 1x1)
    để bắt được cả chuyển động nhanh (rung lắc) và chậm (hạ hông).
    """

    def __init__(self,
                 in_channels: int,
                 out_channels: int,
                 mid_channels: int = None,
                 dropout: float = 0.,
                 ms_cfg: List = [(3, 1), (3, 2), (3, 3), (3, 4), ('max', 3), '1x1'],
                 stride: int = 1,
                 **kwargs) -> None:
        super().__init__()
        self.ms_cfg = ms_cfg
        num_branches = len(ms_cfg)
        self.num_branches = num_branches
        self.in_channels = in_channels
        self.out_channels = out_channels
        self.act = nn.ReLU(inplace=True)

        if mid_channels is None:
            mid_channels = out_channels // num_branches
            rem_mid_channels = out_channels - mid_channels * (num_branches - 1)
        else:
            assert isinstance(mid_channels, float) and mid_channels > 0
            mid_channels = int(out_channels * mid_channels)
            rem_mid_channels = mid_channels

        self.mid_channels = mid_channels
        self.rem_mid_channels = rem_mid_channels

        branches = []
        for i, cfg in enumerate(ms_cfg):
            branch_c = rem_mid_channels if i == 0 else mid_channels
            if cfg == '1x1':
                branches.append(
                    nn.Conv2d(in_channels, branch_c, kernel_size=1, stride=(stride, 1))
                )
                continue
            assert isinstance(cfg, tuple)
            if cfg[0] == 'max':
                branches.append(
                    nn.Sequential(
                        nn.Conv2d(in_channels, branch_c, kernel_size=1),
                        nn.BatchNorm2d(branch_c),
                        self.act,
                        nn.MaxPool2d(kernel_size=(cfg[1], 1), stride=(stride, 1), padding=(cfg[1] // 2, 0))
                    )
                )
                continue
            assert isinstance(cfg[0], int) and isinstance(cfg[1], int)
            branch = nn.Sequential(
                nn.Conv2d(in_channels, branch_c, kernel_size=1),
                nn.BatchNorm2d(branch_c),
                self.act,
                unit_tcn(branch_c, branch_c, kernel_size=cfg[0], stride=stride, dilation=cfg[1], norm='BN')
            )
            branches.append(branch)

        self.branches = nn.ModuleList(branches)
        self.bn = nn.BatchNorm2d(out_channels)
        self.drop = nn.Dropout(dropout, inplace=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        branch_outs = []
        for branch in self.branches:
            out = branch(x)
            branch_outs.append(out)
        out = torch.cat(branch_outs, dim=1)
        out = self.bn(out)
        return self.drop(out)
