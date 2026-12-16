"""Generate the sample cover used by the workbench's publishing drill."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
W, H = 1200, 1600
PAPER = "#F3EADB"
INK = "#1F2C29"
CORAL = "#D95045"
TEAL = "#287C74"
MUTED = "#6F746A"


def font(size, bold=False):
    candidates = [
        Path("C:/Windows/Fonts/msyhbd.ttc" if bold else "C:/Windows/Fonts/msyh.ttc"),
        Path("C:/Windows/Fonts/simhei.ttf"),
        Path("C:/Windows/Fonts/simsun.ttc"),
    ]
    for candidate in candidates:
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size)
    return ImageFont.load_default()


img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)

# Structured margins, warm paper, one coral accent, one teal mark.
d.rectangle((0, 0, 26, H), fill=INK)
d.rectangle((84, 118, 176, 130), fill=CORAL)
d.text((84, 154), "TEAM CONTENT DESK  /  PUBLISH DRILL", font=font(30, True), fill=TEAL)

d.text((84, 330), "做自媒体", font=font(172, True), fill=INK)
d.text((84, 530), "第 180 天", font=font(172, True), fill=INK)
d.rectangle((84, 770, 345, 796), fill=CORAL)

d.text((84, 880), "数据最差的一条，", font=font(66, True), fill=INK)
d.text((84, 975), "反而涨粉最多。", font=font(66, True), fill=INK)

d.line((84, 1175, 1116, 1175), fill="#C9BDA8", width=2)
d.text((84, 1220), "180 天复盘  ·  选题 / 开头 / 复盘", font=font(40), fill=MUTED)
d.text((84, 1300), "把选题缩到一个人群，把开头换成一句实话，", font=font(38), fill=MUTED)
d.text((84, 1360), "把发布后的复盘写下来。", font=font(38), fill=MUTED)

d.text((84, 1490), "发布演练用封面 · 仅自己可见", font=font(28), fill=CORAL)
d.ellipse((1000, 1440, 1116, 1556), fill=TEAL)
d.polygon([(1038, 1474), (1038, 1508), (1072, 1491)], fill=PAPER)

out = HERE / "sample-cover.png"
img.save(out, optimize=True)
print(out)
