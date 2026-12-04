#!/usr/bin/env node
// Đóng gói riêng bài Phương pháp hình chiếu vuông góc ra cong-nghe/hinh-chieu-vuong-goc/index.html
// Không chạm vào robotics/_chung hay các bài giảng khác trong repo.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import esbuild from '../node_modules/esbuild/lib/main.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROBO = path.resolve(HERE, '..');
const REPO = path.resolve(ROBO, '..', '..');
const NM = path.join(ROBO, 'node_modules');

const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'meta.json'), 'utf8'));
const refHtml = fs.readFileSync(path.join(REPO, 'cong-nghe', 'dong-co-4-ki', 'index.html'), 'utf8');

// Trích nguyên các khối chuẩn hệ thống từ bài tham chiếu (tokens, font, std CSS, view-transition, shell src)
const pickBlock = (re) => (refHtml.match(re)?.[0] || '');
const tokens = pickBlock(/<!--BG-TOKENS:start-->[\s\S]*?<!--BG-TOKENS:end-->/);
const stdCss = pickBlock(/<!--BG-STD:start-->[\s\S]*?<!--BG-STD:end-->/);
const vtCss = pickBlock(/<style id="bg-vt">[\s\S]*?<\/style>/);
const vtJs = pickBlock(/<script id="bg-vt-js">[\s\S]*?<\/script>/);
const shellSrc = refHtml.match(/<script src="\.\.\/\.\.\/shell\/dist\/bg-shell\.min\.js[^"]*"><\/script>/)?.[0]
  || '<script src="../../shell/dist/bg-shell.min.js"></script>';

const t0 = Date.now();
const res = await esbuild.build({
  entryPoints: [path.join(HERE, 'main.js')],
  bundle: true,
  nodePaths: [NM],
  format: 'esm',
  minify: !process.env.DEBUG,
  write: false,
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'warning',
  define: {HUB_URL: JSON.stringify('../../'), ASSET_MAP: 'null'},
});

const js = res.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const seq = {
  slug: 'hinh-chieu-vuong-goc',
  title: 'Phương pháp hình chiếu vuông góc',
  crumb: [{t: 'Công nghệ 10', href: '#bai-hoc'}],
  next: {title: 'Động cơ xăng 4 kì', href: 'cong-nghe/dong-co-4-ki/', sub: 'Từ vẽ kĩ thuật sang cơ khí động lực'},
  cover: '',
  subject: 'Công nghệ',
  s: 'cong',
};

const html = `<!doctype html>
<html lang="vi">
<head>
<meta name="bg-root" content="../../">
<link rel="icon" type="image/png" sizes="32x32" href="../../design/logo/favicon-32.png"><link rel="apple-touch-icon" href="../../design/logo/apple-touch-icon.png">
${tokens}
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF">
<title>${meta.title}</title>
<meta name="description" content="${meta.description}">
${stdCss}
${vtCss}
${vtJs}
</head>
<body>
<div id="app"></div>
<!-- Dựng theo bộ khung Sáng Ăn Khoai (MIT). Nguồn: tools/robotics/hinh-chieu-vuong-goc -->
<!--BG-SHELL:start-->
<script>window.BG_SEQ=${JSON.stringify(seq)};</script>
${shellSrc}
<!--BG-SHELL:end-->
<script type="module">
${js}
</script>
</body>
</html>
`;

const out = path.join(REPO, meta.out);
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, html, 'utf8');
console.log(`BUILT: ${path.relative(REPO, out)}  ${(html.length / 1024).toFixed(1)} KB  ${Date.now() - t0} ms`);
