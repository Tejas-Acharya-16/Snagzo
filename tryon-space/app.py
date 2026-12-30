"""
Snagzo try-on, for a Hugging Face ZeroGPU Space (Gradio SDK) under the owner's account.

Runs FASHN VTON v1.5 (Apache-2.0). Only the Snagzo Commerce Core calls it, with a shared secret.
Privacy: images come in and go out as base64 text, so Gradio never writes them to disk; nothing is logged or kept.
"""
import base64
import hmac
import io
import os

import gradio as gr
import spaces
from PIL import Image
from fashn_vton import TryOnPipeline

SECRET = os.environ["TRYON_SECRET"]  # set in the Space's secrets; the same value as SNAGZO_TRYON_SECRET on the Core
MAX_SIDE = 1024
pipeline = TryOnPipeline(weights_dir="./weights")


def _img(b64: str) -> Image.Image:
    raw = base64.b64decode(b64, validate=True)
    if len(raw) > 3_000_000:
        raise gr.Error("image too large")
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.thumbnail((MAX_SIDE, MAX_SIDE))
    return im


@spaces.GPU(duration=40)
def _run(person: Image.Image, garment: Image.Image, category: str) -> Image.Image:
    return pipeline(person_image=person, garment_image=garment, category=category).images[0]


def tryon(secret: str, person_b64: str, garment_b64: str, category: str) -> str:
    if not hmac.compare_digest(secret or "", SECRET):
        raise gr.Error("not allowed")
    if category not in ("tops", "bottoms", "one-pieces"):
        raise gr.Error("bad category")
    out = _run(_img(person_b64), _img(garment_b64), category)
    buf = io.BytesIO()
    out.save(buf, format="JPEG", quality=88)
    return base64.b64encode(buf.getvalue()).decode("ascii")


demo = gr.Interface(
    fn=tryon,
    inputs=[gr.Textbox(type="password"), gr.Textbox(), gr.Textbox(), gr.Textbox()],
    outputs=gr.Textbox(),
    api_name="tryon",
    flagging_mode="never",
    analytics_enabled=False,
)

if __name__ == "__main__":
    demo.queue(max_size=8).launch(show_api=False)
