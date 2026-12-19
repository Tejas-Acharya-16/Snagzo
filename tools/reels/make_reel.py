# Draft Snagzo reel: "3 branded pieces under ₹1,100". 1080x1920, 30 fps, about 15 s.
# Style taken from the owner's reference reels (top-3 list, price on screen, link at the end), in Snagzo's ink + lime.
import math, subprocess, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
INK, LIME, PAPER, GREY, RED = (13,16,14), (200,241,53), (243,244,239), (150,156,146), (217,45,32)
SITE = "/home/claude/snagzo-web/public"
OUT = sys.argv[1] if len(sys.argv) > 1 else "reel_silent.mp4"

def font(path, size, wght=800, wdth=None):
    f = ImageFont.truetype(path, size)
    try:
        axes = [wght] if wdth is None else [wght, wdth]
        f.set_variation_by_axes(axes)
    except Exception:
        pass
    return f

DISP = lambda s, w=800: font("archivo.ttf", s, w, 72)
RUP = lambda s, w=800: font("archivo-rupee.ttf", s, w, 72)
BODY = lambda s, w=600: font("instrument.ttf", s, w)

def text_img(txt, f, fill, rup=None, stroke=0):
    """Text as an RGBA image; the ₹ sign comes from the rupee subset of the same font."""
    parts, cur, rupf = [], "", rup or f
    for ch in txt:
        if ch == "₹":
            if cur: parts.append((cur, f)); cur = ""
            parts.append(("₹", rupf))
        else:
            cur += ch
    if cur: parts.append((cur, f))
    asc = max(p[1].getmetrics()[0] for p in parts); desc = max(p[1].getmetrics()[1] for p in parts)
    width = sum(int(p[1].getlength(p[0])) for p in parts) + 4
    im = Image.new("RGBA", (width + 2*stroke, asc + desc + 2*stroke), (0,0,0,0))
    d = ImageDraw.Draw(im); x = stroke
    for t, ff in parts:
        a = ff.getmetrics()[0]
        d.text((x, stroke + asc - a), t, font=ff, fill=fill)
        x += int(ff.getlength(t))
    return im

def rounded(img, r):
    m = Image.new("L", img.size, 0); ImageDraw.Draw(m).rounded_rectangle([0,0,img.size[0]-1,img.size[1]-1], r, fill=255)
    out = img.convert("RGBA"); out.putalpha(m); return out

def ease_out_back(t, s=1.4):
    t = min(max(t,0),1) - 1; return t*t*((s+1)*t + s) + 1
def ease_out(t): t = min(max(t,0),1); return 1 - (1-t)**3
def ease_in(t): t = min(max(t,0),1); return t**3

def paste(base, im, x, y, alpha=1.0, scale=1.0):
    if alpha <= 0: return
    if scale != 1.0:
        im = im.resize((max(1,int(im.width*scale)), max(1,int(im.height*scale))), Image.BILINEAR)
    if alpha < 1:
        a = im.getchannel("A").point(lambda v: int(v*alpha)); im = im.copy(); im.putalpha(a)
    base.alpha_composite(im, (int(x - im.width/2), int(y - im.height/2)))

# ---------- assets ----------
def cover(path, w, h, cx=0.5):
    im = Image.open(path).convert("RGB"); s = max(w/im.width, h/im.height)
    im = im.resize((int(im.width*s)+1, int(im.height*s)+1), Image.LANCZOS)
    x0 = int(min(max(cx*im.width - w/2, 0), im.width - w)); y0 = (im.height - h)//2
    return im.crop((x0, y0, x0+w, y0+h))

hero = cover(f"{SITE}/look/hero.webp", int(W*1.12), int(H*1.12), cx=0.6)
shade = Image.new("RGBA", (W, H), (0,0,0,0))
sd = ImageDraw.Draw(shade)
for y in range(H):
    a = int(max(0, (y - H*0.45)/(H*0.55))**1.4 * 230); sd.line([(0,y),(W,y)], fill=(13,16,14,a))

