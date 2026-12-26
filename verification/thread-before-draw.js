import { burlapTileFor } from '../src/assets/burlap';
import { texturePattern } from '../src/render/texture';
import { fabricTile } from '../src/assets/check';
import { clothOutline } from '../src/geometry/cloth';
import { drawClothFringe } from '../src/render/clothSurface';
import { prepareLine, prepareMotif } from '../src/geometry/paths';
import { artboardNeedles, lineNeedles, patchNeedles } from './thread-before-geometry.js';
import { drawFray, dyedThread } from '../src/render/fray';
import { isStitchedLine, isPatch } from '../src/editor/model';
import { modeSettings, presentationStitch } from '../src/editor/presentation';
import { embroideryGeometry } from '../src/geometry/embroidery';
import { resolvedFill } from '../src/geometry/inset';
const occlusionCache = new WeakMap();
const substrate = document.createElement('canvas');
substrate.width = substrate.height = 24;
const weave = substrate.getContext('2d');
for (let row = 0; row < 24; row++) {
    for (let column = 0; column < 24; column++) {
        const light = (row % 3 === 0) !== (column % 3 === 0);
        weave.fillStyle = light ? 'rgba(255,255,255,.25)' : 'rgba(81,61,39,.055)';
        weave.fillRect(column, row, 1, 1);
    }
}
export function drawArtboard(context, artboard, textiles, tiles, shadow = false) {
    const cloth = clothOutline(artboard);
    const textile = textiles.find(({ id }) => id === artboard.textileId);
    const tile = artboard.fill === 'burlap' ? burlapTileFor(artboard.background)
        : !artboard.fill && textile ? tiles.get(textile.tile) : undefined;
    context.save();
    if (shadow) {
        const scale = Math.hypot(context.getTransform().a, context.getTransform().b);
        context.shadowColor = 'rgba(51,42,25,.29)';
        context.shadowBlur = 15 * scale;
        context.shadowOffsetY = 7 * scale;
    }
    context.fillStyle = artboard.background;
    if (cloth)
        context.fill(cloth.path);
    else
        context.fillRect(0, 0, artboard.width, artboard.height);
    context.shadowColor = 'transparent';
    const scale = artboard.textureScale ?? 1;
    const burlap = artboard.fill === 'burlap' || artboard.textileId === 'burlap-light';
    const transform = new DOMMatrix().scale(tile ? (burlap ? scale * .91 : scale) : 1);
    const pattern = artboard.fill === 'solid' ? null : texturePattern(context, tile ?? substrate, transform);
    if (pattern) {
        context.fillStyle = pattern;
        if (cloth)
            context.fill(cloth.path);
        else
            context.fillRect(0, 0, artboard.width, artboard.height);
    }
    if (cloth && artboard.edge !== 'clean')
        drawClothFringe(context, cloth.edge, tile ? dyedThread(tile) : artboard.fill === 'solid' ? artboard.background : undefined);
    const border = artboardNeedles(artboard);
    if (border && artboard.finish) {
        context.save();
        if (cloth)
            context.clip(cloth.path);
        else {
            context.beginPath();
            context.rect(0, 0, artboard.width, artboard.height);
            context.clip();
        }
        paintNeedles(context, border, { ...artboard.finish.stitch,
            kind: artboard.finish.mode === 'sewn' ? artboard.finish.stitch.kind : 'running' });
        context.restore();
    }
    context.restore();
}
export function drawPatch(context, patch, motif, textile, tiles) {
    const shape = prepareMotif(motif);
    const color = patch.fabric.color ?? '#aa926e';
    const tile = patch.fabric.fill === 'burlap' ? burlapTileFor(color)
        : !patch.fabric.fill ? fabricTile(patch.fabric, textile, tiles) : undefined;
    const pattern = tile && texturePattern(context, tile, new DOMMatrix()
        .translate(patch.fabric.offsetX ?? 0, patch.fabric.offsetY ?? 0).rotate(patch.fabric.angle).scale(patch.fabric.scale));
    const { path } = shape;
    const { fillRule } = motif;
    const matrix = context.getTransform();
    const pixelScale = Math.hypot(matrix.a, matrix.b);
    context.save();
    context.shadowColor = patch.vectorFill ? 'transparent' : 'rgba(60,44,34,0.19)';
    context.shadowBlur = 2.8 * pixelScale;
    context.shadowOffsetY = 1.5 * pixelScale;
    context.shadowOffsetX = 0.45 * pixelScale;
    context.fillStyle = patch.fabric.fill ? color : '#aa926e';
    context.fill(path, fillRule);
    context.shadowColor = 'transparent';
    if ((patch.presentation === 'patchwork' || patch.stitch.enabled !== false) && patch.stitch.inset)
        drawFray(context, shape, fillRule, tile ? dyedThread(tile) : color);
    if (pattern) {
        context.fillStyle = pattern;
        context.fill(path, fillRule);
    }
    if (patch.vectorStroke)
        drawVectorStroke(context, path, patch.vectorStroke);
    if (patch.stitch.enabled !== false) {
        if (patch.stitch.inset)
            context.clip(path, fillRule);
        paintNeedles(context, patchNeedles(shape, fillRule, patch.stitch), patch.stitch);
    }
    context.restore();
}
function plyTone(color, offset, opacity) {
    const channels = [1, 3, 5].map(index => Math.max(0, Math.min(255, parseInt(color.slice(index, index + 2), 16) + offset)));
    return `rgba(${channels.join(',')},${opacity})`;
}
export function paintNeedles(context, needles, thread) {
    const width = thread.width * (thread.kind === 'satin' ? .75 : thread.kind === 'chain' ? .82 : 1);
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    // The punctures sit below the dyed thread. Cast its shadow toward the lower right of the cloth.
    context.fillStyle = 'rgba(42,28,28,.36)';
    context.fill(needles.landings);
    context.save();
    const matrix = context.getTransform();
    const scale = Math.hypot(matrix.a, matrix.b) || 1;
    const lift = Math.min(1, width / 1.8) / scale;
    context.translate((.7 * matrix.a + 1.25 * matrix.b) * lift, (.7 * matrix.c + 1.25 * matrix.d) * lift);
    context.strokeStyle = 'rgba(46,30,30,.26)';
    context.lineWidth = width;
    context.stroke(needles.stitches);
    context.restore();
    context.lineWidth = width;
    context.strokeStyle = thread.color;
    context.stroke(needles.stitches);
    if (width >= 1.2) {
        context.lineWidth = Math.max(.65, width * .26);
        context.strokeStyle = plyTone(thread.color, -48, .45);
        context.stroke(needles.grooves);
        context.lineWidth = Math.max(.6, width * .24);
        context.strokeStyle = plyTone(thread.color, 52, .52);
        context.stroke(needles.twist);
    }
    context.restore();
}
function drawStitchedLine(context, line) {
    if (line.stitch.enabled === false && line.vectorStroke) {
        drawVectorStroke(context, new Path2D(line.geometry.path), line.vectorStroke);
        return;
    }
    paintNeedles(context, lineNeedles(prepareLine(line.geometry), line.stitch), line.stitch);
}
function drawVectorStroke(context, path, stroke) {
    context.save();
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = stroke.lineCap;
    context.lineJoin = stroke.lineJoin;
    context.miterLimit = stroke.miterLimit;
    context.stroke(path);
    context.restore();
}
export function layerRenderer(project, tiles) {
    const motifs = new Map(project.motifs.map((motif) => [motif.id, motif]));
    const textiles = new Map(project.textiles.map((textile) => [textile.id, textile]));
    const matrix = (layer) => {
        const t = layer.transform;
        return new DOMMatrix().translate(t.x, t.y).rotate(t.angle).scale(t.scale * (t.flipX ? -1 : 1), t.scale * (t.flipY ? -1 : 1));
    };
    const clipFor = (layer) => {
        const covers = project.layers.slice(project.layers.indexOf(layer) + 1).filter(isPatch)
            .filter(cover => cover.embroidery?.role !== 'auxiliary');
        const cached = occlusionCache.get(layer.transform);
        if (cached && cached.covers.length === covers.length && covers.every((cover, index) => cached.covers[index].motif === motifs.get(cover.motifId) && cached.covers[index].transform === cover.transform))
            return cached.masks;
        const inverse = matrix(layer).inverse();
        const masks = covers.map(cover => {
            const motif = motifs.get(cover.motifId);
            const mask = new Path2D();
            mask.rect(-1_000_000, -1_000_000, 2_000_000, 2_000_000);
            mask.addPath(resolvedFill(prepareMotif(motif), motif.fillRule), inverse.multiply(matrix(cover)));
            return mask;
        });
        occlusionCache.set(layer.transform, { covers: covers.map(cover => ({ motif: motifs.get(cover.motifId), transform: cover.transform })), masks });
        return masks;
    };
    return (layer) => {
        const settings = layer.presentation ? modeSettings(layer, layer.presentation, project.textiles) : undefined;
        const effective = settings ? { ...layer,
            ...(isPatch(layer) ? { fabric: settings.fabric ?? layer.fabric, vectorFill: false, vectorStroke: undefined } : {}),
            stitch: { ...settings.stitch,
                ...(isPatch(layer) && layer.presentation === 'patchwork' ? { enabled: false } : {}) },
        } : layer;
        const stitch = presentationStitch(effective);
        if (layer.presentation === 'thread') {
            const motif = isPatch(layer) ? motifs.get(layer.motifId) : undefined;
            const shape = motif ? prepareMotif(motif) : prepareLine(layer.geometry);
            const custom = layer.embroidery?.paths?.map(path => ({ path, geometry: embroideryGeometry(path) }));
            const needsClipping = layer.embroidery?.occlusion !== 'all' && (layer.embroidery?.occlusion === 'visible' ||
                (custom ? custom.some(item => item.path.enabled && item.path.role === 'outline') : (layer.embroidery?.role ?? (motif ? 'outline' : 'open')) === 'outline'));
            const masks = needsClipping ? clipFor(layer) : [];
            const draw = (context) => {
                if (layer.embroidery?.enabled === false || settings.stitch.enabled === false || layer.embroidery?.role === 'auxiliary')
                    return;
                const paint = (role, operation) => {
                    if (role === 'auxiliary')
                        return;
                    context.save();
                    if (layer.embroidery?.occlusion === 'visible' || (!layer.embroidery?.occlusion && role === 'outline')) {
                        for (const mask of masks)
                            context.clip(mask, 'evenodd');
                    }
                    operation();
                    context.restore();
                };
                if (custom) {
                    for (const { path, geometry } of custom) {
                        if (!path.enabled)
                            continue;
                        paint(path.role, () => {
                            const ratio = geometry.ratio;
                            const thread = { ...settings.stitch,
                                width: settings.stitch.width * ratio, length: settings.stitch.length * ratio,
                                gap: settings.stitch.gap * ratio, inset: settings.stitch.inset * ratio };
                            context.translate(geometry.x, geometry.y);
                            context.scale(1 / ratio, 1 / ratio);
                            const needles = geometry.shape ? patchNeedles(geometry.shape, path.fillRule, thread) : lineNeedles(geometry.line, thread);
                            paintNeedles(context, needles, thread);
                        });
                    }
                }
                else {
                    paint(layer.embroidery?.role ?? (motif ? 'outline' : 'open'), () => {
                        const needles = motif ? patchNeedles(prepareMotif(motif), motif.fillRule, settings.stitch)
                            : lineNeedles(prepareLine(layer.geometry), settings.stitch);
                        paintNeedles(context, needles, settings.stitch);
                    });
                }
            };
            const extent = Math.max(settings.stitch.length, settings.stitch.width * 4) + 8;
            const width = Math.max(shape.width / 2, ...(custom ?? []).map(item => Math.abs(item.geometry.x) + item.geometry.width / 2)) * 2 + extent * 2;
            const height = Math.max(shape.height / 2, ...(custom ?? []).map(item => Math.abs(item.geometry.y) + item.geometry.height / 2)) * 2 + extent * 2;
            return { width, height, draw };
        }
        if (isStitchedLine(layer)) {
            const { width, height } = prepareLine(layer.geometry);
            const { kind, length, width: threadWidth } = stitch;
            const inset = stitch.enabled === false ? (layer.vectorStroke?.width ?? threadWidth) * 2 + 5
                : (kind === 'satin' || kind === 'overcast' ? length : threadWidth * 4) + 5;
            return {
                width: width + inset,
                height: height + inset,
                draw: (context) => drawStitchedLine(context, effective),
            };
        }
        const motif = motifs.get(layer.motifId);
        const patch = effective;
        const textile = textiles.get(patch.fabric.textileId);
        if (!motif || !textile)
            throw new Error('工程缺少布片素材。');
        const { width, height } = prepareMotif(motif);
        const padding = (layer.vectorStroke?.width ?? 0) * (layer.vectorStroke?.miterLimit ?? 1);
        return { width: width + padding, height: height + padding, draw: (context) => drawPatch(context, patch, motif, textile, tiles) };
    };
}
export function drawProject(context, project, tiles, withDesk = false) {
    drawArtboard(context, project.artboard, project.textiles, tiles, withDesk);
    const cloth = clothOutline(project.artboard);
    context.save();
    if (cloth)
        context.clip(cloth.path);
    const renderer = layerRenderer(project, tiles);
    for (const layer of project.layers) {
        const { x, y, angle, scale, flipX, flipY } = layer.transform;
        context.save();
        context.translate(x, y);
        context.rotate(angle * Math.PI / 180);
        context.scale(scale * (flipX ? -1 : 1), scale * (flipY ? -1 : 1));
        renderer(layer).draw(context);
        context.restore();
    }
    context.restore();
}
