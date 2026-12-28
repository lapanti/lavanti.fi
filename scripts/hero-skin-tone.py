"""Skin-only colour normalisation for the split-hero subject layer.

Called by generate-hero-treatments.mts. Scales chroma and rotates hue in CIELAB,
but only through a soft mask of skin-coloured pixels, so the white shirt and the
navy jacket keep the source photo's colours. A whole-layer channel gain cannot do
this: warming the skin that way turns the shirt yellow.

Usage: hero-skin-tone.py IN.png OUT.png CHROMA HUE_DEG LIGHTNESS
  CHROMA     chroma multiplier inside the mask (1 = unchanged)
  HUE_DEG    CIELAB hue rotation in degrees (negative = toward red)
  LIGHTNESS  L* multiplier inside the mask (1 = unchanged)
"""

import sys

import numpy as np
from PIL import Image, ImageFilter

# Skin mask bounds, as (zero, full) smoothstep edges.
HUE_LOW = (20.0, 35.0)  # degrees; below this is red/magenta
HUE_HIGH = (105.0, 90.0)  # degrees; above this is yellow-green
CHROMA_EDGE = (3.0, 8.0)  # excludes neutral fabric and blown highlights
LIGHT_EDGE = (25.0, 45.0)  # excludes dark hair and deep shadow
# Scaled chroma is compressed between the knee and the cap so already-red
# cheeks and ears do not oversaturate when pale foreheads are lifted.
CHROMA_KNEE = 34.0
CHROMA_CAP = 46.0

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


def tone(rgb, chroma_gain, hue_deg, lightness_gain):
    """rgb: float32 (H, W, 3) in 0..1 → toned float32 (H, W, 3)."""
    light, a, b = srgb_to_lab(rgb)
    mask = skin_mask(light, a, b)
    # Feather the mask so the tone has no hard edge at hairline or collar.
    radius = max(1.0, rgb.shape[1] / 600.0)
    feathered = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    mask = np.asarray(feathered, dtype=np.float32) / 255.0

    chroma = np.hypot(a, b)
    scaled = chroma * chroma_gain
    span = CHROMA_CAP - CHROMA_KNEE
    scaled = np.where(scaled > CHROMA_KNEE, CHROMA_KNEE + span * np.tanh((scaled - CHROMA_KNEE) / span), scaled)
    scaled = np.maximum(scaled, chroma) if chroma_gain >= 1 else scaled
    new_chroma = chroma + (scaled - chroma) * mask
    new_hue = np.arctan2(b, a) + np.radians(hue_deg) * mask
    new_light = light * (1.0 + (lightness_gain - 1.0) * mask)
    return lab_to_srgb(new_light, new_chroma * np.cos(new_hue), new_chroma * np.sin(new_hue))


def main():
    src, dst = sys.argv[1], sys.argv[2]
    chroma_gain, hue_deg, lightness_gain = (float(v) for v in sys.argv[3:6])
    img = Image.open(src).convert("RGBA")
    data = np.asarray(img, dtype=np.float32) / 255.0
    out = tone(data[..., :3], chroma_gain, hue_deg, lightness_gain)
    rgba = np.concatenate([out, data[..., 3:]], axis=-1)
    Image.fromarray((rgba * 255.0 + 0.5).astype(np.uint8), "RGBA").save(dst)


if __name__ == "__main__":
    main()