PIECES = [
    dict(n="1", brand="Zara", title="Oversized bomber jacket", tag="₹4,990", now="₹1,089", flaw="5 mm snag on the cuff", photo="bomber-black-1"),
    dict(n="2", brand="Levi's", title="Wide-leg jeans", tag="₹3,599", now="₹859", flaw="1.3 cm snag above the hem", photo="jeans-ice-1"),
    dict(n="3", brand="Puma", title="Oversized tee", tag="₹1,499", now="₹369", flaw="Loose thread inside the neck", photo="tee-grey-1"),
]
CARD_W, CARD_H = 760, 950
for p in PIECES:
    ph = cover(f"{SITE}/sample/photos/{p['photo']}.webp", CARD_W, CARD_H)
    card = rounded(ph, 40)
    border = Image.new("RGBA", (CARD_W+16, CARD_H+16), (0,0,0,0))
    ImageDraw.Draw(border).rounded_rectangle([0,0,CARD_W+15,CARD_H+15], 48, fill=LIME)
    border.alpha_composite(card, (8, 8)); p["card"] = border
    p["label"] = text_img(f"Number {p['n']}", DISP(96), LIME)
    p["brand_i"] = text_img(p["brand"], DISP(150), PAPER)
    p["title_i"] = text_img(p["title"], BODY(48, 600), PAPER)
    tag = text_img(p["tag"], DISP(64, 700), GREY, RUP(64, 700))
    d = ImageDraw.Draw(tag); d.line([(0, tag.height*0.55), (tag.width, tag.height*0.45)], fill=GREY, width=6)
    p["tag_i"] = tag
    p["now_i"] = text_img(p["now"], DISP(132), LIME, RUP(132))
    chip_t = text_img(p["flaw"], BODY(38, 700), INK)
    chip = Image.new("RGBA", (chip_t.width + 92, chip_t.height + 34), (0,0,0,0))
    cd = ImageDraw.Draw(chip); cd.rounded_rectangle([0,0,chip.width-1,chip.height-1], chip.height//2, fill=PAPER)
    cy = chip.height//2; cd.ellipse([26, cy-13, 52, cy+13], outline=RED, width=6)
    chip.alpha_composite(chip_t, (68, 17)); p["chip"] = chip

hook1 = text_img("Branded fits", DISP(170), PAPER)
hook2 = text_img("under ₹1,100?", DISP(170), LIME, RUP(170))
closeup = cover(f"{SITE}/sample/photos/bomber-black-2.webp", W, H)
flaw1 = text_img("One small flaw.", DISP(140), PAPER)
flaw2 = text_img("Shown before you pay.", DISP(110), LIME)
icon = Image.open("icon.png").convert("RGBA")
word = text_img("snagzo", DISP(190, 800), INK)
cta1 = text_img("Original brands. Up to 90% off.", BODY(50, 700), INK)
cta2 = text_img("Link in bio", DISP(110), INK)
cta3 = text_img("Refer a friend: you both get ₹100", BODY(42, 600), INK, RUP(42, 700))
draft = text_img("Draft: sample pieces", BODY(30, 600), (200,204,196))
draft_dark = text_img("Draft: sample pieces", BODY(30, 600), (60,66,58))

# ---------- timeline (seconds) ----------
T_HOOK, T_P = 2.2, 3.0          # hook, then 3 s per piece
T_FLAW = T_HOOK + 3*T_P          # 11.2
T_CTA = T_FLAW + 2.2             # 13.4
T_END = T_CTA + 2.1              # 15.5
CUTS = [T_HOOK + i*T_P for i in range(3)] + [T_FLAW, T_CTA]
N = int(T_END * FPS)

def frame(t):
    f = Image.new("RGBA", (W, H), INK + (255,))
    if t < T_HOOK + 0.25:
        z = 1.0 + 0.06 * (t / T_HOOK)
        hw, hh = int(W*1.12/z), int(H*1.12/z)
        x0, y0 = (hero.width - hw)//2, (hero.height - hh)//2
        bg = hero.crop((x0, y0, x0+hw, y0+hh)).resize((W, H), Image.BILINEAR)
        f.paste(bg.convert("RGBA")); f.alpha_composite(shade)
        paste(f, hook1, W/2, 1380 + 60*(1-ease_out(t/0.35)), alpha=ease_out(t/0.25))
        paste(f, hook2, W/2, 1560 + 60*(1-ease_out((t-0.3)/0.35)), alpha=ease_out((t-0.3)/0.25), scale=1 + 0.15*(1-ease_out_back((t-0.3)/0.4)))
    for i, p in enumerate(PIECES):
        s = T_HOOK + i*T_P; lt = t - s
        if -0.25 <= lt < T_P + 0.25:
            dx = 0
            if lt > T_P - 0.2: dx = -W * ease_in((lt - (T_P - 0.2))/0.45)     # whip out to the left
            paste(f, p["label"], W/2 + dx, 210 - 40*(1-ease_out(lt/0.3)), alpha=ease_out(lt/0.2))
            cy = 830 + 900*(1-ease_out_back(lt/0.55, 1.1))
            paste(f, p["card"], W/2 + dx, cy, scale=0.92 + 0.08*ease_out(lt/0.6))
            paste(f, p["chip"], W/2 + dx - CARD_W/2 + p["chip"].width/2 + 30, cy + CARD_H/2 - 70, alpha=ease_out((lt-0.9)/0.25))
            paste(f, p["brand_i"], W/2 + dx, 1440, alpha=ease_out((lt-0.35)/0.25), scale=1 + 0.2*(1-ease_out_back((lt-0.35)/0.4)))
            paste(f, p["title_i"], W/2 + dx, 1545, alpha=ease_out((lt-0.5)/0.25))
            paste(f, p["tag_i"], W/2 + dx - 210, 1690, alpha=ease_out((lt-0.7)/0.2))
            paste(f, p["now_i"], W/2 + dx + 120, 1680, alpha=ease_out((lt-1.0)/0.15), scale=1 + 0.5*(1-ease_out_back((lt-1.0)/0.35, 2.0)))
    lt = t - T_FLAW
    if -0.05 <= lt < 2.2 + 0.2:
        z = 1.0 + 0.08*ease_out(lt/2.2)
        cw, ch = int(W/z), int(H/z); x0 = int(W*0.5 - cw/2); y0 = int(H*0.487 - ch/2)
        bg = closeup.crop((x0, y0, x0+cw, y0+ch)).resize((W, H), Image.BILINEAR)
        f.paste(bg.convert("RGBA"))
        ov = Image.new("RGBA", (W, H), (13,16,14,110)); f.alpha_composite(ov)
        d = ImageDraw.Draw(f); r = 95; prog = ease_out((lt-0.15)/0.5)
        if prog > 0:
            d.arc([W/2-r, H*0.487-r, W/2+r, H*0.487+r], -90, -90 + 360*prog, fill=RED, width=12)
        paste(f, flaw1, W/2, 360, alpha=ease_out(lt/0.25))
        paste(f, flaw2, W/2, 1620, alpha=ease_out((lt-0.6)/0.25))
    lt = t - T_CTA
    if lt >= 0:
        f.paste(Image.new("RGBA", (W, H), LIME + (255,)), (0, 0))
        k = ease_out_back(lt/0.45)
        paste(f, icon, W/2, 640, scale=0.6 + 0.4*k, alpha=ease_out(lt/0.2))
        paste(f, word, W/2, 880, alpha=ease_out((lt-0.15)/0.25))
        paste(f, cta1, W/2, 1030, alpha=ease_out((lt-0.35)/0.25))
        paste(f, cta2, W/2, 1260 + 40*(1-ease_out((lt-0.55)/0.3)), alpha=ease_out((lt-0.55)/0.25))
        paste(f, cta3, W/2, 1430, alpha=ease_out((lt-0.8)/0.25))
    f.alpha_composite(draft_dark if t >= T_CTA else draft, (40, 60))
    rgb = np.asarray(f.convert("RGB"))
    # motion blur on the whip between pieces
    for c in CUTS[1:4]:
        dt = t - (c - 0.05)
        if -0.2 < dt < 0.25:
            k = int(60 * (1 - abs(dt)/0.25)) | 1
            if k > 3: rgb = cv2.blur(rgb, (k, 1))
    return rgb

ff = subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
                       "-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",OUT], stdin=subprocess.PIPE)
for i in range(N):
    ff.stdin.write(np.ascontiguousarray(frame(i/FPS)).tobytes())
ff.stdin.close(); ff.wait()
print("frames", N, "cuts", CUTS, "end", T_END)
