"""Web-owned mTLS entrypoint; provider engine and model files are read-only."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import ssl
import sys

sys.dont_write_bytecode = True
parser = argparse.ArgumentParser()
parser.add_argument("--source", required=True)
parser.add_argument("--port", type=int, required=True)
parser.add_argument("--host", default="127.0.0.1")
parser.add_argument("--device", choices=("cpu", "cuda", "dml"),
                    default=os.getenv("SMARTGYM_POSE_ENGINE_DEVICE", "cpu"))
parser.add_argument("--key", required=True)
parser.add_argument("--cert", required=True)
parser.add_argument("--ca", required=True)
args = parser.parse_args()
source = Path(args.source).resolve()
manifest = Path(__file__).resolve().parents[1] / "data/models.json"
data = manifest.read_bytes()
models = json.loads(data)
weights = source / "smart_gym_test_rtmpose_v4/weights"
verified_exercises = set()
for model in models:
    file = weights / model["modelFile"]
    if file.parent != weights or hashlib.sha256(file.read_bytes()).hexdigest() != model["sha256"]:
        raise RuntimeError(f"Unrecognized Pose weights for {model['poseId']}")
    if "contractFile" not in model:
        continue
    contract_file = weights / model["contractFile"]
    if contract_file.parent != weights:
        raise RuntimeError("Invalid Pose contract path")
    contract = json.loads(contract_file.read_text(encoding="utf-8"))
    if (contract["schema_version"] != model["schemaVersion"] or
            contract["onnx_sha256"] != model["sha256"] or
            [{key: label[key] for key in expected} for label, expected in
             zip(contract["labels"], model["labels"], strict=True)] != model["labels"]):
        raise RuntimeError(f"Unrecognized Pose contract for {model['poseId']}")
    verified_exercises.add(model["poseId"])
for name in ["yolox_m_8xb8-300e_humanart-c2c7a14a.onnx", "rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504.onnx"]:
    assert (weights / name).is_file(), "Local weights required; auto-download is disabled"
sys.path.insert(0, str(source / "smart_gym_web_v4"))
from server.app import create_app
from server import engine as handoff
import uvicorn

if verified_exercises:
    # The release does not ship its training-machine verification files.
    # Only the pinned models checked above may enter the provider's warm-up.
    provider_readiness = handoff.model_ready
    if not verified_exercises <= {row["id"] for row in handoff.EXERCISES}:
        raise RuntimeError("The Pose source does not expose the pinned exercises")

    def model_ready(exercise):
        return exercise in verified_exercises or provider_readiness(exercise)

    handoff.model_ready = model_ready
    handoff.ALLOWED_EXERCISES.update(verified_exercises)

if args.device == "dml":
    from directml import create_directml_engine

    app = create_app(engine=create_directml_engine(weights))
elif args.device == "cuda":
    import numpy as np
    import onnxruntime as ort

    from server.engine import InferenceEngine

    provider = "CUDAExecutionProvider"
    if provider not in ort.get_available_providers():
        raise RuntimeError("CUDA execution provider is unavailable")
    batch_model = weights / "rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504_batch.onnx"
    if not batch_model.is_file():
        raise FileNotFoundError("Local RTMPose batch weights are required")

    engine = InferenceEngine("cuda")
    batch_session = ort.InferenceSession(str(batch_model), providers=[provider, "CPUExecutionProvider"])
    batch_session.disable_fallback()
    feed = {item.name: np.zeros([dim if isinstance(dim, int) and dim > 0 else 1
                                 for dim in item.shape], dtype=np.float32)
            for item in batch_session.get_inputs()}
    batch_session.run(None, feed)
    runtime = engine.describe()
    providers = [runtime["detector_providers"], runtime["pose_providers"],
                 batch_session.get_providers(), *runtime["models"].values()]
    if any(not row or row[0] != provider for row in providers):
        raise RuntimeError("Pose CUDA warm-up did not load CUDA for every model")
    engine.pose.batch_session = batch_session
    app = create_app(engine=engine)
else:
    app = create_app(device="cpu")

@app.get("/internal/v1/engine/manifest")
def runtime_manifest():
    engine = getattr(app.state, "engine", None)
    ready = engine is not None and all(model["poseId"] in engine.analyzer.sessions for model in models)
    return {"ready": ready,
            "manifestSha256": hashlib.sha256(data).hexdigest()}

config = uvicorn.Config(app, host=args.host, port=args.port, access_log=False, ws="wsproto",
                        ssl_keyfile=args.key, ssl_certfile=args.cert, ssl_ca_certs=args.ca,
                        ssl_cert_reqs=ssl.CERT_REQUIRED, ssl_version=ssl.PROTOCOL_TLS_SERVER)
config.load()
config.ssl.minimum_version = ssl.TLSVersion.TLSv1_2
uvicorn.Server(config).run()
