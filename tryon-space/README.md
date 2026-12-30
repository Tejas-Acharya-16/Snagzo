---
title: Snagzo try-on
sdk: gradio
app_file: app.py
license: apache-2.0
---

# Snagzo try-on (Hugging Face ZeroGPU Space)

The photo part of Fit Studio. The Commerce Core sends a buyer's photo and the piece's photo; this Space returns one
picture of the buyer wearing it, using [FASHN VTON v1.5](https://github.com/fashn-AI/fashn-vton-1.5) (Apache-2.0).

- Images travel as base64 text, so Gradio never saves them; the Space logs nothing and keeps nothing.
- Only callers with `TRYON_SECRET` get an answer.
- Free ZeroGPU accounts get about 5 GPU minutes a day, so the Core caps try-ons per day (`SNAGZO_TRYON_DAILY_CAP`).

## Set up (owner's steps, nothing here is automatic)
1. On Hugging Face (account 30+ days old, email verified), create a Space: SDK Gradio, hardware ZeroGPU, private.
2. Upload this folder. Before first run, download the weights in the Space build (`python scripts/download_weights.py --weights-dir ./weights`)
   or add that step to a `pre-requirements` hook.
3. Space secrets: `TRYON_SECRET` (a long random value).
4. On the Core host: `SNAGZO_TRYON_URL` (the Space's https address), `SNAGZO_TRYON_SECRET` (same value), `SNAGZO_HF_TOKEN`
   (a read token, so the GPU time counts on the owner's quota).
5. Check the licence of FASHN's human parser (linked from their README) before selling with it.
