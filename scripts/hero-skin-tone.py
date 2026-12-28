"""Colour normalisation for the split-hero subject layer.

Called by generate-hero-treatments.mts on the matted subject. Two steps, both in
CIELAB:

1. Skin, through a soft mask of skin-coloured pixels: chroma is pulled toward a
   target and hue rotated onto a target, both measured from the photo's own
   skin, so no per-photo tuning is needed. The pull is a power curve rather than
   a multiplier, which evens the skin out: pale highlights gain more than
   already-red cheeks. The white shirt and navy jacket fall outside the mask. A
   whole-layer channel gain cannot do this: warming the skin that way turns the
   shirt yellow.
2. The whole subject: a tone curve that rolls off highlights and deepens
   shadows, matching the front-page reference's contrast (shirt white near
   L* 94 with fabric detail, near-black jacket).

Usage: hero-skin-tone.py IN.png OUT.png TARGET_CHROMA TARGET_HUE LIGHTNESS
  TARGET_CHROMA  mean skin chroma to reach
  TARGET_HUE     mean skin hue to reach, CIELAB degrees
  LIGHTNESS      L* multiplier inside the skin mask (1 = unchanged)
"""

import sys

import numpy as np
from PIL import Image, ImageFilter

# Skin mask bounds, as (zero, full) smoothstep edges.
HUE_LOW = (20.0, 35.0)  # degrees; below this is red/magenta
HUE_HIGH = (105.0, 90.0)  # degrees; above this is yellow-green
CHROMA_EDGE = (3.0, 8.0)  # excludes neutral fabric and blown highlights
LIGHT_EDGE = (25.0, 45.0)  # excludes dark hair and deep shadow
# Pixels that count as skin proper when measuring the photo's own mean.
CORE_MASK = 0.6
CORE_LIGHT = 55.0  # above the beard
# Exponent of the chroma pull: 1 is a plain multiplier, lower evens more.
CHROMA_GAMMA = 0.6
# Share of each pixel's hue offset from the photo's mean that survives: below 1
# evens hue, so a face redder than the hands does not overshoot the target.
HUE_SPREAD = 0.7
# Pulled chroma is compressed between the knee and the cap.
CHROMA_KNEE = 34.0
CHROMA_CAP = 46.0
# Subject tone curve: L* above the knee is scaled by the slope; L* below the
# shadow pivot is lowered by up to SHADOW_DEPTH (quadratic, full depth at 0).
HIGHLIGHT_KNEE = 86.0
HIGHLIGHT_SLOPE = 0.6
SHADOW_PIVOT = 40.0
SHADOW_DEPTH = 6.0

_M = np.array(
    [[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]],
    dtype=np.float32,
)
_WHITE = np.array([0.95047, 1.0, 1.08883], dtype=np.float32)


def srgb_to_lab(rgb):
    """rgb: float32 array (..., 3) in 0..1 → (L, a, b) arrays."""
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    xyz = lin @ _M.T / _WHITE
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16.0 / 116.0)
    return 116.0 * f[..., 1] - 16.0, 500.0 * (f[..., 0] - f[..., 1]), 200.0 * (f[..., 1] - f[..., 2])


def lab_to_srgb(light, a, b):
    fy = (light + 16.0) / 116.0
    f = np.stack([fy + a / 500.0, fy, fy - b / 200.0], axis=-1)
    xyz = np.where(f > 0.206893, f**3, (f - 16.0 / 116.0) / 7.787) * _WHITE
    lin = np.clip(xyz @ np.linalg.inv(_M).T, 0.0, 1.0)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


def _smoothstep(x, zero, full):
    t = np.clip((x - zero) / (full - zero), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def skin_mask(light, a, b):
    """Soft 0..1 mask of skin-coloured pixels, unblurred."""
    hue = np.degrees(np.arctan2(b, a))
    chroma = np.hypot(a, b)
    return (
        _smoothstep(hue, *HUE_LOW)
        * _smoothstep(hue, *HUE_HIGH)
        * _smoothstep(chroma, *CHROMA_EDGE)
        * _smoothstep(light, *LIGHT_EDGE)
    )


def tone_curve(light):
    """Subject-wide L* curve: highlight roll-off and deeper shadows."""
    rolled = np.where(light > HIGHLIGHT_KNEE, HIGHLIGHT_KNEE + (light - HIGHLIGHT_KNEE) * HIGHLIGHT_SLOPE, light)
    depth = np.clip(1.0 - rolled / SHADOW_PIVOT, 0.0, 1.0) ** 2 * SHADOW_DEPTH
    return np.maximum(rolled - depth, 0.0)


def tone(rgb, alpha, target_chroma, target_hue, lightness_gain):
    """rgb: float32 (H, W, 3) in 0..1, alpha: float32 (H, W) → toned (H, W, 3)."""
    light, a, b = srgb_to_lab(rgb)
    mask = skin_mask(light, a, b)
    chroma = np.hypot(a, b)
    hue = np.arctan2(b, a)

    core = (mask > CORE_MASK) & (light > CORE_LIGHT) & (alpha > 0.5)
    if core.sum() > 1000:
        pivot = float(chroma[core].mean())
        mean_hue = float(np.degrees(np.arctan2(b[core].mean(), a[core].mean())))
        # Feather the mask so the tone has no hard edge at hairline or collar.
        radius = max(1.0, rgb.shape[1] / 600.0)
        feathered = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
        mask = np.asarray(feathered, dtype=np.float32) / 255.0

        pulled = target_chroma * (np.maximum(chroma, 1e-3) / pivot) ** CHROMA_GAMMA
        span = CHROMA_CAP - CHROMA_KNEE
        pulled = np.where(pulled > CHROMA_KNEE, CHROMA_KNEE + span * np.tanh((pulled - CHROMA_KNEE) / span), pulled)
        chroma = chroma + (pulled - chroma) * mask
        evened = np.radians(target_hue) + (hue - np.radians(mean_hue)) * HUE_SPREAD
        hue = hue + (evened - hue) * mask
        light = light * (1.0 + (lightness_gain - 1.0) * mask)

    return lab_to_srgb(tone_curve(light), chroma * np.cos(hue), chroma * np.sin(hue))


def main():
    src, dst = sys.argv[1], sys.argv[2]
    target_chroma, target_hue, lightness_gain = (float(v) for v in sys.argv[3:6])
    img = Image.open(src).convert("RGBA")
    data = np.asarray(img, dtype=np.float32) / 255.0
    out = tone(data[..., :3], data[..., 3], target_chroma, target_hue, lightness_gain)
    rgba = np.concatenate([out, data[..., 3:]], axis=-1)
    Image.fromarray((rgba * 255.0 + 0.5).astype(np.uint8), "RGBA").save(dst)


if __name__ == "__main__":
    main()
