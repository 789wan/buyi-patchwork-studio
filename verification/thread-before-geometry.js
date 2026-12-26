import { contourPoint, filledSide } from '../src/geometry/outline';
import { clothOutline } from '../src/geometry/cloth';
import { measureContour } from '../src/geometry/paths';
import { seamOutline } from '../src/geometry/inset';
const patchCache = new WeakMap();
const lineCache = new WeakMap();
function remember(cache, source, key, generate) {
    let entries = cache.get(source);
    if (!entries) {
        entries = new Map();
        cache.set(source, entries);
    }
    const hits = entries.get(key);
    if (hits)
        return hits;
    const result = generate();
    if (entries.size >= 12)
        entries.delete(entries.keys().next().value);
    entries.set(key, result);
    return result;
}
function needlePaths() {
    return { stitches: new Path2D(), grooves: new Path2D(), twist: new Path2D(), landings: new Path2D() };
}
function pathVertex(path, index, x, y) {
    if (index === 0)
        path.moveTo(x, y);
    else
        path.lineTo(x, y);
}
function addThread(result, points, width, phase) {
    const pitch = Math.max(2.6, width * 1.18);
    let traveled = 0;
    let nextBand = pitch * (.16 + phase * .40);
    let crown = false;
    for (let index = 0; index < points.length; index++) {
        const { x, y } = points[index];
        pathVertex(result.stitches, index, x, y);
        if (index === 0 || index === points.length - 1) {
            // The yarn enters the cloth just past the visible end of the segment.
            const neighbor = points[index === 0 ? 1 : index - 1];
            const dx = x - neighbor.x, dy = y - neighbor.y;
            const distance = Math.hypot(dx, dy) || 1;
            const cx = x + dx / distance * width * .34, cy = y + dy / distance * width * .34;
            result.landings.moveTo(cx + width * .33, cy);
            result.landings.arc(cx, cy, width * .33, 0, Math.PI * 2);
        }
        if (index === 0 || width < 1.2)
            continue;
        const a = points[index - 1];
        const dx = x - a.x, dy = y - a.y;
        const step = Math.hypot(dx, dy);
        if (!step)
            continue;
        const ux = dx / step, uy = dy / step;
        while (nextBand <= traveled + step) {
            const along = nextBand - traveled;
            const tx = a.x + ux * along, ty = a.y + uy * along;
            const slant = crown ? .20 : .25, span = crown ? .36 : .38;
            const sx = (ux * slant - uy * span) * width, sy = (uy * slant + ux * span) * width;
            const band = crown ? result.twist : result.grooves;
            band.moveTo(tx - sx, ty - sy);
            band.lineTo(tx + sx, ty + sy);
            crown = !crown;
            nextBand += pitch * (crown ? .45 : .55);
        }
        traveled += step;
    }
}
function trace(point, a, b) {
    const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 2.8));
    return Array.from({ length: steps + 1 }, (_, i) => point(a + (b - a) * i / steps));
}
function across(a, b) {
    const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2.8));
    return Array.from({ length: steps + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }));
}
function sewContour(result, contour, thread, cap, closed = false, side = 1, allowance = 0, blanket = false) {
    const { length, path } = contour;
    if (!(length > .1))
        return;
    const point = (distance) => closed
        ? contourPoint(contour, distance) : path.getPointAtLength(Math.max(0, Math.min(distance, length)));
    const offset = (distance, depth) => {
        const center = point(distance);
        const before = point(distance - .55), after = point(distance + .55);
        const h = Math.hypot(after.x - before.x, after.y - before.y) || 1;
        return { x: center.x + (before.y - after.y) / h * depth, y: center.y + (after.x - before.x) / h * depth };
    };
    const { kind, width } = thread;
    const gap = kind === 'running' && thread.gap > 0 ? thread.gap + width * .72 : thread.gap;
    const target = kind === 'satin' ? width * .82 : kind === 'overcast' ? thread.length * .63 : thread.length;
    const count = Math.min(cap, Math.max(1, Math.round((length + (closed ? 0 : gap)) / (target + gap))));
    const unit = length / (target * count + gap * (closed ? count : count - 1));
    const step = (target + gap) * unit;
    const visible = target * unit;
    for (let index = 0; index < count; index++) {
        const start = index * step;
        const end = !closed && index === count - 1 ? length : start + visible;
        let threadPoints;
        let strandWidth = width;
        if (blanket) {
            const a = offset(start, thread.length * .7 * side);
            const b = offset(start, 0);
            addThread(result, [...across(a, b), ...trace(point, start, Math.min(start + step, length)).slice(1)], width, (index * .618) % 1);
            continue;
        }
        switch (kind) {
            case 'satin': {
                const mid = start + visible * .52;
                const reach = thread.length * .5;
                const outer = allowance ? Math.min(reach, allowance * .7) : reach;
                threadPoints = across(offset(mid - step * .22, -outer * side), offset(mid + step * .22, reach * side));
                strandWidth = width * .75;
                break;
            }
            case 'overcast': {
                const reach = thread.length * .40;
                const outer = allowance ? Math.min(reach, allowance * .63) : reach;
                threadPoints = across(offset(start, reach * side), offset(end, -outer * side));
                break;
            }
            case 'chain': {
                const spread = Math.max(width * .86, Math.min(visible * .30, width * 1.8));
                threadPoints = Array.from({ length: 17 }, (_, part) => {
                    const angle = part * Math.PI / 8;
                    const x = .5 - Math.cos(angle) * .5;
                    return offset(start + (end - start) * x, Math.sin(angle) * spread * (.73 + x * .39));
                });
                strandWidth = width * .82;
                break;
            }
            case 'stem': {
                const tail = closed ? end + step * .48 : Math.min(length, end + step * .48);
                const steps = Math.max(4, Math.ceil((tail - start) / 2));
                threadPoints = Array.from({ length: steps + 1 }, (_, i) => {
                    const t = i / steps;
                    return offset(start + (tail - start) * t, Math.sin(Math.PI * t) * width * .52 * side);
                });
                break;
            }
            case 'back':
                threadPoints = trace(point, end, start);
                break;
            case 'running':
                threadPoints = trace(point, start, end);
                break;
        }
        addThread(result, threadPoints, strandWidth, (index * .618) % 1);
    }
}
function styleKey(thread) {
    return `${thread.kind}/${thread.width}/${thread.length}/${thread.gap}`;
}
export function patchNeedles(shape, rule, thread) {
    return remember(patchCache, shape, `${rule}/${thread.inset}/${styleKey(thread)}`, () => {
        const result = needlePaths();
        const outline = seamOutline(shape, rule, thread.inset);
        const seamRule = thread.inset ? 'nonzero' : rule;
        for (const contour of outline.contours) {
            if (contour.length < 3)
                continue;
            const side = filledSide(outline, seamRule, contour);
            if (side)
                sewContour(result, contour, thread, Math.max(1, Math.floor(900 / outline.contours.length)), true, side, outline.inset);
        }
        return result;
    });
}
export function openNeedles(contours, thread) {
    const result = needlePaths();
    for (const contour of contours)
        sewContour(result, contour, thread, Math.max(1, Math.floor(900 / contours.length)));
    return result;
}
export function lineNeedles(shape, thread) {
    return remember(lineCache, shape, styleKey(thread), () => openNeedles(shape.contours, thread));
}
const boardStitches = new WeakMap();
export function artboardNeedles(artboard) {
    const finish = artboard.finish;
    if (!finish)
        return undefined;
    const cached = boardStitches.get(artboard);
    if (cached)
        return cached;
    const cloth = clothOutline(artboard);
    const d = `M 0 0 H ${artboard.width} V ${artboard.height} H 0 Z`;
    const shape = { path: cloth?.path ?? new Path2D(d), contours: [cloth?.edge ?? measureContour(d)],
        width: artboard.width, height: artboard.height };
    const thread = finish.stitch;
    const inset = Math.max(1, thread.inset);
    let result;
    if (finish.mode === 'blanket') {
        result = needlePaths();
        const outline = seamOutline(shape, 'nonzero', inset);
        for (const contour of outline.contours) {
            const side = filledSide(outline, 'nonzero', contour);
            sewContour(result, contour, { ...thread, kind: 'running' }, 1400, true, side, 0, true);
        }
    }
    else {
        result = patchNeedles(shape, 'nonzero', { ...thread,
            kind: finish.mode === 'wrap' ? 'overcast' : thread.kind,
            inset: finish.mode === 'wrap' ? inset + thread.length * .4 : inset,
        });
    }
    boardStitches.set(artboard, result);
    return result;
}
