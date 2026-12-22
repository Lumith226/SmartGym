"""Existing ST-GCN++ backbone with a multi-label head; skeleton input only."""
import torch
from torch import nn
from .stgcn_backbone import STGCN


class SquatNoContextRecognizer(nn.Module):
    def __init__(self, num_labels=14):
        super().__init__()
        self.backbone = STGCN(
            graph_cfg=dict(layout='coco', mode='spatial'), in_channels=3,
            base_channels=64, ch_ratio=2, num_stages=10,
            inflate_stages=[5, 8], down_stages=[5, 8],
            gcn_adaptive='init', gcn_with_res=True, tcn_type='mstcn')
        # Keep the existing classifier dropout; only remove the context input.
        self.classifier = nn.Sequential(nn.Dropout(.35), nn.Linear(256, num_labels))

    def forward(self, skeleton):
        features = self.backbone(skeleton).mean(dim=(1, 3, 4))
        return self.classifier(features)
