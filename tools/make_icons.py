# 產生 PWA 圖示：深咖啡底＋牛皮紙集點卡（打孔格，最後一格紅色印章）
import os
from PIL import Image, ImageDraw

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
os.makedirs(out, exist_ok=True)


def draw(size, pad):
    s = 4 * size
    im = Image.new('RGB', (s, s), '#3B2A1E')
    d = ImageDraw.Draw(im)
    x0, x1 = pad * s, (1 - pad) * s
    w = x1 - x0
    cy0, cy1 = s / 2 - w * .36, s / 2 + w * .36
    d.rounded_rectangle([x0, cy0, x1, cy1], radius=w * .08, fill='#D7BC8C')
    d.rounded_rectangle([x0 + w * .04, cy0 + w * .04, x1 - w * .04, cy1 - w * .04], radius=w * .05, outline='#8E6C3A', width=int(s * .006))
    r = w * .1
    for row in range(2):
        for col in range(3):
            cx = x0 + w * (.22 + col * .28)
            cy = s / 2 + (row - .5) * w * .3
            last = row == 1 and col == 2
            if last:
                d.ellipse([cx - r * 1.15, cy - r * 1.15, cx + r * 1.15, cy + r * 1.15], fill='#C2372B')
                d.ellipse([cx - r * .75, cy - r * .75, cx + r * .75, cy + r * .75], outline='#FFF4DF', width=int(s * .008))
            else:
                d.ellipse([cx - r, cy - r, cx + r, cy + r], fill='#F4E7CC', outline='#8E6C3A', width=int(s * .007))
                # 已蓋章的小星點
                rr = r * .32
                d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill='#8E6C3A')
    return im.resize((size, size), Image.LANCZOS)


draw(192, .08).save(os.path.join(out, 'icon-192.png'))
draw(512, .08).save(os.path.join(out, 'icon-512.png'))
draw(512, .18).save(os.path.join(out, 'icon-maskable-512.png'))
print('ok')
