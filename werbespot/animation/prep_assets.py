import os, glob
from PIL import Image
C = '../cap'; A = 'assets'
def save(im, path, q=90):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith('.jpg'): im.convert('RGB').save(path, quality=q, subsampling=0)
    else: im.save(path)
def seq(src, dst, size=None, crop=None, ext='jpg'):
    fs = sorted(glob.glob(f'{C}/{src}/[0-9t]*.png'))
    for i, f in enumerate(fs):
        im = Image.open(f)
        if crop: im = im.crop(crop(im))
        if size: im = im.resize((size, round(im.height * size / im.width)), Image.LANCZOS)
        save(im, f'{A}/{dst}/{i:03d}.{ext}')
    return len(fs)
print('gate', seq('gate', 'gate', 1230))
print('pad', seq('pad', 'pad', 1640))
# page canvases: keep the top 60% (where the writing is), 1600 wide
top = lambda im: (0, 0, im.width, int(im.height * 0.42))
print('style', seq('style', 'style', 1600, top))
print('mess', seq('mess', 'mess', 1600, top))
print('mindmap', seq('mindmap', 'mindmap', 1500, lambda im: (0, 0, im.width, int(im.width * 1.0))))
print('timeline', seq('timeline', 'timeline', 1500, lambda im: (0, 0, im.width, int(im.width * 0.62))))
print('table', seq('table', 'table', 1500, lambda im: (0, 0, im.width, int(im.width * 0.62))))
print('slider', seq('slider', 'slider', 1200, ext='png'))
for n in ['a_empty', 'b_loaded', 'c_full']: save(Image.open(f'{C}/wsui/{n}.png'), f'{A}/wsui/{n}.jpg', 92)
fs = sorted(glob.glob(f'{C}/wsui/t*.png'))
for i, f in enumerate(fs): save(Image.open(f), f'{A}/wsui/t{i:03d}.jpg', 90)
print('wsui typing', len(fs))
for i in range(5): save(Image.open(f'{C}/wsprog/{i:03d}.png'), f'{A}/wsprog/{i:03d}.jpg', 92)
for n in ['export', 'tabs', 'pen', 'ink', 'topbar']: save(Image.open(f'{C}/bars/{n}.png'), f'{A}/bars/{n}.png')
save(Image.open(f'{C}/charset/grid.png'), f'{A}/charset.png')
save(Image.open(f'{C}/ui/write.png'), f'{A}/ui_write.jpg', 92)
for n in ['gn']: save(Image.open(f'{C}/tabsui/{n}.png'), f'{A}/{n}.png')
print(Image.open(f'{C}/pad/000.png').size, open(f'{C}/pad/box.json').read())
