"""Build local teaching assets and independently computed OpenCV replay data."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / 'public' / 'samples'
OUT.mkdir(parents=True, exist_ok=True)
RNG = np.random.default_rng(42)


def write(name, image):
    if not cv2.imwrite(str(OUT / name), image):
        raise OSError(f'Could not write {name}')


def save_json(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def font(size):
    windows = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts' / 'msyh.ttc'
    return ImageFont.truetype(os.environ.get('CV_SAMPLE_FONT', str(windows)), size)


def handout():
    page = Image.new('RGB', (640, 440), '#2b3a37')
    draw = ImageDraw.Draw(page)
    draw.rectangle((46, 30, 594, 410), fill='#e6e4d7')
    draw.rectangle((70, 54, 570, 111), fill='#285451')
    draw.text((88, 64), '视觉实验记录', font=font(26), fill='#f1f0df')
    draw.text((459, 76), 'LAB / 01', font=font(15), fill='#fff4d7')
    draw.text((70, 132), '图像中的亮度与结构', font=font(24), fill='#203232')
    draw.text((70, 175), '记录同一像素在滤波前后的变化。', font=font(17), fill='#485954')
    draw.text((70, 206), '旋正页面后，尝试从阴影里提取字迹。', font=font(17), fill='#485954')
    for i in range(6):
        x = 74 + i * 24
        draw.rectangle((x, 256, x + 12, 305), fill='#203232')
    for i, color in enumerate(['#db5b40', '#168b73', '#cb9b46', '#3d6790']):
        x = 262 + i * 66
        draw.rectangle((x, 248, x + 58, 306), fill=color)
    draw.line((70, 330, 568, 330), fill='#7b8c80', width=1)
    draw.text((70, 346), 'QINGDAO  /  PIXEL STUDY', font=font(15), fill='#304a46')
    draw.text((466, 345), 'A–031', font=font(18), fill='#304a46')
    write('handout-clean.jpg', cv2.cvtColor(np.array(page), cv2.COLOR_RGB2BGR))
    canvas = cv2.cvtColor(np.array(page), cv2.COLOR_RGB2BGR)
    tilt = cv2.getRotationMatrix2D((319.5, 219.5), -7, 1)
    canvas = cv2.warpAffine(canvas, tilt, (640, 440), borderValue=(52, 57, 48))
    shade = np.linspace(.43, .87, 640)[None, :, None] * np.linspace(1, .82, 440)[:, None, None]
    canvas = np.uint8(canvas * shade)
    noise = RNG.random(canvas.shape[:2])
    canvas[noise < .013] = 0
    canvas[noise > .987] = 245
    write('handout.jpg', canvas)
    sign = Image.new('RGB', (640, 400), '#d2d8d0')
    pen = ImageDraw.Draw(sign)
    pen.rectangle((56, 76, 584, 325), fill='#184944')
    pen.rectangle((69, 89, 571, 312), outline='#e4e3d5', width=2)
    pen.text((100, 114), '教学区  /  C 区', font=font(40), fill='#ece9d6')
    pen.text((102, 178), 'BUILDING   03', font=font(26), fill='#b6d4c7')
    for i, color in enumerate(['#df6932', '#2b9b40', '#2f89b0']):
        pen.rectangle((102 + 139 * i, 233, 218 + 139 * i, 270), fill=color)
    img = cv2.cvtColor(np.asarray(sign), cv2.COLOR_RGB2BGR)
    write('sign.jpg', img)
    write('sign-dark.jpg', np.uint8(img * .42))


def synthetic():
    master = np.full((680, 1040, 3), (190, 207, 198), np.uint8)
    for i in range(310):
        x, y = (int(v) for v in RNG.integers([8, 8], [1032, 672]))
        color = tuple(int(v) for v in RNG.integers(12, 215, 3))
        if i % 3:
            cv2.circle(master, (x, y), i % 12 + 2, color, i % 3 + 1, cv2.LINE_AA)
        else:
            cv2.line(master, (x, y), (x + i % 27, y - i % 23), color, 2, cv2.LINE_AA)
    for index, (x, y) in enumerate((x, y) for y in (100, 235, 370, 505, 615) for x in (115, 290, 465, 640, 815, 974)):
        cv2.rectangle(master, (x - 32, y - 24), (x + 36, y + 6), (32, 65, 55), -1)
        cv2.putText(master, f'{index + 1:02}', (x - 21, y), cv2.FONT_HERSHEY_SIMPLEX, .75, (237, 241, 222), 2, cv2.LINE_AA)
    warp = np.array([[1.018, -.019, 12.1], [.014, .989, 13.3], [.000051, -.000035, 1.]])
    warped = cv2.warpPerspective(master, warp, (1100, 740))
    views = []
    for name, raster, matrix, (x, y, w, h) in [
        ('a', master, np.eye(3), (45, 50, 800, 560)),
        ('b', warped, warp, (170, 46, 800, 560)),
    ]:
        size = (720, 504)
        sx, sy = size[0] / w, size[1] / h
        mapping = np.array([[sx, 0, sx * (.5 - x) - .5], [0, sy, sy * (.5 - y) - .5], [0, 0, 1]]) @ matrix
        write(f'synthetic-{name}.jpg', cv2.resize(raster[y:y+h, x:x+w], size, interpolation=cv2.INTER_AREA))
        views.append({'crop': [x, y, w, h], 'size': list(size), 'matrix': mapping.tolist()})
    a, b = (np.asarray(view['matrix']) for view in views)
    points = np.float64([(x, y) for y in (146, 322, 526) for x in (252, 423, 594, 766)])
    projected = lambda h: cv2.perspectiveTransform(points[None, :, :], h)[0].tolist()
    save_json('synthetic-truth.json', {'pixelCenters': 'integer', 'A': views[0], 'B': views[1], 'BtoA': (a @ np.linalg.inv(b)).tolist(),
        'points': [{'master': p, 'a': q, 'b': r} for p, q, r in zip(points.tolist(), projected(a), projected(b))]})


def resized(path, maximum=960):
    data = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)
    if data is None:
        raise ValueError(f'Cannot read {path}')
    scale = min(1, maximum / max(data.shape[:2]))
    return cv2.resize(data, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)


def campus(source, alternate, other):
    # A second view is optional for regeneration from a single licensed wide photograph.
    if alternate:
        a, b = resized(source), resized(alternate)
    else:
        src = resized(source, 1300)
        width = src.shape[1]
        a, b = src[:, :round(width * .74)], src[:, round(width * .26):]
    for name, raster in [('a', a), ('b', b)]:
        write(f'campus-01-{name}.jpg', raster)
    src = resized(source)
    height, width = src.shape[:2]
    window = src[round(height * .26):round(height * .66), round(width * .31):round(width * .53)]
    repeats = np.tile(window, (2, 5, 1))
    h, w = repeats.shape[:2]
    region = np.s_[:h, :round(w * .72)]
    write('repeat-a.jpg', cv2.resize(repeats[region], (720, 400)))
    repeats = cv2.warpAffine(repeats, np.float32([[1, .015, -w * .24], [0, 1, 1]]), (w, h))
    write('repeat-b.jpg', cv2.resize(repeats[region], (720, 400)))
    write('no-overlap-a.jpg', a)
    write('no-overlap-b.jpg', resized(other) if other else cv2.imread(str(OUT / 'sign.jpg')))


def edge_replay():
    src = cv2.imread(str(OUT / 'campus-01-a.jpg'), cv2.IMREAD_GRAYSCALE)
    src = cv2.resize(src, None, fx=640 / max(src.shape), fy=640 / max(src.shape), interpolation=cv2.INTER_AREA)
    smooth = cv2.GaussianBlur(src, (5, 5), 1.1)
    gx = cv2.Sobel(smooth, cv2.CV_32F, 1, 0)
    gy = cv2.Sobel(smooth, cv2.CV_32F, 0, 1)
    magnitude, angles = cv2.cartToPolar(gx, gy, angleInDegrees=True)
    angles = (np.rint(angles / 45).astype(np.int32) % 4)
    thin = np.zeros_like(magnitude)
    neighbors = [(0, 1), (1, 1), (1, 0), (1, -1)]
    for index, (y, x) in enumerate(neighbors):
        left, right = (np.roll(magnitude, (sign * y, sign * x), axis=(0, 1)) for sign in (-1, 1))
        mask = (angles == index) & (magnitude >= left) & (magnitude >= right)
        thin[mask] = magnitude[mask]
    thin[[0, -1], :] = 0
    thin[:, [0, -1]] = 0
    weak = thin >= 55
    strong = thin >= 130
    _, components = cv2.connectedComponents(weak.astype(np.uint8), connectivity=8)
    retained = np.isin(components, np.unique(components[strong])) & weak
    display = lambda a: np.uint8(np.clip(np.abs(a) / 3, 0, 255))
    for name, raster in {'gray': src, 'smooth': smooth, 'gx': display(gx), 'gy': display(gy),
                         'magnitude': display(magnitude), 'thin': display(thin),
                         'classified': weak.astype(np.uint8) * 90 + strong.astype(np.uint8) * 165,
                         'edges': retained.astype(np.uint8) * 255}.items():
        write(f'edge-{name}.png', raster)


def panorama(a, b, matrix):
    corners = np.float32([[0, 0], [b.shape[1]-1, 0], [b.shape[1]-1, b.shape[0]-1], [0, b.shape[0]-1]])
    mapped = cv2.perspectiveTransform(corners[None], matrix)[0]
    lo = np.floor(np.minimum(mapped.min(axis=0), [0, 0])).astype(int)
    hi = np.ceil(np.maximum(mapped.max(axis=0), [a.shape[1]-1, a.shape[0]-1])).astype(int)
    size = hi - lo + 1
    area = abs(cv2.contourArea(mapped))
    if size.min() < 2 or size.max() > 2600 or area < .15 * b.shape[0] * b.shape[1] or not cv2.isContourConvex(mapped):
        return None
    x, y = map(int, -lo)
    translation = np.array([[1., 0, x], [0, 1., y], [0, 0, 1.]])
    warped = cv2.warpPerspective(b, translation @ matrix, tuple(size))
    mask = cv2.warpPerspective(np.full(b.shape[:2], 255, np.uint8), translation @ matrix, tuple(size), flags=cv2.INTER_NEAREST)
    canvas = warped.copy()
    block = np.s_[y:y+a.shape[0], x:x+a.shape[1]]
    canvas[block] = np.where(mask[block][:, :, None] > 0, cv2.addWeighted(warped[block], .5, a, .5, 0), a)
    return warped, canvas, [x, y]


def replay(sample):
    cv2.setRNGSeed(42)
    a, b = (cv2.imread(str(OUT / f'{sample}-{suffix}.jpg')) for suffix in ('a', 'b'))
    orb = cv2.ORB_create(1800, fastThreshold=12)
    ka, da = orb.detectAndCompute(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), None)
    kb, db = orb.detectAndCompute(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), None)
    pairs = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(db, da, k=2) if da is not None and db is not None else []
    good = [pair[0] for pair in pairs if len(pair) == 2 and pair[0].distance < .75 * pair[1].distance]
    ax = np.float32([ka[m.trainIdx].pt for m in good])
    bx = np.float32([kb[m.queryIdx].pt for m in good])
    matrix, mask = cv2.findHomography(bx, ax, cv2.RANSAC, 3, maxIters=2000, confidence=.995) if len(good) >= 4 else (None, None)
    flags = mask.ravel().astype(bool).tolist() if mask is not None else [False] * len(good)
    occupied = len({(int(p[0] // 12), int(p[1] // 12)) for p, inside in zip(ax, flags) if inside})
    output = {'keyA': [list(p.pt) for p in ka], 'keyB': [list(p.pt) for p in kb], 'candidates': sum(len(p) == 2 for p in pairs),
              'matches': [{'a': p, 'b': q, 'inlier': f} for p, q, f in zip(ax.tolist(), bx.tolist(), flags)],
              'inliers': sum(flags), 'homography': None, 'offset': None, 'failure': ''}
    if len(good) < 4:
        output['failure'] = '比值筛选后不足 4 条对应，无法估计单应性。'
    elif matrix is None or sum(flags) < 12 or sum(flags) / len(good) < .28 or occupied < 8:
        output['failure'] = 'RANSAC 内点数量、比例或空间分布不足，停止拼接。'
    else:
        result = panorama(a, b, matrix)
        if result:
            warped, blended, offset = result
            write(f'{sample}-warp.jpg', warped)
            write(f'{sample}-blend.jpg', blended)
            output.update(homography=matrix.ravel().tolist(), offset=offset,
                          size=[warped.shape[1], warped.shape[0]], warp=f'{sample}-warp.jpg', blend=f'{sample}-blend.jpg')
        else:
            output['failure'] = '投影范围或四边形异常，停止拼接。'
    save_json(f'{sample}-replay.json', output)
    print(sample, len(ka), len(kb), len(good), sum(flags), output['failure'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('campus', type=Path)
    parser.add_argument('--alternate', type=Path)
    parser.add_argument('--other', type=Path)
    args = parser.parse_args()
    handout()
    synthetic()
    campus(args.campus, args.alternate, args.other)
    edge_replay()
    for sample in ('campus-01', 'synthetic', 'repeat', 'no-overlap'):
        replay(sample)


if __name__ == '__main__':
    main()
