// Run after npm run build:offline with Playwright and Chrome available in the test environment.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const root = pathToFileURL(require('node:path').resolve(__dirname, '../dist') + '/');
const fs = require('fs'), assert = require('assert');
(async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const p = await browser.newPage({ viewport: { width: 1440, height: 960 }, hasTouch: true });
        p.setDefaultTimeout(4000);
        const errors = [];
        p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
        p.on('dialog', d => { console.log(d.message()); d.accept(); });
        await p.goto(new URL('patchwork-studio.html', root).href);
        const btn = name => p.getByRole('button', { name, exact: true }), click = name => btn(name).click(), wait = () => p.waitForTimeout(220);
        const upload = async (name, file) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), click(name)]); await c.setFiles(file); await wait(); };
        const dl = async (f) => { const [d] = await Promise.all([p.waitForEvent('download'), f()]); return fs.readFileSync(await d.path()); };
        const save = async () => JSON.parse(await dl(() => click('保存工程')));
        const svg = s => ({ name: 'a.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">' + s + '</svg>') });
        const pic = svg('<rect width="200" height="100" fill="red"/>');
        const pixel = async () => p.locator('canvas.lower-canvas').evaluate(c => [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data]);
        await click('导入图案');
        const base = await pixel();
        await upload('导入参考底稿', pic);
        console.log(base, await pixel(), await p.locator('.import-panel').innerText());
        assert.notDeepEqual(base, await pixel());
        await click('隐藏底稿');
        await wait();
        assert.deepEqual(base, await pixel());
        await click('显示底稿');
        const size = p.getByLabel('底稿缩放',{exact:true})
        assert.equal(await size.inputValue(),'0.65')
        await size.press('ArrowLeft')
        assert.equal((await save()).reference.scale,.64)
        await click('解锁底稿');
        const drag = async (points) => { const r = await p.locator('.drawing-overlay').boundingBox(); for (let i = 0; i < points.length; i++) {
            const [x, y] = points[i];
            await p.mouse.move(r.x + r.width * x, r.y + r.height * y, { steps: i ? 10 : 1 });
            if (!i)
                await p.mouse.down();
        } await p.mouse.up(); await wait(); };
        await drag([[.5, .5], [.6, .6]]);
        for (const label of ['底稿透明度', '底稿旋转', '底稿缩放'])
            await p.getByLabel(label, { exact: true }).press('ArrowRight');
        const ref = (await save()).reference;
        console.log({ ...ref, asset: null });
        assert(ref.x > 400 && ref.opacity === .41 && ref.angle === 1 && ref.scale === .65);
        await click('锁定底稿');
        for (const tool of ['手绘布片', '手绘缝线']) {
            await click(tool);
            await drag([[.3, .3], [.52, .3], [.52, .54], [.3, .54], [.3, .31]]);
        }
        const doc = await save();
        console.log(doc.layers.map(x => x.type));
        assert.equal(doc.layers.length, 2);
        const alpha = p.getByLabel('图案透明度',{exact:true})
        const zoom = p.getByLabel('图案缩放',{exact:true})
        await click('导入图案');
        await upload('导入 SVG 图形', svg('<rect id="square" x="5" y="5" width="75" height="75"/><path fill-rule="evenodd" d="M100 5H190V90H100Z M120 30H160V60H120Z"/><path fill="none" stroke="blue" d="M0 90 L60 95"/>'));
        const original = (await save()).layers.slice(2)
        await zoom.press('ArrowRight')
        await alpha.press('Home')
        const changed = (await save()).layers.slice(2)
        assert(changed.every((l,i)=>l.opacity===0 && l.transform.scale>original[i].transform.scale))
        const spacing = list=>list[1].transform.x-list[0].transform.x
        assert(Math.abs(spacing(changed)/spacing(original)-1.01)<.0001)
        await alpha.press('End')
        await alpha.press('PageDown')
        await click('图层');
        console.log(await p.locator('.layer-list').innerText());
        await p.locator('.layer').filter({ hasText: 'square' }).click();
        await click('布料图案');
        await p.getByText('启用针迹', { exact: true }).click();
        await p.getByLabel('纹理角度', { exact: true }).press('ArrowRight');
        const design = await save();
        assert.equal(design.layers.length, 5);
        assert(design.layers[2].stitch.enabled && !design.layers[2].fabric.fill);
        assert.equal(design.layers[4].type, 'stitch-line');
        await click('复制');
        await click('水平镜像');
        const copy = await save();
        assert(copy.layers.length === 6 && copy.layers[5].transform.flipX);
        await click('删除');
        await click('图层');
        await p.locator('.layer').filter({ hasText: 'square' }).click();
        const template = JSON.parse(await dl(() => click('导出图案模板 JSON')));
        assert(!template.project.reference);
        await click('新建空白');
        await upload('打开工程', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(design)) });
        const restored = await save();
        assert.deepEqual(restored.reference, design.reference);
        assert.equal(restored.layers.length, 5);
        assert(restored.layers.slice(2).every(l=>l.opacity===.9))
        assert.equal(restored.layers[2].transform.scale,changed[0].transform.scale)
        const exports = async () => {
            const out = [];
            for (const name of ['布片 PNG', '桌面场景 PNG']) {
                await p.locator('summary').click();
                out.push(await dl(() => p.locator('.export-options button').filter({ hasText: name }).click()));
            }
            await click('导出纸样');
            out.push(await dl(() => p.locator('.paper-download').click()));
            return out;
        };
        const before = await exports();
        await click('导入图案');
        await click('删除底稿');
        await click('撤销');
        assert((await save()).reference);
        await click('重做');
        assert(!(await save()).reference);
        const after = await exports();
        console.log(before.map((b, i) => [b.length, b.equals(after[i])]));
        assert(before.every((b, i) => b.equals(after[i])));
        await click('导入图案');
        await upload('导入 SVG 图形', svg('<rect opacity=".5" width="100" height="90"/>'));
        assert((await save()).reference);
        await click('删除底稿');
        await upload('导入 SVG 图形', svg('<rect onload="alert(1)" width="100" height="90"/>'));
        assert(!(await save()).reference);
        for (const bad of ['<script>alert(1)</script>', '<image href="https://example.org/test.png"/>', '<path fill="url(https://example.org/x)" d="M1 1H90V40Z"/>']) {
            await upload('导入参考底稿', svg(bad));
            assert(!(await save()).reference);
        }
        await upload('导入 SVG 图形', svg('<path stroke="red" fill="none" d="M1 1L1.01 1"/>'));
        assert.equal((await save()).layers.length, 5);
        await click('删除底稿');
        for (const type of ['png', 'jpeg', 'webp']) {
            const data = await p.evaluate(type => { const c = document.createElement('canvas'); c.width = 2100; c.height = 1200; c.getContext('2d').fillRect(0, 0, 2100, 1200); return c.toDataURL('image/' + type).split(',')[1]; }, type);
            await upload(type === 'png' ? '导入参考底稿' : '替换参考底稿', { name: 'test.' + type, mimeType: 'image/' + type, buffer: Buffer.from(data, 'base64') });
            await wait();
            let v = (await save()).reference;
            assert(v && v.locked && v.opacity === .4);
        }
        await p.setViewportSize({ width: 390, height: 844 });
        await wait();
        await btn('解锁底稿').tap();
        await wait();
        console.log('mobile', await p.locator('.drawing-overlay').boundingBox(), await p.locator('.work-panel').boundingBox());
        const cdp = await p.context().newCDPSession(p);
        for (const [width, height] of [[390, 844], [1024, 768]]) {
            await p.setViewportSize({ width, height });
            await wait();
            const r = await p.locator('.drawing-overlay').boundingBox();
            const old = (await save()).reference;
            for (const [type, x] of [['touchStart', .35], ['touchMove', .45], ['touchEnd', 0]])
                await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x: r.x + r.width * x, y: r.y + r.height * .35 }] : [] });
            await wait();
            const moved = (await save()).reference;
            console.log('touch dx', moved.x - old.x);
            assert(Math.abs(moved.x - old.x - 72) < 1);
        }
        await p.setViewportSize({ width: 1440, height: 960 });
        await wait();
        const prev = (await save()).reference;
        await click('隐藏底稿');
        const hidden = await save();
        await click('新建空白');
        await upload('打开工程', { name: 'hidden.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(hidden)) });
        assert.deepEqual((await save()).reference, { ...prev, visible: false });
        await click('导入图案');
        await click('显示底稿');
        await click('锁定底稿');
        await click('手绘缝线');
        for (const e of ['mousePressed', 'mouseMoved', 'mouseReleased']) {
            await cdp.send('Input.dispatchMouseEvent', { type: e, pointerType: 'pen', x: e === 'mousePressed' ? 620 : 760, y: 430, button: 'left', buttons: e === 'mouseReleased' ? 0 : 1, clickCount: 1 });
        }
        await wait();
        assert.equal((await save()).layers.length, 6);
        await p.goto(new URL('designer-studio.html', root).href);
        await click('设计师');
        await wait();
        assert(await p.locator('#work-panel').isVisible());
        assert(!errors.length);
        console.log('PASS');
    }
    finally {
        await browser.close();
    }
})();
