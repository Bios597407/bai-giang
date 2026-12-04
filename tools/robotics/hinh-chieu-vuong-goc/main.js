// Phương pháp hình chiếu vuông góc · Công nghệ 10 · bản trải nghiệm: 4 chặng học sinh tự tay làm.
// Bố cục chia đôi: cảnh 3D (trái) và tờ A4 kĩ thuật (phải), thẻ hướng dẫn bên dưới. Mọi hình chiếu do máy tính ra.
import {prepare, projectAll, allOrientations, frontScore, mat3mul, ROT_X, ROT_Y, I3} from './projector.js';
import {meshProjectAll} from './meshproj.js';
import {loadMeshFile, exportBinarySTL} from './import3d.js';
import {reconstructFromViews} from './reconstruct.js';
import {CUT_DEF, computeSectionResult} from './section.js';
import {encodeCells, decodeCells, auditProblem, makeQRSvg, openPrintSheet} from './teacher.js';
import {DEFAULT_STOCK, PRESET_JOBS, opLabel, buildMachinedSolid} from './machining.js';
import {AXO_MODES, computeAxonometric} from './axonometric.js';
import {DIM_CHALLENGE, auditDimensions} from './dimcheck.js';
import {sliceObjectZ, samplePrintState} from './slicer3d.js';
import {autoVectorizeImageUrl} from './vectorizer.js';
import {ARENA_PACK, createArenaHost, connectArenaPlayer} from './arena.js';
import {analyze, ckey, parseKey, N, UNIT, toUnits, compareUnits, mergeUnits, explainUnit} from './voxel.js';
import {CAD, CAD_BY_ID, SAMPLES, CHALLENGES, VIEW_NAME} from './models.js';
import {createScene3D, COL} from './scene3d.js';
import {createSheet, SHEET_CSS} from './sheet.js';

const VK = ['front', 'top', 'side'];
const DIR = {front: 'A · từ trước tới', top: 'B · từ trên xuống', side: 'C · từ trái sang'};
const DIRP = {front: 'theo hướng A (từ trước tới)', top: 'theo hướng B (từ trên xuống)', side: 'theo hướng C (từ trái sang)'};
const STORE = 'cvg:tien-do:v1';
const vn = (v, n = 0) => (Math.round(v * 10 ** n) / 10 ** n).toString().replace('.', ',');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

// ---------------------------------------------------------------- giao diện
const CSS = `
html,body{margin:0;background:#f4f5f7}
#app{position:static}
.cv{position:fixed;left:0;right:0;top:var(--bg-bar,56px);bottom:0;display:grid;grid-template-columns:minmax(0,1.06fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"tabs tabs" "stage paper" "guide guide";gap:12px;padding:12px 16px 14px;box-sizing:border-box;font-family:var(--bg-font,'Be Vietnam Pro',system-ui,sans-serif);color:#16181d;-webkit-font-smoothing:antialiased}
.cv *{box-sizing:border-box}
.cv button{font-family:inherit}
.cv-tabs{grid-area:tabs;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cv-tab{height:40px;padding:0 14px 0 6px;border-radius:999px;border:1px solid #e2e5ea;background:#fff;display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px;color:#16181d;cursor:pointer;transition:background .15s,border-color .15s}
.cv-tab b{width:28px;height:28px;border-radius:50%;background:#eef0f3;display:grid;place-items:center;font-size:13px}
.cv-tab.on{background:#16181d;border-color:#16181d;color:#fff}.cv-tab.on b{background:#fff;color:#16181d}
.cv-tab.done:not(.on) b{background:#16a34a;color:#fff}
.cv-prog{margin-left:auto;display:flex;align-items:center;gap:8px;font-size:13px;color:#5b6472}
.cv-prog i{display:block;width:140px;height:6px;border-radius:3px;background:#e5e7eb;overflow:hidden}.cv-prog i s{display:block;height:100%;background:#16181d;border-radius:3px;transition:width .4s}
.cv-card{background:#fff;border-radius:16px;box-shadow:0 0 0 .5px rgba(16,24,40,.08),0 10px 30px -20px rgba(16,24,40,.35)}
.cv-stage{grid-area:stage;position:relative;overflow:hidden}
.cv-stage canvas{position:absolute;inset:0;width:100%!important;height:100%!important;touch-action:none;cursor:grab;outline:none}
.cv-stage canvas.drag{cursor:grabbing}.cv-stage canvas.build{cursor:copy}.cv-stage canvas.erase{cursor:not-allowed}.cv-stage canvas.grip{cursor:ns-resize}
.cv-ov{position:absolute;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}
.cv-ov>*{pointer-events:auto}
.cv-ov.tl{left:12px;top:12px;right:12px}.cv-ov.tr{right:12px;bottom:12px;justify-content:flex-end;left:12px}
.cv-chip{height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(16,24,40,.12);background:rgba(255,255,255,.94);backdrop-filter:blur(8px);font-weight:600;font-size:13px;color:#16181d;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.cv-chip.on{background:#16181d;color:#fff;border-color:#16181d}
.cv-chip .dot{width:8px;height:8px;border-radius:50%}
.cv-toast{position:absolute;left:50%;top:56px;transform:translateX(-50%) translateY(8px);max-width:min(560px,calc(100% - 24px));padding:10px 16px;border-radius:12px;background:#16181d;color:#fff;font-size:14px;font-weight:500;line-height:1.4;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none;text-align:center}
.cv-toast.on{opacity:1;transform:translateX(-50%)}
.cv-toast.ok{background:#15803d}.cv-toast.bad{background:#b91c1c}
.cv-coach{position:absolute;pointer-events:none;padding:6px 10px;border-radius:10px;background:#f97316;color:#fff;font-size:13px;font-weight:700;white-space:nowrap;transform:translate(-50%,-130%);box-shadow:0 8px 20px -10px rgba(0,0,0,.5);animation:cvBob 1.4s ease-in-out infinite;display:none}
.cv-coach:after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:#f97316}
@keyframes cvBob{50%{transform:translate(-50%,-150%)}}
.cv-paper{grid-area:paper;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.cv-ph{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid #eef0f3;flex-wrap:wrap}
.cv-ph h3{margin:0 auto 0 4px;font-size:14px;font-weight:700}
.cv-tg{height:30px;padding:0 10px;border-radius:999px;border:1px solid #e2e5ea;background:#fff;font-size:12.5px;font-weight:600;cursor:pointer;color:#16181d}
.cv-tg.on{background:#eef2ff;border-color:#c7d2fe;color:#3730a3}
.cv-sw{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px;background:#eceef1;container-type:size}
.cv-sb{width:min(100cqw,calc(100cqh * 297 / 210));aspect-ratio:297/210;background:#fffdf8;box-shadow:0 14px 30px -18px rgba(16,24,40,.5);border-radius:2px}
.cv-leg{display:flex;gap:14px;padding:8px 14px;font-size:12px;color:#5b6472;border-top:1px solid #eef0f3;flex-wrap:wrap}
.cv-leg span{display:inline-flex;align-items:center;gap:6px}
.cv-leg svg{width:28px;height:8px}
.cv-guide{grid-area:guide;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px 20px;padding:14px 18px;align-items:start;max-height:34svh;overflow:auto}
.cv-gk{font-size:13px;font-weight:600;color:#5b6472;display:flex;gap:8px;align-items:center}
.cv-gk em{font-style:normal;padding:2px 8px;border-radius:999px;background:#f1f2f5;color:#16181d}
.cv-gt{font-size:20px;font-weight:700;letter-spacing:-.01em;margin:4px 0 6px;line-height:1.25}
.cv-gb{font-size:15px;line-height:1.6;color:#3f4652;max-width:78ch}
.cv-gb b{color:#16181d}
.cv-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.cv-btn{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid #d9dde3;background:#fff;font-size:14px;font-weight:600;color:#16181d;cursor:pointer;display:inline-flex;align-items:center;gap:8px;transition:background .15s,transform .1s}
.cv-btn:active{transform:scale(.97)}
.cv-btn.pri{background:#16181d;border-color:#16181d;color:#fff}
.cv-btn.on{background:#eef2ff;border-color:#a5b4fc;color:#3730a3}
.cv-btn.done{border-color:#86efac;background:#f0fdf4;color:#166534}
.cv-btn .dot{width:10px;height:10px;border-radius:50%}
.cv-btn:disabled{opacity:.45;cursor:default}
.cv-nav{display:flex;flex-direction:column;gap:8px;align-items:stretch;min-width:170px}
.cv-meter{margin-top:10px;display:flex;align-items:center;gap:10px;font-size:13.5px;color:#3f4652}
.cv-meter i{display:block;width:220px;height:10px;border-radius:5px;background:#e5e7eb;overflow:hidden}.cv-meter i s{display:block;height:100%;border-radius:5px;transition:width .35s,background .35s}
.cv-note{margin-top:10px;padding:10px 12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:14px;line-height:1.5;color:#334155}
.cv-note.ok{background:#f0fdf4;border-color:#bbf7d0;color:#166534}.cv-note.bad{background:#fef2f2;border-color:#fecaca;color:#991b1b}.cv-note.hint{background:#fff7ed;border-color:#fed7aa;color:#9a3412}
.cv-chs{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.cv-ch{width:52px;height:52px;border-radius:12px;border:1px solid #e2e5ea;background:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:700;font-size:15px;color:#16181d;gap:1px}
.cv-ch small{font-size:10px;letter-spacing:1px;color:#f59e0b;font-weight:700;min-height:12px}
.cv-ch.on{border-color:#16181d;box-shadow:0 0 0 2px #16181d inset}
.cv-ch.lv2{background:#fffbeb}.cv-ch.lv3{background:#fef2f2}
.cv-stars{font-size:18px;letter-spacing:2px;color:#f59e0b}
.cv-kbd{font:600 12px var(--bg-mono,monospace);padding:1px 6px;border-radius:5px;background:#f1f2f5;border:1px solid #e2e5ea}
.cv-tutor{margin-top:10px;border-radius:14px;border:1px solid #c7d2fe;background:linear-gradient(180deg,#eef2ff,#fff);padding:10px 12px}
.cv-tutor h4{margin:0 0 8px;font-size:13.5px;color:#3730a3;display:flex;align-items:center;gap:8px}
.cv-tutor h4 i{width:22px;height:22px;border-radius:50%;background:#4f46e5;color:#fff;display:grid;place-items:center;font-style:normal;font-size:12px}
.cv-tus{display:flex;flex-wrap:wrap;gap:6px}
.cv-tu{min-height:36px;padding:0 12px;border-radius:999px;border:1px solid #e2e5ea;background:#fff;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px;color:#16181d}
.cv-tu .dot{width:9px;height:9px;border-radius:50%}
.cv-tu.on{border-color:#4f46e5;box-shadow:0 0 0 2px #4f46e5 inset}
.cv-tux{margin-top:8px;font-size:14.5px;line-height:1.55;color:#1e1b4b}
.cv-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:10px}
.cv-sl{display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:600;color:#16181d;background:#f8fafc;border:1px solid #e2e8f0;padding:6px 14px;border-radius:999px}
.cv-sl input[type=range]{width:180px;cursor:pointer}
.cv-inp{height:38px;padding:0 12px;border-radius:10px;border:1px solid #d9dde3;font:500 13.5px inherit;color:#16181d;background:#fff}
.cv-qrbox{display:flex;align-items:center;gap:12px;margin-top:8px;padding:8px 12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13.5px}
.cv-qrbox svg{flex:none;border-radius:6px;border:1px solid #e2e8f0}
.cv-qrmodal{position:fixed;inset:0;z-index:9998;background:rgba(16,24,40,.52);display:none;place-items:center;padding:16px}
.cv-qrmodal.on{display:grid}
.cv-qrcard{background:#fff;border-radius:20px;padding:22px 26px;max-width:420px;width:100%;text-align:center;box-shadow:0 24px 60px -20px rgba(0,0,0,.45);font-family:var(--bg-font,'Be Vietnam Pro',system-ui,sans-serif)}
.cv-qrcard h3{margin:0 0 6px;font-size:19px}
.cv-qrcard p{margin:0 0 14px;font-size:13.5px;color:#5b6472;line-height:1.45}
.cv-qrcard .qr-big svg{width:210px!important;height:210px!important;border:1px solid #e2e8f0;border-radius:12px;padding:6px;background:#fff}
.cv-qrcard .qr-url{margin:12px 0;padding:8px 10px;border-radius:8px;background:#f1f5f9;font:600 12px var(--bg-mono,monospace);word-break:break-all;color:#1e293b}
.cv-drop{position:fixed;inset:0;z-index:9999;background:rgba(22,24,29,.68);display:none;place-items:center;color:#fff;font-size:22px;font-weight:700;pointer-events:none}
.cv-drop.on{display:grid}
.cv-ops{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.cv-op{height:34px;padding:0 12px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;font:600 12.8px inherit;color:#1e293b;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.cv-op.on{background:#0f172a;border-color:#0f172a;color:#fff}
.cv-board{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0}
.cv-board th,.cv-board td{padding:6px 10px;text-align:left;border-bottom:1px solid #f1f5f9}
.cv-board th{background:#f8fafc;color:#475569;font-weight:700}
.cv-abanner{margin-bottom:8px;padding:8px 12px;border-radius:12px;background:linear-gradient(90deg,#1e1b4b,#312e81);color:#fff;font-size:13.5px;display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.cv-abanner input{height:30px;padding:0 8px;border-radius:8px;border:none;font:600 13px inherit;color:#0f172a;width:140px}
.cv-tools{margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cv-util{height:34px;padding:0 11px;border-radius:999px;border:1px solid #d9dde3;background:#fff;font:600 12.5px inherit;color:#1e293b;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.cv-util.on{background:#fef3c7;border-color:#f59e0b;color:#92400e}
.cv-util.eco.on{background:#dcfce7;border-color:#22c55e;color:#166534}
.cv-util.help{background:#eef2ff;border-color:#a5b4fc;color:#3730a3}
.cv-do{margin:4px 0 8px;padding:8px 12px;border-radius:11px;background:linear-gradient(90deg,#fffbeb,#fef3c7);border:1px solid #fcd34d;color:#78350f;font-size:14px;font-weight:600;line-height:1.45;display:flex;align-items:center;gap:8px}
.cv-do b.tag{flex:none;padding:2px 8px;border-radius:999px;background:#d97706;color:#fff;font-size:11.5px;letter-spacing:.02em}
.cv-pin{position:absolute;left:12px;top:54px;max-width:min(440px,calc(100% - 24px));padding:6px 11px;border-radius:10px;background:rgba(15,23,42,.82);backdrop-filter:blur(6px);color:#f8fafc;font-size:12.5px;font-weight:500;line-height:1.35;pointer-events:none;display:inline-flex;align-items:center;gap:7px;z-index:4}
.cv-pin i{flex:none;width:20px;height:20px;border-radius:50%;background:#f59e0b;color:#0f172a;font-style:normal;font-weight:800;font-size:12px;display:grid;place-items:center}
.cv-pin2d{margin-left:auto;padding:3px 9px;border-radius:999px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px}
.cv-pin2d i{width:18px;height:18px;border-radius:50%;background:#2563eb;color:#fff;font-style:normal;font-weight:800;font-size:11px;display:grid;place-items:center}
.cv-htip{position:fixed;left:0;top:0;z-index:10000;max-width:310px;padding:7px 11px;border-radius:10px;background:rgba(15,23,42,.94);color:#fff;font:500 12.8px/1.42 var(--bg-font,'Be Vietnam Pro',system-ui,sans-serif);box-shadow:0 10px 26px -8px rgba(0,0,0,.5);pointer-events:none;display:none}
.cv-htip.on{display:block}
.cv-helpcard{background:#fff;border-radius:20px;padding:20px 24px;max-width:680px;width:100%;max-height:86svh;overflow:auto;text-align:left;box-shadow:0 24px 60px -20px rgba(0,0,0,.45);font-family:var(--bg-font,'Be Vietnam Pro',system-ui,sans-serif)}
.cv-helpcard h3{margin:0 0 10px;font-size:19px;color:#0f172a}
.cv-hgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:10px;margin-bottom:14px}
.cv-hbox{padding:10px 12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13.2px;line-height:1.55;color:#334155}
.cv-hbox h4{margin:0 0 6px;font-size:13.8px;color:#0f172a}
@media (max-width:900px),(orientation:portrait) and (max-width:1100px){
  .cv{position:absolute;bottom:auto;grid-template-columns:minmax(0,1fr);grid-template-rows:auto 56svh auto auto;grid-template-areas:"tabs" "stage" "paper" "guide";padding:10px 10px calc(84px + env(safe-area-inset-bottom))}
  html,body{overflow:auto!important}
  .cv-sw{container-type:inline-size}.cv-sb{width:100%}
  .cv-guide{grid-template-columns:minmax(0,1fr);max-height:none}
  .cv-nav{flex-direction:row;min-width:0}.cv-nav .cv-btn{flex:1;justify-content:center}
  .cv-tab span{display:none}.cv-tab{padding:0 6px}.cv-prog i{width:80px}
  .cv-ov.tl{right:12px}
}
html[data-chieu] .cv-gb{font-size:18px;color:#000}html[data-chieu] .cv-gt{font-size:24px}
@media (prefers-reduced-motion:reduce){.cv-coach{animation:none}}
.cv{gap:8px;padding:8px 12px 10px}
.cv-tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
.cv-tabs::-webkit-scrollbar{display:none}
.cv-tab{height:34px;padding:0 11px 0 4px;font-size:13px;flex:none;white-space:nowrap}
.cv-tab b{width:26px;height:26px;font-size:12px}
.cv-tools{margin-left:auto;display:flex;align-items:center;gap:6px;flex:none}
.cv-util{height:32px;padding:0 10px}
.cv-prog i{width:60px}
@media (max-width:1600px){.cv-tab:not(.on) span{display:none}.cv-tab:not(.on){padding:0 4px}.cv-util .lbl{display:none}.cv-prog span{display:none}}
.cv-ph{flex-wrap:nowrap;padding:6px 10px;gap:6px;position:relative;min-height:46px}
.cv-ph h3{flex:1;min-width:0;margin:0 0 0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13.5px}
.cv-ph>.cv-tg{flex:none;height:30px}
.cv-pinh{display:inline-flex;align-items:center;gap:7px;min-width:0;flex:1;font-size:12.5px;font-weight:600;color:#1e3a8a}
.cv-pinh i{flex:none;width:20px;height:20px;border-radius:50%;background:#2563eb;color:#fff;font-style:normal;font-weight:800;font-size:12px;display:grid;place-items:center}
.cv-pinh span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cv-vmenu{position:absolute;right:10px;top:44px;z-index:20;min-width:230px;padding:10px;border-radius:14px;background:#fff;border:1px solid #e2e5ea;box-shadow:0 18px 40px -16px rgba(16,24,40,.45);display:flex;flex-direction:column;gap:6px}
.cv-vmenu .cv-tg{height:34px;width:100%;text-align:left;padding:0 12px}
.cv-vmenu h5{margin:0 0 2px;font-size:11.5px;color:#64748b;letter-spacing:.04em;text-transform:uppercase}
.cv-sw{padding:6px}
.cv-leg{padding:5px 12px;gap:12px;flex-wrap:nowrap;overflow:hidden;font-size:11.5px;white-space:nowrap}
.cv-guide{max-height:27svh;padding:10px 14px;gap:6px 16px}
.cv-gt{font-size:17px;margin:2px 0 4px}
.cv-gk{font-size:12px}
.cv-nav{position:sticky;top:0;flex-direction:row;min-width:0;gap:6px;align-self:start}
.cv-nav .cv-btn{min-height:38px;padding:0 14px}
.cv-btn{min-height:38px;padding:0 14px;font-size:13.5px}
.cv-acts{margin-top:6px}
.cv-do{margin:2px 0 4px;padding:6px 10px;font-size:13.5px}
.cv-more{margin:2px 0 4px}
.cv-more summary{cursor:pointer;font-size:12.5px;font-weight:600;color:#475569;padding:2px 0}
.cv-more .cv-gb{font-size:13.5px;line-height:1.5;margin-top:4px}
.cv-note{margin-top:6px;padding:7px 10px;font-size:13px;line-height:1.45}
.cv-chip{height:30px;padding:0 10px;font-size:12.5px}
.cv-ov.tl{left:8px;top:8px;right:8px;gap:5px}.cv-ov.tr{right:8px;bottom:8px;left:8px;gap:5px}
.cv-pin{top:44px;left:8px}
@media (max-width:1400px){.cv-chip .nm{display:none}}
.cv-sw{position:relative}
.cv-zc{position:absolute;right:8px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;z-index:5}
.cv-zb{width:36px;height:36px;padding:0;border-radius:50%;border:1px solid rgba(16,24,40,.14);background:rgba(255,255,255,.96);box-shadow:0 6px 16px -8px rgba(16,24,40,.45);font:700 17px/1 inherit;color:#16181d;cursor:pointer;display:grid;place-items:center}
.cv-zb:hover{background:#eef2ff}.cv-zb.on{background:#16181d;color:#fff}
.cv-zlab{font:700 11px inherit;text-align:center;color:#475569;background:rgba(255,255,255,.92);border-radius:8px;padding:2px 0}
.cv-seg{display:inline-flex;border:1px solid #d9dde3;border-radius:999px;overflow:hidden;background:#fff;flex:none}
.cv-seg button{height:30px;padding:0 10px;border:0;background:transparent;font:600 12px inherit;color:#334155;cursor:pointer;white-space:nowrap}
.cv-seg button.on{background:#16181d;color:#fff}
@media (min-width:901px){
  .cv.l-3d{grid-template-columns:minmax(0,1fr);grid-template-areas:"tabs" "stage" "guide"}
  .cv.l-3d .cv-paper{display:none}
  .cv.l-a4{grid-template-columns:minmax(0,1fr);grid-template-areas:"tabs" "paper" "guide"}
  .cv.l-a4 .cv-stage{display:none}
}
@media (min-width:1000px) and (max-height:780px){
  #cv.l-3d{grid-template-columns:minmax(0,1fr) 340px;grid-template-areas:"tabs tabs" "stage guide"}
  #cv.l-a4{grid-template-columns:minmax(0,1fr) 340px;grid-template-areas:"tabs tabs" "paper guide"}
}
@media (min-width:1000px) and (max-height:780px){
  .cv{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr) 340px;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"tabs tabs tabs" "stage paper guide"}
  .cv-guide{max-height:none;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto;align-content:space-between;padding:12px 14px 10px;overflow:auto}
  .cv-nav{position:sticky;bottom:0;background:#fff;padding:8px 0 2px;margin-top:8px;border-top:1px solid #eef0f3;z-index:3}
  .cv-nav .cv-btn{flex:1;justify-content:center}
  .cv-gt{font-size:16px}
  .cv-chs{gap:4px}.cv-ch{width:40px;height:44px;font-size:13px}
  .cv-sl input[type=range]{width:120px}
}
` + SHEET_CSS;

const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
const app = document.getElementById('app');
app.innerHTML = `
<div class="cv" id="cv">
  <nav class="cv-tabs" aria-label="Các chặng của bài"></nav>
  <section class="cv-stage cv-card" aria-label="Cảnh 3D">
    <canvas id="gl" tabindex="0" aria-label="Cảnh 3D: hộp ba mặt phẳng chiếu và vật thể"></canvas>
    <div class="cv-ov tl" id="ovL"></div>
    <div class="cv-ov tr" id="ovR"></div>
    <div class="cv-pin" id="pin3d"></div>
    <div class="cv-zc" id="zc3d"></div>
    <div class="cv-coach" id="coach"></div>
    <div class="cv-toast" id="toast" role="status" aria-live="polite"></div>
  </section>
  <section class="cv-paper cv-card" aria-label="Bản vẽ kĩ thuật">
    <div class="cv-ph" id="ph"><h3>Bản vẽ kĩ thuật · A4</h3></div>
    <div class="cv-sw"><div class="cv-sb" id="sheet"></div><div class="cv-zc" id="zcA4"></div></div>
    <div class="cv-leg" id="legBar">
      <span data-tip="Đường bao hoặc cạnh nhìn thấy trực tiếp không bị che khuất"><svg viewBox="0 0 28 8"><line x1="1" y1="4" x2="27" y2="4" stroke="#111827" stroke-width="2.4"/></svg>Nét liền: thấy</span>
      <span data-tip="Cạnh hoặc mặt lỗ nằm khuất phía sau vật thể theo hướng nhìn"><svg viewBox="0 0 28 8"><line x1="1" y1="4" x2="27" y2="4" stroke="#475569" stroke-width="1.4" stroke-dasharray="5 3"/></svg>Nét đứt: khuất</span>
      <span data-tip="Đường trục tâm của lỗ trụ tròn hoặc trục đối xứng"><svg viewBox="0 0 28 8"><line x1="1" y1="4" x2="27" y2="4" stroke="#b45309" stroke-width="1" stroke-dasharray="9 2 2 2"/></svg>Gạch chấm: tâm</span>
      
    </div>
  </section>
  <section class="cv-guide cv-card" id="guide" aria-live="polite"></section>
</div>
<div class="cv-drop" id="dropHint">Thả file 3D (.stl, .obj, .glb) hoặc ảnh bản vẽ vào đây</div>
<div class="cv-qrmodal" id="qrModal"><div class="cv-qrcard" id="qrCard"></div></div>
<div class="cv-qrmodal" id="helpModal"><div class="cv-helpcard" id="helpCard"></div></div>
<div class="cv-htip" id="hoverTip"></div>
<input type="file" id="in3d" accept=".stl,.obj,.glb,.gltf" hidden>
<input type="file" id="inImg" accept="image/*" hidden>`;
const $ = (id) => document.getElementById(id);
const canvas = $('gl');

// ---------------------------------------------------------------- trạng thái
const S = {
  step: 0,
  cadId: 'gia-chu-l', R: I3, views: null, bb: null,
  unfold: 0, unfoldGoal: 0, xray: 0, rays: true, hidden: true, dims: false, guides: false,
  reveal: {front: 0, top: 0, side: 0}, beam: null, shone: {front: false, top: false, side: false},
  focus: null, sel: null,
  quiz: null,
  cells: new Set(), tool: 'add', undo: [], hoverCell: null,
  ch: 0, chs: null, customChallenge: null,
  custom3D: null, // {name, ext, tris, dims, unitNote, geometry, prep}
  recon: {res: null, solIdx: 0, bgImage: null, gridSize: 4, vecMsg: ''},
  cut: {plane: 'front', pos: 0, mode: 'full'},
  teach: {title: 'Bài kiểm tra 15 phút · Hình chiếu vuông góc', school: '', cls: '10A1', type: 'draw', miss: 'top'},
  axoOn: false, axoMode: 'iso', axoHidden: false, axoQuizAns: null,
  mach: {presetId: 'chi-tiet-khoan-vat', stock: {...DEFAULT_STOCK}, ops: PRESET_JOBS[1].ops.map((o) => ({...o})), prep: null},
  dimCh: {selectedIds: [...DIM_CHALLENGE.brokenPreset.on], variantOf: {...DIM_CHALLENGE.brokenPreset.variantOf}, audit: null},
  slicer: {data: null, progress: 0.45, playing: false, showSheet: true, source: 'cad'},
  arena: {host: null, state: null, player: null, roomCode: '', studentName: 'Học sinh 1', pack: [], idx: 0, score: 0, answered: {}},
  tipsOn: true, viewMenu: false, pan3d: false,
  layout: (() => { try { return localStorage.getItem('cvg:layout') || 'both'; } catch (e) { return 'both'; } })(),
  lowSpec: (() => {
    try {
      const saved = localStorage.getItem('cvg:lowspec');
      if (saved !== null) return saved === '1';
    } catch (e) {}
    return !!(navigator.deviceMemory && navigator.deviceMemory <= 4);
  })(),
  prog: (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } })(),
  visited: new Set([0]),
};
const prepCache = {}, bestCache = {};
const prepOf = (id) => prepCache[id] || (prepCache[id] = prepare(CAD_BY_ID[id].solid));
const saveProg = () => { try { localStorage.setItem(STORE, JSON.stringify(S.prog)); } catch (e) { /* trình duyệt chặn lưu: bỏ qua */ } };

const scene = createScene3D(canvas);
if (S.lowSpec) scene.setLowSpec(true);
const sheet = createSheet($('sheet'), {
  onHover: (h) => onSheetHover(h),
  onTap: (h) => onSheetTap(h),
  onDimClick: (dimId) => toggleDimSlot(dimId),
  onTip: (msg, cx, cy) => showHoverTip(msg, cx, cy),
  onZoom: () => { const l = $('zlabA4'); if (l) l.textContent = `${Math.round(sheet.zoom * 100)}%`; },
  onDraw: () => { if (S.chs) { S.chs.fb = null; S.chs.tutor = null; scene.setTutor(null); scene.highlight3(null); sheet.setFeedback(null); } },
  onMultiDraw: () => runReconstruct(),
});

// ---------------------------------------------------------------- các bước (7 chặng toàn diện)
const STEPS = [
  {c: 0, id: 'hop', t: 'Vật trong hộp ba mặt phẳng'},
  {c: 0, id: 'chieu', t: 'Chiếu từng hướng A, B, C'},
  {c: 0, id: 'trai', t: 'Trải phẳng thành bản vẽ',
    ask: {q: 'Theo TCVN, sau khi trải phẳng, hình chiếu bằng nằm ở đâu?', o: ['Trên hình chiếu đứng', 'Dưới hình chiếu đứng', 'Bên trái hình chiếu đứng'], a: 1, e: 'P₂ quay xuống dưới quanh trục Ox, nên hình chiếu bằng nằm ngay dưới hình chiếu đứng.'}},
  {c: 0, id: 'huong', t: 'Chọn hướng chiếu chính'},
  {c: 1, id: 'lienket', t: 'Nét nào của cạnh nào?'},
  {c: 1, id: 'giong', t: 'Gióng hàng dài, rộng, cao'},
  {c: 1, id: 'khuat', t: 'Nét đứt này của chi tiết nào?',
    ask: {q: 'Cạnh bị che khuất được vẽ bằng nét gì?', o: ['Nét liền đậm', 'Nét đứt', 'Nét gạch chấm'], a: 1, e: 'Cạnh khuất vẽ bằng nét đứt; nét gạch chấm dành cho đường tâm, trục đối xứng.'}},
  {c: 2, id: 'xuong', t: 'Xưởng ghép khối'},
  {c: 2, id: 'phoi', t: 'Xưởng gia công phôi thép ảo',
    ask: {q: 'Lỗ khoan tịt (không xuyên thủng) từ mặt trên xuống được biểu diễn thế nào trên hình chiếu đứng?', o: ['Không vẽ gì', 'Hai nét đứt song song dừng lại ở đáy lỗ và có đường tâm gạch chấm', 'Nét liền đậm suốt chiều cao'], a: 1, e: 'Thành lỗ và đáy lỗ nằm khuất trong phôi thép nên vẽ bằng nét đứt dừng tại chiều sâu khoan, kèm đường trục tâm gạch chấm mảnh.'}},
  {c: 3, id: 'thuthach', t: '12 Thử thách có Gia sư'},
  {c: 3, id: 'kichthuoc', t: 'Thẩm định ghi kích thước TCVN',
    ask: {q: 'Theo TCVN, đường tròn lỗ khoan trọn vòng (360°) phải ghi kí hiệu nào trước con số kích thước?', o: ['R', 'Ø', 'Không ghi kí hiệu'], a: 1, e: 'Mọi đường tròn hoặc mặt trụ tròn đầy đủ ghi kí hiệu đường kính Ø; chỉ cung tròn mới ghi bán kính R.'}},
  {c: 4, id: 'trucdo', t: 'Hình chiếu trục đo TCVN',
    ask: {q: 'Trong hình chiếu trục đo xiên góc cân (Cabinet), hệ số biến dạng theo trục chiều rộng O\'Y\' (nghiêng 45°) bằng bao nhiêu?', o: ['q = 1', 'q = 0,5', 'q = 2'], a: 1, e: 'Xiên góc cân giữ nguyên mặt đứng (p = r = 1) nhưng bắt buộc co ngắn một nửa theo chiều sâu (q = 0,5) để hình không bị trông dài giả tạo.'}},
  {c: 4, id: 'nhap3d', t: 'Nhập vật 3D → Sinh 3 hình chiếu'},
  {c: 4, id: 'suyluan', t: 'Quét ảnh / Vẽ 2D → Suy ra vật 3D'},
  {c: 5, id: 'daocat', t: 'Dao cắt ảo · Hình cắt A–A',
    ask: {q: 'Điểm khác nhau giữa Mặt cắt và Hình cắt là gì?', o: ['Không khác nhau', 'Mặt cắt chỉ vẽ phần tiếp xúc mặt phẳng cắt; Hình cắt vẽ thêm các đường bao thấy phía sau mặt phẳng cắt', 'Hình cắt không gạch gạch 45°'], a: 1, e: 'Theo TCVN, Mặt cắt chỉ biểu diễn thiết diện bị cắt; Hình cắt biểu diễn cả mặt cắt và phần vật thể còn lại phía sau.'}},
  {c: 5, id: 'in3d', t: 'Cắt lớp Z-Slicer & Đầu phun In 3D'},
  {c: 6, id: 'taode', t: 'Giáo viên tạo đề · Xuất PDF A4 & QR'},
  {c: 6, id: 'dautruong', t: 'Đấu trường cả lớp qua Mã QR'},
  {c: 6, id: 'tongket', t: 'Tổng kết'},
];
const CHANG = ['Khám phá', 'Đọc bản vẽ', 'Xưởng & Phôi', 'Thử thách & TCVN', 'Trục đo & 2D⇄3D', 'Dao cắt & In 3D', 'Đề A4 & Đấu trường'];
const firstOf = (c) => STEPS.findIndex((s) => s.c === c);
const stepIdx = (id) => STEPS.findIndex((s) => s.id === id);

// ---------------------------------------------------------------- tiện ích giao diện
let toastT = 0;
function toast(msg, kind = '') {
  const t = $('toast'); t.textContent = msg; t.className = `cv-toast on ${kind}`;
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'cv-toast'; }, 2600);
}
const coach = $('coach');
let coachAt = null; // [x,y,z] mm quanh tâm vật
function setCoach(text, p3) { coachAt = text ? p3 : null; coach.textContent = text || ''; coach.style.display = text ? 'block' : 'none'; }
function placeCoach() {
  if (!coachAt) return;
  const [x, y] = scene.toScreen(coachAt), r = $('cv').querySelector('.cv-stage').getBoundingClientRect();
  coach.style.left = `${x - r.left}px`; coach.style.top = `${y - r.top}px`;
}
const btn = (id, label, cls = '', extra = '') => `<button class="cv-btn ${cls}" data-a="${id}" ${extra}>${label}</button>`;

// ---------------------------------------------------------------- dữ liệu hình chiếu hiện tại
function computeCAD() {
  const prep = prepOf(S.cadId);
  const V = projectAll(prep, S.R);
  S.views = {front: V.front, top: V.top, side: V.side};
  S.bb = V.bbox;
  scene.setDrawings(S.views);
  scene.setBeamBox(S.bb);
  // tia chiếu: từ các đỉnh của nét thấy
  const pts = {};
  for (const v of VK) {
    const seen = new Map();
    for (const l of S.views[v]) if (l.t === 'v' && l.p3) for (const p of l.p3) { const k = p.map((x) => Math.round(x / 2)).join(','); if (!seen.has(k)) seen.set(k, p); }
    const arr = [...seen.values()], step = Math.max(1, Math.floor(arr.length / 12));
    pts[v] = arr.filter((_, i) => i % step === 0).slice(0, 12);
  }
  scene.setRayPoints(pts);
}
function bestScore(id) {
  if (bestCache[id]) return Promise.resolve(bestCache[id]);
  const prep = prepOf(id), O = allOrientations();
  let best = -Infinity, bestR = I3, i = 0;
  return new Promise((ok) => {
    const tick = () => {
      const t0 = performance.now();
      while (i < O.length && performance.now() - t0 < 25) { const s = frontScore(prep, O[i]).score; if (s > best) { best = s; bestR = O[i]; } i++; }
      if (i < O.length) setTimeout(tick, 0); else { bestCache[id] = {best, R: bestR}; ok(bestCache[id]); }
    };
    tick();
  });
}

function currentAxo(force = false) {
  if (!force && !S.axoOn) return null;
  const st = STEPS[S.step];
  if (st.id === 'xuong' || st.id === 'taode') {
    const A = analysisNow();
    return A.bb ? computeAxonometric({voxAnalysis: A, modeKey: S.axoMode, includeHidden: S.axoHidden}) : null;
  }
  if (st.id === 'phoi' && S.mach.prep) {
    return computeAxonometric({prep: S.mach.prep, R: S.R, modeKey: S.axoMode, includeHidden: S.axoHidden});
  }
  return computeAxonometric({prep: prepOf(S.cadId), R: S.R, modeKey: S.axoMode, includeHidden: S.axoHidden});
}

function sheetCAD(extra = {}) {
  const m = CAD_BY_ID[S.cadId];
  const axoInset = currentAxo(STEPS[S.step].id === 'trucdo');
  sheet.set({views: S.views, bb: S.bb, name: m.name, material: 'Thép', dims: S.dims, guides: S.guides, hidden: S.hidden, interactive: true, reveal: S.reveal, axoInset, ...extra});
}

// ---------------------------------------------------------------- vào từng bước
function enter(i, fromShell = false) {
  i = Math.max(0, Math.min(STEPS.length - 1, i));
  const prev = STEPS[S.step];
  S.step = i; S.visited.add(i);
  const st = STEPS[i];
  S.sel = null; S.focus = null; S.quiz = null; setCoach(null);
  if (st.id !== 'in3d') S.slicer.playing = false;
  sheet.resetZoom();
  scene.highlight3(null); scene.setPlaneHighlight(null); scene.setGhost(null); scene.setTutor(null); scene.setSection3D(null); scene.setPrint3D(null);
  sheet.setFeedback(null);
  if (st.c <= 1 || st.id === 'trucdo' || st.id === 'tongket') {
    if (scene.mode !== 'cad' || !S.views) { scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R); computeCAD(); }
    S.dims = st.id === 'giong' || st.id === 'huong' || st.id === 'trucdo' ? true : S.dims && st.c === 1;
    S.guides = st.c === 1;
    S.xray = st.id === 'khuat' ? 0.55 : 0;
    if (st.id === 'hop') { S.reveal = {front: 0, top: 0, side: 0}; S.shone = {front: false, top: false, side: false}; S.unfoldGoal = 0; S.rays = false; scene.setView('hero'); }
    if (st.id === 'chieu') { S.reveal = {front: 0, top: 0, side: 0}; S.shone = {front: false, top: false, side: false}; S.unfoldGoal = 0; S.rays = true; scene.setView('hero'); }
    if (st.id === 'trai') { S.reveal = {front: 1, top: 1, side: 1}; S.rays = true; S.unfoldGoal = S.unfold > 45 ? 90 : 0; scene.setView('hero'); setTimeout(() => { if (S.step === i && S.unfold < 5) setCoach('Kéo tay nắm xuống', [0, -100, 108]); }, 700); }
    if (st.id === 'huong') { S.reveal = {front: 1, top: 1, side: 1}; S.unfoldGoal = 0; S.rays = true; scene.setView('hero'); bestScore(S.cadId).then(() => S.step === i && renderGuide()); }
    if (st.c === 1) { S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.unfoldGoal = 0; scene.setView('hero'); }
    if (st.id === 'khuat') startQuiz();
    if (st.id === 'trucdo') { S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.unfoldGoal = 0; scene.setView('hero'); }
    if (st.id === 'tongket') { S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.dims = true; S.guides = true; S.unfoldGoal = 90; scene.setView('flat'); }
    sheetCAD();
  } else if (st.id === 'xuong') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = true; S.xray = 0; S.dims = true; S.guides = true; S.unfoldGoal = 0;
    if (!S.cells.size) loadSample(SAMPLES[0].cells, false);
    sheetBuild(refreshBuild());
    scene.setView('build');
  } else if (st.id === 'phoi') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0.25; S.dims = true; S.guides = true; S.unfoldGoal = 0;
    scene.setView('hero');
    refreshMachining();
  } else if (st.id === 'thuthach') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0; S.unfoldGoal = 0;
    openChallenge(S.ch);
  } else if (st.id === 'kichthuoc') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0.22; S.unfoldGoal = 0;
    scene.setView('hero');
    refreshDimCheck();
  } else if (st.id === 'nhap3d') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = true; S.xray = 0; S.dims = true; S.guides = true; S.unfoldGoal = 0;
    scene.setView('hero');
    refreshImport3D();
  } else if (st.id === 'suyluan') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0; S.dims = false; S.guides = true; S.unfoldGoal = 0;
    scene.setView('build');
    if (!VK.some((v) => sheet.multiDrawing[v]?.length)) loadReconPreset('chu-l');
    else runReconstruct(false);
  } else if (st.id === 'daocat') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0; S.dims = true; S.guides = false; S.unfoldGoal = 0;
    scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R); computeCAD();
    scene.setView('hero');
    refreshSection();
  } else if (st.id === 'in3d') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0.8; S.dims = false; S.guides = false; S.unfoldGoal = 0;
    scene.setView('hero');
    rebuildSlicer();
  } else if (st.id === 'taode') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0; S.dims = true; S.guides = true; S.unfoldGoal = 0;
    if (!S.cells.size) loadSample(SAMPLES[3].cells, false); // mặc định Khối có hầm
    sheetBuild(refreshBuild());
    scene.setView('build');
  } else if (st.id === 'dautruong') {
    S.reveal = {front: 1, top: 1, side: 1}; S.rays = false; S.xray = 0; S.dims = true; S.guides = false; S.unfoldGoal = 0;
    scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R); computeCAD();
    sheetCAD();
    scene.setView('hero');
    ensureArenaHost();
  }
  renderTabs(); renderOverlay(); renderPaperHead(); renderGuide();
  if (!fromShell && window.BGShell && window.BGShell.update) window.BGShell.update(i);
  if (prev && prev.c !== st.c) canvas.focus({preventScroll: true});
}

// ---------------------------------------------------------------- chỉ dẫn thao tác 1 dòng & nhãn ① ② chống rối cho từng bước
// ---- bố cục (3D lớn | cả hai | A4 lớn) và điều khiển zoom
function layoutSeg() {
  const b = (k, n, tip) => `<button class="${S.layout === k ? 'on' : ''}" data-a="layout:${k}" data-tip="${tip}">${n}</button>`;
  return `<span class="cv-seg" role="group" aria-label="Bố cục màn hình">${b('3d', '3D', 'Phóng cảnh 3D ra cả màn hình, ẩn tờ A4')}${b('both', '3D + A4', 'Xem cả cảnh 3D và tờ A4 cạnh nhau')}${b('a4', 'A4', 'Phóng tờ A4 ra cả màn hình, ẩn cảnh 3D')}</span>`;
}
function applyLayoutClass() {
  const el = $('cv');
  el.classList.toggle('l-3d', S.layout === '3d');
  el.classList.toggle('l-a4', S.layout === 'a4');
}
function setLayout(k) {
  S.layout = k;
  try { localStorage.setItem('cvg:layout', k); } catch (e) { /* bỏ qua */ }
  applyLayoutClass();
  renderTabs(); renderZoomCtl(); scene.dirty();
}
function renderZoomCtl() {
  const zb = (a, ico, tip, on = '') => `<button class="cv-zb ${on}" data-a="${a}" data-tip="${tip}" aria-label="${tip}">${ico}</button>`;
  const z3 = $('zc3d'), zA = $('zcA4');
  if (z3) {
    z3.innerHTML = zb('z3:in', '＋', 'Phóng to cảnh 3D (hoặc lăn chuột)')
      + zb('z3:out', '－', 'Thu nhỏ cảnh 3D')
      + zb('z3:fit', '⟲', 'Về khung nhìn vừa vặn ban đầu')
      + zb('z3:pan', '✋', 'Bật/tắt chế độ kéo để dịch cảnh (giữ chuột giữa hoặc phím Alt cũng được)', S.pan3d ? 'on' : '')
      + zb(`layout:${S.layout === '3d' ? 'both' : '3d'}`, S.layout === '3d' ? '⤡' : '⛶', S.layout === '3d' ? 'Thu nhỏ về bố cục cả hai (phím Esc)' : 'Phóng cảnh 3D ra cả màn hình');
  }
  if (zA) {
    zA.innerHTML = zb('sz:in', '＋', 'Phóng to tờ A4 (hoặc lăn chuột, chụm 2 ngón)')
      + `<div class="cv-zlab" id="zlabA4">${Math.round(sheet.zoom * 100)}%</div>`
      + zb('sz:out', '－', 'Thu nhỏ tờ A4')
      + zb('sz:fit', '⟲', 'Về vừa khung (hoặc bấm đúp vào tờ giấy). Khi đã zoom: kéo nền để di chuyển')
      + zb(`layout:${S.layout === 'a4' ? 'both' : 'a4'}`, S.layout === 'a4' ? '⤡' : '⛶', S.layout === 'a4' ? 'Thu nhỏ về bố cục cả hai (phím Esc)' : 'Phóng tờ A4 ra cả màn hình');
  }
}
const STEP_PINS = {
  hop:       {doNow: 'Nhấn giữ chuột trên khung 3D bên trái kéo qua lại để xoay quan sát vật và 3 mặt phẳng P₁, P₂, P₃.', p3d: 'Kéo chuột để xoay · Lăn chuột phóng to', p2d: 'Tờ A4 sẽ hiện hình chiếu ở bước tiếp theo'},
  chieu:     {doNow: 'Bấm lần lượt 3 nút "Đèn A", "Đèn B", "Đèn C" bên dưới để chiếu tia vuông góc lên 3 mặt phẳng.', p3d: 'Xem chùm tia chiếu vuông góc chạy vào P₁, P₂, P₃', p2d: 'Hình chiếu Đứng, Bằng, Cạnh hiện dần khi bật đèn'},
  trai:      {doNow: 'Kéo tay nắm đen ở mép mặt phẳng P₂ xuống dưới (hoặc bấm nút "Trải phẳng giúp em") để mở hộp 90°.', p3d: 'Kéo tay nắm đen để mở P₂ và P₃ ra phẳng 90°', p2d: 'Đối chiếu vị trí Bằng (dưới) và Cạnh (phải)'},
  huong:     {doNow: 'Bấm "↻ Xoay quanh trục đứng" hoặc "⤵ Lật về phía trước" để tìm tư thế có điểm độ rõ cao nhất.', p3d: 'Quan sát tư thế vật 3D khi đổi hướng nhìn chính', p2d: 'So sánh số nét thấy (đậm) và nét khuất (đứt)'},
  lienket:   {doNow: 'Chạm hoặc rê chuột vào bất kỳ nét nào trên tờ A4 bên phải để thấy cạnh 3D tạo ra nét đó sáng màu cam!', p3d: 'Cạnh tương ứng sáng cam (cũng có thể chạm vào đây)', p2d: 'Chạm vào một nét liền hoặc nét đứt trên tờ A4'},
  giong:     {doNow: 'Đưa chuột rà qua một góc đỉnh trên tờ A4 bên phải để xem đường gióng Dài – Rộng – Cao và tia 45°.', p3d: 'Đối chiếu kích thước bao Dài × Rộng × Cao', p2d: 'Rê chuột vào đỉnh hình chiếu để hiện đường gióng cam'},
  khuat:     {doNow: 'Nhìn nét đứt đang nhấp nháy cam trên tờ A4, sau đó bấm đúng vào cạnh khuất đó trên vật 3D bên trái.', p3d: 'Chạm vào cạnh bên trong vật tạo ra nét nhấp nháy', p2d: 'Xem nét đứt đang nhấp nháy cam ở hình chiếu nào'},
  xuong:     {doNow: 'Bấm lên bàn kẻ ô bên trái để đặt khối 20 mm (bấm lên mặt khối để chồng cao; giữ Shift + bấm để gỡ).', p3d: 'Bấm đặt khối · Shift + bấm để gỡ khối', p2d: '3 hình chiếu tự động vẽ theo khối vừa ghép'},
  phoi:      {doNow: 'Bấm bật/tắt các nút nguyên công cơ khí bên dưới (Phay bậc, Vát 45°, Khoan lỗ tịt…) để gia công phôi thép.', p3d: 'Phôi thép 3D biến đổi tức thì theo nguyên công', p2d: 'Quan sát nét đứt đáy lỗ tịt và đường tâm gạch chấm'},
  thuthach:  {doNow: 'Đọc yêu cầu của thử thách đang chọn (Vẽ trên lưới chấm A4 / Chạm nét sai / Ghép khối) rồi bấm "Kiểm tra".', p3d: 'Xoay vật 3D để soi kĩ các mặt bị che khuất', p2d: 'Làm bài trực tiếp hoặc đối chiếu đề trên tờ A4'},
  kichthuoc: {doNow: 'Chạm trực tiếp vào các con số trên tờ A4 để tắt kích thước thừa/sai hoặc đổi kí hiệu Ø, rồi bấm "Thẩm định".', p3d: 'Vật mẫu Giá chữ L có hai lỗ tròn Ø20 và Ø18', p2d: 'Chạm vào từng con số kích thước để bật/tắt/đổi Ø'},
  trucdo:    {doNow: 'Bấm chuyển đổi giữa "Vuông góc đều (120°)" và "Xiên góc cân (q=0,5)" rồi quan sát góc phải dưới tờ A4.', p3d: 'Mô hình 3D thật để đối chiếu tỉ lệ chiều sâu', p2d: 'Xem hình chiếu trục đo đính kèm trên khung tên'},
  nhap3d:    {doNow: 'Kéo thả file mô hình 3D (.stl, .obj, .glb) vào màn hình — hoặc bấm "⚡ Thử xuất & đọc lại STL" để xem ngay!', p3d: 'Mô hình 3D nhập từ ngoài (Tinkercad, CAD…)', p2d: 'Máy tự tính 3 hình chiếu Đứng – Bằng – Cạnh'},
  suyluan:   {doNow: 'Bấm "📷 Quét ảnh bản vẽ" (hoặc "⚡ Thử quét ảnh chụp mẫu") — hay tự kéo vẽ nét trên 3 lưới chấm bên phải!', p3d: 'Khối 3D tự động được suy luận và dựng tại đây', p2d: 'Kéo vẽ nét liền/nét đứt trên 3 lưới hoặc thả ảnh chụp'},
  daocat:    {doNow: 'Kéo thanh trượt "Vị trí dao cắt" qua lại để xẻ đôi vật thể và xem phần đặc hiện gạch nghiêng 45°.', p3d: 'Tấm dao cam cắt mở lộ các lỗ khuất bên trong', p2d: 'Hình cắt A–A / B–B / C–C cập nhật trực tiếp'},
  in3d:      {doNow: 'Bấm "▶ Chạy đầu in 3D" hoặc kéo thanh trượt tiến độ để xem đầu phun đắp từng lớp nhựa từ đáy lên đỉnh.', p3d: 'Đầu phun đồng chạy đắp thành bao & ruột ±45°', p2d: 'Bản đồ 12 lát cắt ngang theo từng độ cao h (mm)'},
  taode:     {doNow: 'Chọn mẫu khối (hoặc tự sửa trên bàn kính), điền tên lớp rồi bấm "🖨️ Xuất Phiếu A4 + Đáp án (PDF)".', p3d: 'Chỉnh sửa khối đề bài ngay trên bàn kính', p2d: 'Xem trước bản vẽ 3 hình chiếu của đề kiểm tra'},
  dautruong: {doNow: 'Cho học sinh quét Mã QR vào thi trực tiếp — hoặc bấm "🤖 Diễn tập 5 học sinh nộp bài" để xem thử ngay!', p3d: 'Màn hình máy chiếu điều hành của Giáo viên', p2d: 'Bấm "📱 Phóng to QR" để chiếu to giữa lớp'},
  tongket:   {doNow: 'Xem lại 3 quy tắc cốt lõi và số sao đạt được, hoặc bấm chọn bất kỳ chặng nào phía trên để thực hành tiếp.', p3d: 'Hộp chiếu đã mở phẳng hoàn toàn 90°', p2d: 'Bản vẽ kĩ thuật A4 hoàn chỉnh chuẩn TCVN'},
};

let tipHideT = 0;
function showHoverTip(msg, cx, cy) {
  const el = $('hoverTip');
  if (!el) return;
  if (!msg || !S.tipsOn) { el.classList.remove('on'); return; }
  el.textContent = msg;
  el.classList.add('on');
  const pad = 14, vw = innerWidth, vh = innerHeight;
  const w = el.offsetWidth || 260, h = el.offsetHeight || 44;
  const x = Math.max(8, Math.min(vw - w - 8, (cx || 0) + pad));
  const y = Math.max(8, Math.min(vh - h - 8, (cy || 0) + pad));
  el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  clearTimeout(tipHideT);
  tipHideT = setTimeout(() => el.classList.remove('on'), 4500);
}

function openHelpModal() {
  const modal = $('helpModal');
  $('helpCard').innerHTML = `<h3>❓ Sổ tay Chú giải &amp; Hướng dẫn nhanh (không lo rối!)</h3>`
    + `<div class="cv-hgrid">`
    + `<div class="cv-hbox"><h4>1. Bố cục 2 khung song hành</h4>`
    + `• <b>Khung trái (① Cảnh 3D):</b> Vật thể đặt trong hộp 3 mặt phẳng chiếu <b style="color:${COL.front}">P₁ Đứng (sau)</b>, <b style="color:${COL.top}">P₂ Bằng (dưới)</b>, <b style="color:${COL.side}">P₃ Cạnh (phải)</b>.<br>`
    + `• <b>Khung phải (② Tờ giấy A4):</b> Bản vẽ kĩ thuật 2D tự động sinh ra từ vật 3D bên trái.<br>`
    + `• <b>Thanh vàng "👉 LÀM NGAY":</b> Ở dưới luôn chỉ đúng 1 thao tác cần làm ở bước hiện tại.</div>`
    + `<div class="cv-hbox"><h4>2. Ý nghĩa các loại nét vẽ TCVN</h4>`
    + `• <b>━━━ Nét liền đậm:</b> Cạnh và đường bao nhìn thấy trực tiếp.<br>`
    + `• <b>┅┅┅ Nét đứt mảnh:</b> Cạnh/lỗ bị phần vật phía trước che khuất.<br>`
    + `• <b>─·─ Gạch chấm mảnh:</b> Đường tâm lỗ tròn, trục đối xứng.<br>`
    + `• <b>╱╱╱ Gạch nghiêng 45°:</b> Phần đặc bị mặt phẳng dao cắt đi qua.</div>`
    + `<div class="cv-hbox"><h4>3. Thao tác chuột &amp; cảm ứng</h4>`
    + `• <b>Xoay góc nhìn 3D:</b> Nhấn giữ chuột trái trên nền trống hoặc vật thể rồi kéo.<br>`
    + `• <b>Thu phóng:</b> Lăn con lăn chuột (hoặc chụm 2 ngón tay).<br>`
    + `• <b>Kéo vẽ hình chiếu:</b> Trên lưới chấm xanh, nhấn giữ từ chấm này kéo tới chấm kia.<br>`
    + `• <b>Rê chuột tới đâu:</b> Nhãn giải thích màu đen sẽ hiện ngay cạnh con trỏ!</div>`
    + `<div class="cv-hbox"><h4>4. Đi tắt tới tính năng bạn cần</h4>`
    + `<div class="cv-acts" style="margin-top:4px">`
    + `<button class="cv-tg on" data-a="goStep:nhap3d">📂 Gửi file 3D → Ra 3 hình chiếu</button>`
    + `<button class="cv-tg on" data-a="goStep:suyluan">📷 Gửi ảnh 3 hình chiếu → Ra 3D</button>`
    + `<button class="cv-tg on" data-a="goStep:phoi">⚙️ Xưởng gia công phôi thép</button>`
    + `<button class="cv-tg on" data-a="goStep:kichthuoc">📏 Sửa lỗi kích thước TCVN</button>`
    + `<button class="cv-tg on" data-a="goStep:in3d">🔥 Cắt lớp &amp; Đầu in 3D</button>`
    + `<button class="cv-tg on" data-a="goStep:taode">🖨️ Tạo đề PDF A4 + Mã QR</button>`
    + `</div></div>`
    + `</div>`
    + `<div class="cv-acts" style="justify-content:flex-end">${btn('toggleEco', S.lowSpec ? '⚡ Đang bật Chế độ Máy yếu (Nhẹ)' : '⚡ Bật Chế độ Máy yếu (nếu máy chậm)', S.lowSpec ? 'done' : '')}${btn('closeHelp', 'Đã hiểu · Đóng bảng này', 'pri')}</div>`;
  modal.classList.add('on');
}
$('helpModal').addEventListener('click', (e) => { if (e.target === $('helpModal')) $('helpModal').classList.remove('on'); });

function renderPins() {
  const st = STEPS[S.step];
  const info = STEP_PINS[st.id] || {p3d: 'Kéo để xoay · Lăn chuột thu phóng', p2d: 'Bản vẽ 3 hình chiếu vuông góc'};
  const p3 = $('pin3d'), p2 = $('pin2d');
  if (p3) {
    p3.style.display = S.tipsOn ? 'inline-flex' : 'none';
    p3.innerHTML = `<i>1</i><span>${esc(info.p3d)}</span>`;
  }
  if (p2) {
    p2.style.display = S.tipsOn ? 'inline-flex' : 'none';
    p2.innerHTML = `<i>2</i><span>${esc(info.p2d)}</span>`;
  }
}

// ---------------------------------------------------------------- thanh chặng, nút trên cảnh, đầu tờ giấy
function renderTabs() {
  const c = STEPS[S.step].c;
  const done = (k) => STEPS.filter((s) => s.c === k).every((s) => S.visited.has(STEPS.indexOf(s)));
  const nDone = CHALLENGES.filter((x) => S.prog[x.id]).length;
  $('cv').querySelector('.cv-tabs').innerHTML = CHANG.map((n, k) => `<button class="cv-tab ${k === c ? 'on' : ''} ${done(k) && k < 3 ? 'done' : ''}" data-tab="${k}" data-tip="Chuyển tới Chặng ${k + 1}: ${esc(n)}"><b>${done(k) && k < 3 && k !== c ? '✓' : k + 1}</b><span>${n}</span></button>`).join('')
    + `<div class="cv-tools">${layoutSeg()}`
    + (nDone ? `<div class="cv-prog" data-tip="Số bài thử thách em đã vượt qua (${nDone}/12)"><span>${nDone}/12</span><i><s style="width:${(nDone / 12) * 100}%"></s></i></div>` : '')
    + `<button class="cv-util ${S.tipsOn ? 'on' : ''}" data-a="toggleTips" data-tip="Bật/tắt nhãn chỉ dẫn ① ② và chú thích nổi khi rê chuột">💡<span class="lbl"> Gợi ý${S.tipsOn ? ': Bật' : ': Tắt'}</span></button>`
    + `<button class="cv-util eco ${S.lowSpec ? 'on' : ''}" data-a="toggleEco" data-tip="Chế độ siêu nhẹ cho máy cấu hình yếu hoặc máy chiếu trường học (tắt bóng đổ nặng, giảm phân giải đệm)">⚡<span class="lbl"> Máy yếu${S.lowSpec ? ': Bật' : ''}</span></button>`
    + `<button class="cv-util help" data-a="showHelp" data-tip="Mở bảng giải thích ký hiệu nét vẽ, màu mặt phẳng và lối tắt nhanh">❓<span class="lbl"> Chú giải</span></button>`
    + `</div>`;
}
function renderOverlay() {
  const st = STEPS[S.step];
  const views = [
    ['hero', 'Toàn cảnh', '', 'Góc nhìn xiên thấy rõ cả 3 mặt phẳng P₁, P₂, P₃'],
    ['front', 'Hướng A<span class="nm"> (Đứng)</span>', COL.front, 'Đặt mắt nhìn thẳng từ trước tới vuông góc với P₁'],
    ['top', 'Hướng B<span class="nm"> (Bằng)</span>', COL.top, 'Đặt mắt nhìn thẳng từ trên xuống vuông góc với P₂'],
    ['side', 'Hướng C<span class="nm"> (Cạnh)</span>', COL.side, 'Đặt mắt nhìn thẳng từ trái sang vuông góc với P₃'],
  ];
  $('ovL').innerHTML = views.map(([k, n, dot, tip]) => `<button class="cv-chip" data-view="${k}" data-tip="${tip}">${dot ? `<span class="dot" style="background:${dot}"></span>` : ''}${n}</button>`).join('')
    + `<button class="cv-chip ${S.unfoldGoal > 45 ? 'on' : ''}" data-a="unfold" data-tip="Mở phẳng mặt phẳng P₂ (xuống 90°) và P₃ (sang phải 90°) thành 1 mặt phẳng như tờ giấy A4">${S.unfoldGoal > 45 ? 'Gập hộp 3D' : 'Trải phẳng 90°'}</button>`;
  const r = [];
  if (st.c <= 1 || st.id === 'trucdo' || st.id === 'daocat' || st.id === 'in3d' || st.id === 'tongket') {
    r.push(...CAD.map((m) => `<button class="cv-chip ${S.cadId === m.id ? 'on' : ''}" data-model="${m.id}" data-tip="Đổi sang vật thể mẫu: ${esc(m.name)} (${m.size.join('×')} mm)">${m.short}</button>`));
  }
  r.push(`<button class="cv-chip ${S.xray > 0.3 ? 'on' : ''}" data-a="xray" data-tip="Làm mờ vỏ ngoài vật thể để nhìn xuyên thấu lỗ khoan và rãnh khuất bên trong">Nhìn xuyên</button>`);
  if (st.c <= 1 || st.id === 'xuong' || st.id === 'nhap3d') {
    r.push(`<button class="cv-chip ${S.rays ? 'on' : ''}" data-a="rays" data-tip="Hiện/ẩn các tia chiếu vuông góc nối từ đỉnh vật thể vào mặt phẳng chiếu">Tia chiếu</button>`);
  }
  $('ovR').innerHTML = r.join('');
  renderZoomCtl();
  renderPins();
}
function renderPaperHead() {
  const st = STEPS[S.step];
  const tg = (k, n, on, tip) => `<button class="cv-tg ${on ? 'on' : ''}" data-tg="${k}" data-tip="${tip}">${n}</button>`;
  const h = [];
  if (!['suyluan', 'kichthuoc', 'in3d'].includes(st.id) && (st.id !== 'thuthach' || (S.chs && S.chs.c.type !== 'draw'))) {
    h.push(
      tg('dims', 'Kích thước', S.dims, 'Hiện/ẩn kích thước bao Dài, Rộng, Cao (mm) trên bản vẽ A4'),
      tg('guides', 'Gióng · 45°', S.guides, 'Hiện đường phân giác 45° và cho phép rê chuột vào đỉnh để gióng qua 3 hình chiếu'),
    );
  }
  if (st.c <= 2 || st.id === 'nhap3d' || st.id === 'taode' || st.id === 'trucdo') {
    h.push(tg('hidden', 'Nét khuất', S.hidden, 'Hiện/ẩn các nét đứt biểu diễn cạnh và mặt lỗ bị che khuất'));
  }
  if (['hop', 'chieu', 'trai', 'huong', 'lienket', 'giong', 'khuat', 'xuong', 'phoi', 'taode', 'tongket'].includes(st.id)) {
    h.push(tg('axoOn', 'Trục đo', S.axoOn, 'Đính kèm thêm Hình chiếu trục đo 3D ở góc phải dưới bản vẽ A4'));
  }
  if (S.axoOn || st.id === 'trucdo') {
    h.push(`<button class="cv-tg ${S.axoMode === 'iso' ? 'on' : ''}" data-a="axoM:iso" data-tip="Hình chiếu trục đo vuông góc đều: góc trục 120°, giữ nguyên tỉ lệ p = q = r = 1">120° Đều</button>`);
    h.push(`<button class="cv-tg ${S.axoMode === 'cab' ? 'on' : ''}" data-a="axoM:cab" data-tip="Hình chiếu trục đo xiên góc cân: mặt đứng 90°, chiều sâu nghiêng 45° co ngắn một nửa q = 0,5">Xiên q=0,5</button>`);
  }
  h.push(`<button class="cv-tg on" data-a="showQR" data-tip="Mở mã QR lớn để học sinh dùng điện thoại quét mở đề 3D hoặc vào Đấu trường">📱 Mã QR</button>`);
  const qrBtn = h.pop();
  const infoP = STEP_PINS[st.id];
  const titleP = S.tipsOn && infoP ? `<span class="cv-pinh"><i>2</i><span>${esc(infoP.p2d)}</span></span>` : '<h3>Bản vẽ kĩ thuật · A4</h3>';
  $('ph').innerHTML = titleP
    + (h.length ? `<button class="cv-tg ${S.viewMenu ? 'on' : ''}" data-a="viewMenu" data-tip="Chọn lớp hiển thị trên bản vẽ: kích thước, đường gióng, nét khuất, trục đo">🎛️ Hiển thị ▾</button>` : '')
    + qrBtn
    + (S.viewMenu && h.length ? `<div class="cv-vmenu"><h5>Lớp hiển thị trên bản vẽ</h5>${h.join('')}</div>` : '');
}

// ---------------------------------------------------------------- thẻ hướng dẫn
function renderGuide() {
  const st = STEPS[S.step], m = CAD_BY_ID[S.cadId];
  let k = `Chặng ${st.c + 1} · ${CHANG[st.c]}`, t = st.t, b = '', acts = '', extra = '';
  if (st.id === 'hop') {
    b = `Theo TCVN (<b>góc chiếu thứ nhất</b>), vật đặt giữa người nhìn và ba mặt phẳng: <b style="color:${COL.front}">P₁ phía sau</b>, <b style="color:${COL.top}">P₂ phía dưới</b>, <b style="color:${COL.side}">P₃ bên phải</b>. Kéo trên cảnh để xoay, lăn chuột để phóng to. Chọn vật mẫu ở góc phải cảnh.`;
    extra = `<div class="cv-note"><b>${esc(m.name)}</b> · ${m.size.join(' × ')} mm. ${esc(m.desc)}</div>`;
    acts = btn('next', 'Bật đèn chiếu →', 'pri');
  } else if (st.id === 'chieu') {
    const n = VK.filter((v) => S.shone[v]).length;
    b = 'Bấm từng đèn. Tia chiếu <b>song song nhau và vuông góc</b> với mặt phẳng, mang hình dạng vật lên mặt phẳng đó. Bản vẽ bên phải hiện ra cùng lúc.';
    acts = VK.map((v) => btn(`shine:${v}`, `<span class="dot" style="background:${COL[v]}"></span>Đèn ${DIR[v]}${S.shone[v] ? ' ✓' : ''}`, S.shone[v] ? 'done' : '')).join('');
    extra = n === 3 ? '<div class="cv-note ok">Đủ ba hình chiếu. Nhưng chúng đang nằm trên ba mặt phẳng vuông góc nhau, chưa vẽ lên một tờ giấy được. Bước sau: trải phẳng.</div>'
      : `<div class="cv-note">Đã chiếu ${n}/3 hướng.${S.shone.front ? ' Hình chiếu đứng cho biết <b>dài và cao</b>.' : ''}${S.shone.top ? ' Hình chiếu bằng cho biết <b>dài và rộng</b>.' : ''}${S.shone.side ? ' Hình chiếu cạnh cho biết <b>rộng và cao</b>.' : ''}</div>`;
    if (n === 3) acts += btn('next', 'Trải phẳng →', 'pri');
  } else if (st.id === 'trai') {
    b = `Cầm <b>tay nắm đen</b> ở mép P₂ kéo xuống, mép P₃ kéo sang phải (hoặc bấm nút). P₂ quay <b>90° quanh trục Ox</b>, P₃ quay <b>90° quanh trục Oz</b>; P₁ đứng yên.`;
    const done = S.unfold > 88;
    extra = `<div class="cv-meter">Góc mở <i><s style="width:${(S.unfold / 90) * 100}%;background:${done ? '#16a34a' : '#16181d'}"></s></i> <b>${vn(S.unfold)}°</b></div>`
      + (done ? '<div class="cv-note ok">Ba hình chiếu nằm chung một mặt phẳng: <b>bằng ở dưới đứng, cạnh ở bên phải đứng</b>. Đó chính là bố cục tờ A4 bên phải.</div>' : '');
    acts = btn('unfold', S.unfoldGoal > 45 ? 'Gập lại' : 'Trải phẳng giúp em', '') + btn('view:flat', 'Nhìn thẳng bản vẽ') + (done ? btn('next', 'Tiếp →', 'pri') : '');
  } else if (st.id === 'huong') {
    const sc = frontScore(prepOf(S.cadId), S.R), bc = bestCache[S.cadId];
    const pct = bc ? Math.max(0, Math.min(1, (sc.score - bc.best * 0.4) / (bc.best * 0.6))) : null;
    b = 'Hình chiếu đứng là hình quan trọng nhất: nên cho thấy <b>nhiều đặc điểm nhất</b> và <b>ít nét khuất nhất</b>. Xoay vật rồi xem bản vẽ và thang điểm thay đổi.';
    extra = `<div class="cv-meter">Độ rõ của hình chiếu đứng <i><s style="width:${pct === null ? 0 : pct * 100}%;background:${pct > 0.95 ? '#16a34a' : pct > 0.6 ? '#f59e0b' : '#dc2626'}"></s></i> <b>${pct === null ? 'đang tính…' : vn(pct * 100) + ' %'}</b></div>`
      + `<div class="cv-note">Nét thấy ${vn(sc.v)} mm · nét khuất ${vn(sc.h)} mm.${pct !== null && pct > 0.95 ? ' <b>Đây là hướng chiếu chính tốt.</b>' : ''}</div>`;
    acts = btn('rotY', '↻ Xoay quanh trục đứng') + btn('rotX', '⤵ Lật về phía trước') + btn('bestR', 'Về tư thế tốt nhất') + btn('next', 'Sang chặng 2 →', 'pri');
  } else if (st.id === 'lienket') {
    b = 'Rê chuột hoặc chạm vào <b>một nét trên bản vẽ</b>: cạnh tạo ra nét đó sáng lên trên vật 3D và trên cả ba hình chiếu. Chạm vào <b>vật 3D</b> để làm ngược lại.';
    if (S.sel) {
      const L = S.sel.lines;
      extra = `<div class="cv-note"><b>${S.sel.kind}</b> · xuất hiện trên ${L.map((x) => VIEW_NAME[x.v]).filter((x, i, a) => a.indexOf(x) === i).join(', ')}. ${S.sel.tip}</div>`;
    } else extra = '<div class="cv-note">Thử chạm vào một nét đứt: nó là cạnh nằm sau, bị che khi nhìn theo hướng chiếu.</div>';
    acts = btn('next', 'Tiếp →', 'pri');
  } else if (st.id === 'giong') {
    const bb = S.bb, L = bb.max[0] - bb.min[0], H = bb.max[1] - bb.min[1], W = bb.max[2] - bb.min[2];
    b = 'Đưa con trỏ tới <b>một đỉnh</b> trên bản vẽ: đường gióng cam chạy qua cả ba hình chiếu. Chiều rộng đi từ hình chiếu bằng sang hình chiếu cạnh qua <b>đường 45°</b>.';
    extra = `<div class="cv-note"><b>Dài ${vn(L)} mm</b>: đứng = bằng (thẳng hàng dọc) · <b>Cao ${vn(H)} mm</b>: đứng = cạnh (thẳng hàng ngang) · <b>Rộng ${vn(W)} mm</b>: bằng = cạnh (qua 45°)</div>`;
    acts = btn('next', 'Tiếp →', 'pri');
  } else if (st.id === 'khuat') {
    const q = S.quiz;
    b = 'Một nét đứt đang <b>nhấp nháy cam</b> trên bản vẽ. Chạm vào chỗ trên vật 3D tạo ra nét đó. Vật đang trong suốt một phần để em nhìn vào bên trong.';
    if (q && q.done) extra = `<div class="cv-note ok">Xong! Đúng ${q.score}/${q.list.length} câu ngay lần đầu.</div>`;
    else if (q) extra = `<div class="cv-note ${q.msg?.k || ''}">Câu ${q.i + 1}/${q.list.length} · nét đứt trên <b>${VIEW_NAME[q.list[q.i].v]}</b>. ${q.msg?.t || ''}</div>`;
    acts = btn('quizNew', 'Đổi câu khác') + (q && q.done ? btn('next', 'Sang Xưởng khối →', 'pri') : btn('quizHint', 'Gợi ý'));
  } else if (st.id === 'xuong') {
    b = 'Chạm lên <b>bàn kính</b> để đặt khối, chạm vào mặt một khối để chồng thêm. Ba hình chiếu trên mặt phẳng và trên tờ A4 <b>cập nhật ngay</b>. Mỗi khối cạnh 20 mm.';
    acts = btn('tool:add', 'Thêm khối', S.tool === 'add' ? 'on' : '') + btn('tool:remove', 'Gỡ khối', S.tool === 'remove' ? 'on' : '') + btn('undo', 'Hoàn tác', '', S.undo.length ? '' : 'disabled') + btn('clear', 'Xoá hết');
    extra = `<div class="cv-note">${S.cells.size} khối · <span class="cv-kbd">Shift</span> + chạm để gỡ nhanh · <span class="cv-kbd">Z</span> hoàn tác</div><div class="cv-acts">${SAMPLES.map((s) => btn(`sample:${s.id}`, s.name)).join('')}</div>`;
    acts += btn('next', 'Sang Xưởng Phôi thép →', 'pri');
  } else if (st.id === 'phoi') {
    b = 'Bắt đầu từ <b>phôi thép hộp đặc 100 × 60 × 68 mm</b>, bật/tắt từng <b>nguyên công cơ khí</b> (phay bậc, phay rãnh U, vát mép 45°, khoan lỗ xuyên, khoan lỗ tịt). Quan sát cách <b>lỗ tịt dừng nét đứt ở đáy</b> và <b>đường tâm gạch chấm</b> tự sinh trên tờ A4!';
    extra = `<div class="cv-ops">${MACH_OPS_CATALOG.map((item) => `<button class="cv-op ${hasMachOp(item.uid) ? 'on' : ''}" data-a="machOp:${item.uid}">${hasMachOp(item.uid) ? '✓ ' : '+ '}${esc(item.label)}</button>`).join('')}</div>`
      + `<div class="cv-note">Đang thực hiện <b>${S.mach.ops.length} nguyên công</b>: ${S.mach.ops.length ? S.mach.ops.map(opLabel).map(esc).join(' → ') : 'Phôi hộp nguyên bản chưa gia công'}.</div>`;
    acts = PRESET_JOBS.map((jb) => btn(`machPre:${jb.id}`, jb.name, S.mach.presetId === jb.id ? 'on' : '')).join('')
      + btn('exportStl', '💾 Xuất chi tiết (.stl)')
      + btn('machToSlice', '🔥 Đưa sang Cắt lớp In 3D')
      + btn('next', 'Sang Thử thách →', 'pri');
  } else if (st.id === 'thuthach') {
    ({k, t, b, acts, extra} = challengeGuide());
  } else if (st.id === 'kichthuoc') {
    const au = S.dimCh.audit;
    b = 'Chạm trực tiếp vào <b>các con số kích thước trên tờ A4</b> để bật/tắt hoặc đổi kí hiệu (<b>Ø20 → 20 → R10 → tắt</b>). Sửa lại đề bài đang mắc lỗi thành bản vẽ chuẩn <b>TCVN 5705</b>!';
    const topBar = `<div class="cv-acts">${btn('dimAudit', '🔍 Thẩm định theo TCVN', 'pri')}${btn('dimBroken', '↺ Đề bài có 5 lỗi mẫu')}${btn('dimEmpty', '🧹 Xoá trắng tự ghi')}${btn('dimClean', '✓ Xem bộ chuẩn 9 kích thước')}${btn('next', 'Sang Hình chiếu trục đo →')}</div>`;
    if (au) {
      extra = topBar + `<div class="cv-note ${au.ok ? 'ok' : 'bad'}"><b>${esc(au.summary)}</b> (đang bật ${au.selectedCount} kích thước)</div>`;
      if (!au.ok && au.issues.length) {
        extra += `<div class="cv-tutor"><h4><i>!</i>Biên bản thẩm định TCVN (${au.issues.length} điểm cần sửa)</h4><div class="cv-tux">${au.issues.map((it, idx) => `${idx + 1}. ${esc(it.msg)}`).join('<br>')}</div></div>`;
      }
    } else {
      extra = topBar + `<div class="cv-note hint">Đang chọn <b>${S.dimCh.selectedIds.length}</b> kích thước trên bản vẽ. Chạm vào số kích thước trên tờ A4 để sửa, sau đó bấm <b>Thẩm định theo TCVN</b>!</div>`;
    }
    acts = '';
  } else if (st.id === 'trucdo') {
    const md = AXO_MODES[S.axoMode];
    const wReal = S.bb ? Math.round(S.bb.max[2] - S.bb.min[2]) : 60;
    const wCab = vn(wReal * 0.5, 1);
    b = `So sánh hai loại <b>hình chiếu trục đo</b> trong SGK Công nghệ 10 ngay trên góc phải tờ A4: <b>Vuông góc đều</b> (góc trục 120°, giữ nguyên p = q = r = 1) và <b>Xiên góc cân</b> (mặt đứng 90°, trục chiều sâu nghiêng 45° và <b>co ngắn một nửa q = 0,5</b>).`;
    extra = `<div class="cv-note"><b>${esc(md.name)}:</b> ${esc(md.rule)}<br>Ví dụ với <b>${esc(m.name)}</b> có chiều rộng thật <b>W = ${wReal} mm</b>: trên Xiên góc cân cạnh nghiêng 45° chỉ vẽ dài <b>${wCab} mm</b> (nếu vẽ đủ ${wReal} mm hình sẽ bị dài biến dạng!).</div>`;
    const qa = S.axoQuizAns;
    extra += `<div class="cv-note ${qa === '30' ? 'ok' : qa ? 'bad' : ''}"><b>Kiểm tra nhanh bẫy q = 0,5:</b> Một vật có chiều rộng thật 60 mm. Khi vẽ Hình chiếu trục đo xiên góc cân tỉ lệ 1:1, đoạn nghiêng 45° vẽ dài bao nhiêu? `
      + `${btn('axoQ:60', '60 mm', qa === '60' ? 'on' : '')} ${btn('axoQ:30', '30 mm', qa === '30' ? 'done' : '')} ${btn('axoQ:45', '45 mm', qa === '45' ? 'on' : '')}`
      + (qa === '30' ? '<br>✓ Chính xác! Cạnh theo trục chiều sâu nhân với q = 0,5 nên 60 × 0,5 = 30 mm.' : qa ? '<br>✗ Chưa đúng — nhớ nhân chiều rộng với hệ số biến dạng q = 0,5 nhé!' : '')
      + `</div>`;
    acts = btn('axoM:iso', 'Vuông góc đều (120° · p=q=r=1)', S.axoMode === 'iso' ? 'on' : '')
      + btn('axoM:cab', 'Xiên góc cân (90°–135° · q=0,5)', S.axoMode === 'cab' ? 'on' : '')
      + btn('axoHid', S.axoHidden ? 'Đang hiện nét đứt trục đo' : 'Ẩn nét đứt trục đo (quy ước)', S.axoHidden ? 'on' : '')
      + btn('next', 'Sang Nhập file 3D →', 'pri');
  } else if (st.id === 'nhap3d') {
    const cm = S.custom3D;
    b = 'Kéo thả file <b>.stl, .obj, .glb</b> vào trang (từ Tinkercad, Fusion 360, SolidWorks, SketchUp…) hoặc bấm nút chọn file. Máy tự hàn lưới tam giác, đặt vật vào hộp chiếu và <b>tính ngay 3 hình chiếu chuẩn TCVN</b>.';
    extra = cm
      ? `<div class="cv-note ok">Đã nạp <b>${esc(cm.name)}.${cm.ext}</b> · ${cm.tris.toLocaleString('vi-VN')} tam giác · bao ngoài <b>${cm.dims.join(' × ')} mm</b> (${cm.unitNote}).</div>`
      : `<div class="cv-note">Chưa chọn file ngoài — đang hiển thị mẫu mặc định. Bấm <b>Thử xuất &amp; đọc lại STL</b> để kiểm chứng ngay trên máy!</div>`;
    acts = btn('open3d', '📂 Chọn file 3D (.stl, .obj, .glb)', 'pri')
      + btn('demoStl', '⚡ Thử xuất & đọc lại STL')
      + btn('exportStl', '💾 Tải vật hiện tại (.stl)')
      + btn('rotY', '↻ Xoay 90° đứng') + btn('rotX', '⤵ Lật 90° ngang')
      + btn('next', 'Sang Quét ảnh / 2D → 3D →');
  } else if (st.id === 'suyluan') {
    const rr = S.recon.res;
    b = 'Tải <b>ảnh chụp bản vẽ 3 hình chiếu</b> để máy tự khử bóng râm, bắt nét liền/nét đứt và dựng ngay khối 3D — hoặc tự kéo vẽ trực tiếp trên ba lưới Đứng, Bằng, Cạnh để máy kiểm tra đơn nghiệm / đa nghiệm / mâu thuẫn!';
    const stCls = rr?.status === 'unique' ? 'ok' : rr?.status === 'ambiguous' ? 'hint' : rr?.status?.startsWith('conflict') ? 'bad' : '';
    extra = `<div class="cv-note ${stCls}">${rr ? esc(rr.message) : 'Hãy vẽ hoặc quét ảnh ít nhất 2 hình chiếu để máy dựng khối 3D.'}${S.recon.vecMsg ? `<br><span style="color:#3730a3">📷 ${esc(S.recon.vecMsg)}</span>` : ''}</div>`;
    if (rr?.solutions?.length > 1) {
      extra += `<div class="cv-acts">${rr.solutions.map((sol, idx) => btn(`reconSol:${idx}`, `Nghiệm ${idx + 1} (${sol.length} khối)`, idx === S.recon.solIdx ? 'on' : '')).join('')}</div>`;
    }
    extra += `<div class="cv-acts">${btn('openImg', '📷 Quét ảnh bản vẽ → Tự bắt nét & dựng 3D', 'on')}${btn('demoScanImg', '⚡ Thử quét ảnh chụp mẫu (có bóng râm)')}${S.recon.bgImage ? btn('clearImg', 'Bỏ ảnh nền') : ''}${btn('reconPre:chu-l', 'Mẫu: Chữ L')}${btn('reconPre:ham', 'Mẫu: Hầm')}${btn('reconPre:ambig', 'Mẫu đa nghiệm')}${btn('reconPre:conflict', 'Mẫu mâu thuẫn')}</div>`;
    acts = btn('pen:v', 'Nét liền', sheet.tool === 'v' ? 'on' : '')
      + btn('pen:h', 'Nét đứt', sheet.tool === 'h' ? 'on' : '')
      + btn('pen:erase', 'Tẩy', sheet.tool === 'erase' ? 'on' : '')
      + btn('reconClear', 'Xoá bản vẽ')
      + btn('exportStl', '💾 Xuất khối 3D (.stl)')
      + btn('next', 'Sang Dao cắt ảo →', 'pri');
  } else if (st.id === 'daocat') {
    const def = CUT_DEF[S.cut.plane];
    const ax = def.axis, lo = Math.round(S.bb.min[ax] + 2), hi = Math.round(S.bb.max[ax] - 2);
    b = 'Kéo thanh trượt để đưa <b>dao cắt ảo</b> đi xuyên qua vật thể: nửa trước mặt phẳng cắt được tách bỏ, phần đặc chạm dao hiện <b>đường gạch nghiêng 45°</b> chuẩn TCVN, các lỗ và rãnh khuất bên trong lộ ra thành <b>nét liền đậm</b>.';
    extra = `<div class="cv-row">`
      + `<label class="cv-sl">${def.label} · vị trí ${vn(S.cut.pos)} mm <input type="range" id="cutRange" min="${lo}" max="${hi}" step="1" value="${Math.round(S.cut.pos)}"></label>`
      + `</div>`
      + `<div class="cv-note">Trên bản vẽ A4: <b>${S.cut.mode === 'only' ? 'Mặt cắt' : 'Hình cắt'} ${def.code}–${def.code}</b> cập nhật tức thì kèm ký hiệu vết mặt phẳng cắt và mũi tên hướng nhìn.</div>`;
    acts = btn('cutP:front', 'Cắt đứng A–A', S.cut.plane === 'front' ? 'on' : '')
      + btn('cutP:top', 'Cắt bằng B–B', S.cut.plane === 'top' ? 'on' : '')
      + btn('cutP:side', 'Cắt cạnh C–C', S.cut.plane === 'side' ? 'on' : '')
      + btn('cutM:full', 'Hình cắt đầy đủ', S.cut.mode === 'full' ? 'on' : '')
      + btn('cutM:only', 'Chỉ Mặt cắt rời', S.cut.mode === 'only' ? 'on' : '')
      + btn('next', 'Sang Cắt lớp & In 3D →', 'pri');
  } else if (st.id === 'in3d') {
    const sd = S.slicer.data;
    const curL = sd ? Math.min(sd.layerCount, Math.floor(S.slicer.progress * sd.layerCount) + 1) : 1;
    b = 'Máy xắt chi tiết thành <b>20 lát cắt ngang (Z-Slicer)</b> với chu vi thành và đường đắp ruột đan chéo ±45° như máy in 3D thực tế. Bên trái: <b>đầu phun đồng</b> chạy đắp từng sợi nhựa; bên phải: <b>bản đồ 12 lát cắt CT-Scan</b> theo độ cao!';
    extra = `<div class="cv-row">`
      + `<label class="cv-sl">Tiến độ đắp lớp ${Math.round(S.slicer.progress * 100)}% (Lớp ${curL}/${sd?.layerCount || 20}) <input type="range" id="sliceRange" min="0" max="100" step="1" value="${Math.round(S.slicer.progress * 100)}"></label>`
      + `</div>`
      + `<div class="cv-note">Mỗi lớp dày <b>${sd ? vn(sd.layerH, 1) : '3,5'} mm</b> · Tổng chiều dài sợi nhựa G-code: <b>${sd ? vn(sd.totalFilamentMeters, 2) : '—'} m</b> · Nguồn vật thể: <b>${S.slicer.source === 'mach' ? 'Phôi thép vừa gia công' : m.name}</b>.</div>`;
    acts = btn('slicePlay', S.slicer.playing ? '⏸ Tạm dừng đầu in' : '▶ Chạy đầu in 3D', 'pri')
      + btn('sliceSheetTg', S.slicer.showSheet ? '🗺️ Đang xem 12 lát cắt ngang' : '📐 Đang xem 3 hình chiếu', S.slicer.showSheet ? 'on' : '')
      + btn('sliceSrc:cad', 'Vật mẫu CAD', S.slicer.source === 'cad' ? 'on' : '')
      + btn('sliceSrc:mach', 'Phôi thép đã gia công', S.slicer.source === 'mach' ? 'on' : '')
      + btn('next', 'Sang Tạo đề & Đấu trường →');
  } else if (st.id === 'taode') {
    const cells = [...S.cells].map(parseKey);
    const aud = auditProblem(cells);
    const code = cells.length ? encodeCells(cells, {t: S.teach.type, m: S.teach.miss}) : '';
    const shareUrl = code ? `${location.href.split('?')[0]}?de=${code}` : '';
    const qr = shareUrl && shareUrl.length <= 104 ? makeQRSvg(shareUrl, 22) : '';
    b = 'Ghép hoặc sửa vật ngay trên bàn kính bên trái (hoặc lấy mẫu có sẵn). Máy <b>tự kiểm định đề có duy nhất 1 đáp án</b> rồi xuất <b>Phiếu bài tập A4 + Đáp án chấm + Mã QR</b> hoàn toàn offline trong 1 cú bấm.';
    extra = (qr ? `<div class="cv-qrbox">${qr}<div><b>📱 Mã QR đề bài (quét bằng điện thoại để mở 3D)</b> · ${esc(aud.msg)}<br><span style="color:#5b6472;word-break:break-all">${esc(shareUrl)}</span></div></div>` : `<div class="cv-note ${aud.ok ? 'ok' : 'hint'}">${esc(aud.msg)}</div>`)
      + `<div class="cv-row">`
      + `<input class="cv-inp" id="tTitle" placeholder="Tiêu đề phiếu" value="${esc(S.teach.title)}" style="min-width:220px">`
      + `<input class="cv-inp" id="tSchool" placeholder="Tên trường (tuỳ chọn)" value="${esc(S.teach.school)}" style="width:170px">`
      + `<input class="cv-inp" id="tCls" placeholder="Lớp" value="${esc(S.teach.cls)}" style="width:82px">`
      + `</div>`
      + `<div class="cv-acts">${SAMPLES.map((s) => btn(`sample:${s.id}`, `Mẫu: ${s.name}`)).join('')}</div>`;
    acts = btn('tType:draw:top', 'Đề: Vẽ HC Bằng', S.teach.type === 'draw' && S.teach.miss === 'top' ? 'on' : '')
      + btn('tType:draw:side', 'Đề: Vẽ HC Cạnh', S.teach.type === 'draw' && S.teach.miss === 'side' ? 'on' : '')
      + btn('tType:draw:front', 'Đề: Vẽ HC Đứng', S.teach.type === 'draw' && S.teach.miss === 'front' ? 'on' : '')
      + btn('tType:build:top', 'Đề: Đọc 3 HC dựng vật', S.teach.type === 'build' ? 'on' : '')
      + btn('tryCustomDe', '▶ Giải thử đề này')
      + btn('printA4', '🖨️ Xuất Phiếu A4 + Đáp án (PDF)', 'pri')
      + btn('next', 'Sang Đấu trường QR →');
  } else if (st.id === 'dautruong') {
    const snap = S.arena.state;
    const code = snap?.code || '------';
    const roomUrl = `${location.href.split('?')[0]}?phong=${code}`;
    const qr = roomUrl.length <= 104 ? makeQRSvg(roomUrl, 22) : '';
    const hardCh = snap?.hardestId ? CHALLENGES.find((x) => x.id === snap.hardestId) : null;
    b = 'Chiếu màn hình này lên bảng lớp: học sinh quét <b>Mã QR phòng thi</b> để làm 5 thử thách (xáo thứ tự chống nhìn bài). <b>Bảng xếp hạng trực tiếp</b> và <b>câu cả lớp sai nhiều nhất</b> cập nhật tức thì!';
    const topBtns = btn('arenaSim', '🤖 Diễn tập 5 học sinh nộp bài', 'pri')
      + btn('showArenaQR', '📱 Phóng to QR phòng thi')
      + (hardCh ? btn(`arenaFix:${hardCh.id}`, `🔍 Mở Gia sư chữa "${hardCh.name}"`, 'on') : '')
      + btn('arenaJoinSelf', '▶ Vào thử tư cách Học sinh')
      + btn('arenaReset', '🔄 Đổi mã phòng');
    extra = `<div class="cv-qrbox">${qr || ''}<div style="flex:1"><b>🏆 PHÒNG ĐẤU TRƯỜNG: <span style="font-size:18px;color:#4f46e5;letter-spacing:1.5px">${esc(code)}</span></b> · ${esc(snap?.netStatus || '')}<br><span style="color:#5b6472;word-break:break-all">${esc(roomUrl)}</span><div class="cv-acts" style="margin-top:6px">${topBtns}</div></div></div>`;
    if (hardCh) {
      extra += `<div class="cv-note bad">🔥 <b>Điểm nóng cả lớp sai nhiều nhất:</b> câu <b>${esc(hardCh.name)} (${esc(hardCh.title)})</b> (${snap.maxWrong} lượt nhầm) — bấm <b>🔍 Mở Gia sư chữa "${esc(hardCh.name)}"</b> ở trên để giảng ngay!</div>`;
    }
    if (snap?.players?.length) {
      extra += `<table class="cv-board"><thead><tr><th>#</th><th>Học sinh</th><th>Điểm</th><th>Tiến độ</th><th>Thời gian</th></tr></thead><tbody>`
        + snap.players.slice(0, 8).map((p, idx) => `<tr><td><b>${idx + 1}</b></td><td>${esc(p.name)}</td><td><b>${p.score}/5</b></td><td>${p.done}/5 câu</td><td>${p.timeSec}s</td></tr>`).join('')
        + `</tbody></table>`;
    }
    acts = '';
  } else if (st.id === 'tongket') {
    const got = CHALLENGES.reduce((s, x) => s + (S.prog[x.id] || 0), 0), nDone = CHALLENGES.filter((x) => S.prog[x.id]).length;
    b = 'Ba điều cần nhớ khi đọc và vẽ hình chiếu vuông góc theo TCVN:';
    extra = `<div class="cv-note"><b>1. Vị trí:</b> hình chiếu bằng nằm dưới hình chiếu đứng, hình chiếu cạnh nằm bên phải hình chiếu đứng.<br><b>2. Gióng hàng:</b> đứng và bằng cùng chiều dài; đứng và cạnh cùng chiều cao; bằng và cạnh cùng chiều rộng.<br><b>3. Nét vẽ &amp; TCVN:</b> cạnh thấy nét liền đậm, cạnh khuất nét đứt, đường tâm gạch chấm; lỗ tròn ghi Ø, hình chiếu trục đo xiên góc cân co chiều sâu q = 0,5.</div>`
      + `<div class="cv-note ${nDone === 12 ? 'ok' : ''}">Thử thách: <b>${nDone}/12</b> bài · <span class="cv-stars">★</span> <b>${got}/36</b> sao.${nDone < 12 ? ' Còn thử thách chưa làm, quay lại để lấy đủ sao nhé.' : ' Xuất sắc!'}</div>`;
    acts = btn('prev', '← Về Đấu trường', 'pri') + btn('restart', 'Ôn lại từ đầu') + btn('resetProg', 'Xoá tiến độ trên máy này');
  }
  const doInfo = S.tipsOn && STEP_PINS[st.id]?.doNow
    ? `<div class="cv-do"><b class="tag">👉 LÀM NGAY</b><span>${esc(STEP_PINS[st.id].doNow)}</span></div>`
    : '';
  const nav = `<div class="cv-nav">${S.step > 0 ? btn('prev', '← Bước trước') : ''}${S.step < STEPS.length - 1 && !/data-a="next"/.test(acts) ? btn('next', 'Bước sau →') : ''}</div>`;
  $('guide').innerHTML = `<div><div class="cv-gk">${k}<em>Bước ${S.step + 1}/${STEPS.length}</em></div><div class="cv-gt">${t}</div>${doInfo}${doInfo ? `<details class="cv-more"><summary>ℹ️ Giải thích thêm</summary><div class="cv-gb">${b}</div></details>` : `<div class="cv-gb">${b}</div>`}${extra}${acts ? `<div class="cv-acts">${acts}</div>` : ''}</div>${nav}`;
  renderPins();
}

// ---------------------------------------------------------------- đèn chiếu
function shine(v) {
  S.beam = {v, t0: performance.now()};
  S.focus = v;
  scene.setView({front: 'hero', top: 'hero', side: 'hero'}[v]);
}
function tickBeam(now) {
  const b = S.beam;
  if (!b) return false;
  const t = (now - b.t0) / 1000, D = 1.6;
  scene.vis.beam = {front: 0, top: 0, side: 0};
  scene.vis.beam[b.v] = Math.sin(Math.min(1, t / D) * Math.PI);
  S.reveal[b.v] = Math.max(S.reveal[b.v], Math.max(0, Math.min(1, (t - 0.3) / 1.0)));
  sheet.setReveal(S.reveal);
  if (t >= D) {
    S.shone[b.v] = true; S.reveal[b.v] = 1; S.beam = null; S.focus = null; scene.vis.beam = {front: 0, top: 0, side: 0};
    sheet.setReveal(S.reveal); renderGuide();
    const n = VK.filter((x) => S.shone[x]).length;
    toast(n === 3 ? 'Đủ ba hình chiếu!' : `Đã có ${VIEW_NAME[b.v]}`, n === 3 ? 'ok' : '');
  }
  return true;
}

// ---------------------------------------------------------------- liên kết 3D ↔ 2D
function linesBySrc(src) {
  const out = [];
  for (const v of VK) (S.views[v] || []).forEach((l, i) => { if (l.src === src) out.push({v, i, l}); });
  return out;
}
function selectSrc(src, viaView) {
  const L = linesBySrc(src);
  if (!L.length) return;
  sheet.highlight((v, l) => l.src === src);
  scene.highlight3(L.filter((x) => x.l.p3).map((x) => x.l.p3));
  const byView = {};
  for (const x of L) (byView[x.v] = byView[x.v] || []).push([x.l.a, x.l.b]);
  scene.setPlaneHighlight(byView);
  const hid = L.filter((x) => x.l.t === 'h').map((x) => VIEW_NAME[x.v]), vis = L.filter((x) => x.l.t === 'v').map((x) => VIEW_NAME[x.v]);
  const u = (a) => a.filter((x, i) => a.indexOf(x) === i);
  const kind = src[0] === 'l' ? 'Đường bao của mặt lỗ trụ' : 'Cạnh của vật';
  const tip = (u(vis).length ? `Thấy (nét liền) trên ${u(vis).join(', ')}. ` : '') + (u(hid).length ? `Bị che (nét đứt) trên ${u(hid).join(', ')}.` : '');
  S.sel = {src, lines: L, kind, tip};
  if (STEPS[S.step].id === 'lienket') renderGuide();
}
function clearSel() { S.sel = null; sheet.highlight(null); scene.highlight3(null); scene.setPlaneHighlight(null); }
function onSheetHover(h) {
  const id = STEPS[S.step].id;
  if (id === 'lienket' || id === 'giong') { if (h && h.line.src) selectSrc(h.line.src, h.v); else if (!h && id === 'giong') clearSel(); }
}
function onSheetTap(h) {
  const id = STEPS[S.step].id;
  if (id === 'lienket' || id === 'giong') { if (h.line.src) selectSrc(h.line.src, h.v); return; }
  if (STEPS[S.step].id === 'thuthach' && S.chs && S.chs.c.type === 'error') tapError(h);
}
// điểm trên vật → nét gần nhất (theo khoảng cách 3D tới đoạn cạnh)
function d3seg(p, a, b) {
  const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, t = Math.max(0, Math.min(1, L2 ? (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / L2 : 0));
  return Math.hypot(w[0] - t * v[0], w[1] - t * v[1], w[2] - t * v[2]);
}
function nearestSrc(p) {
  let best = null, bd = 9;
  for (const v of VK) for (const l of S.views[v]) if (l.p3 && l.src) { const d = d3seg(p, l.p3[0], l.p3[1]); if (d < bd) { bd = d; best = l.src; } }
  return best;
}

// ---------------------------------------------------------------- câu đố nét khuất
function startQuiz() {
  const pool = [];
  const seen = new Set();
  for (const v of VK) S.views[v].forEach((l, i) => {
    if (l.t !== 'h' || !l.src || seen.has(l.src)) return;
    if (Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) < 6) return;
    seen.add(l.src); pool.push({v, i, l});
  });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  S.quiz = {list: pool.slice(0, 3), i: 0, tries: 0, score: 0, done: !pool.length, msg: pool.length ? null : {k: 'ok', t: 'Vật này không có nét khuất.'}};
  showQuiz();
}
function showQuiz() {
  const q = S.quiz;
  sheet.clearClass('ask'); clearSel();
  if (!q || q.done) return;
  const it = q.list[q.i];
  sheet.flash(it.v, it.i, 'ask');
}
function quizAnswer(p) {
  const q = S.quiz, it = q.list[q.i];
  // so trên hướng chiếu của nét: điểm chạm chiếu lên mặt phẳng hình chiếu phải rơi gần nét đứt (≤ 6 mm)
  const U = {front: [0, 1], top: [0, 2], side: [2, 1]}[it.v];
  const pu = [p[U[0]], p[U[1]]];
  const ax = it.l.a, bx = it.l.b, vx = bx[0] - ax[0], vy = bx[1] - ax[1], L2 = vx * vx + vy * vy;
  const t = Math.max(0, Math.min(1, ((pu[0] - ax[0]) * vx + (pu[1] - ax[1]) * vy) / (L2 || 1)));
  const d = Math.hypot(pu[0] - ax[0] - t * vx, pu[1] - ax[1] - t * vy);
  if (d <= 6) {
    if (q.tries === 0) q.score++;
    selectSrc(it.l.src);
    toast('Đúng! Đó là cạnh tạo ra nét đứt này.', 'ok');
    q.msg = {k: 'ok', t: 'Đúng rồi.'};
    setTimeout(() => {
      if (S.quiz !== q) return;
      q.i++; q.tries = 0; q.msg = null;
      if (q.i >= q.list.length) { q.done = true; sheet.clearClass('ask'); }
      showQuiz(); renderGuide();
    }, 1400);
  } else {
    q.tries++;
    q.msg = {k: 'bad', t: q.tries >= 2 ? 'Chưa đúng. Gợi ý: cạnh đó nằm phía sau phần vật đang che nó khi nhìn theo hướng chiếu.' : 'Chưa đúng, thử lại.'};
    toast('Chưa đúng, thử chỗ khác', 'bad');
    if (q.tries >= 3) scene.highlight3([it.l.p3]);
  }
  renderGuide();
}

// ---------------------------------------------------------------- xưởng khối
function analysisNow() { return analyze([...S.cells]); }
function refreshBuild(opts = {}) {
  const A = analysisNow();
  scene.setVoxels(A, {plateOn: true, ghostTarget: opts.ghostTarget || null});
  scene.setDrawings(A.lines);
  if (A.bb) scene.setBeamBox(A.bb);
  const pts = {front: [], top: [], side: []};
  if (A.edges3.length) {
    const seen = new Map();
    for (const [a, b] of A.edges3) for (const p of [a, b]) { const k = p.join(','); if (!seen.has(k)) seen.set(k, p); }
    const arr = [...seen.values()], st = Math.max(1, Math.floor(arr.length / 10));
    for (const v of VK) pts[v] = arr.filter((_, i) => i % st === 0).slice(0, 10);
  }
  scene.setRayPoints(pts);
  return A;
}
function sheetBuild(A) {
  sheet.set({views: A.lines, bb: A.bb, name: 'Vật ghép từ khối', material: 'Gỗ', dims: S.dims, guides: S.guides, hidden: S.hidden, interactive: false, reveal: S.reveal, axoInset: currentAxo()});
}
function loadSample(cells, push = true) {
  if (push) S.undo.push([...S.cells]);
  S.cells = new Set(cells.map((c) => ckey(...c)));
}
function editCell(cell, add) {
  const k = ckey(...cell);
  if (add === S.cells.has(k)) return;
  S.undo.push([...S.cells]); if (S.undo.length > 60) S.undo.shift();
  if (add) S.cells.add(k); else S.cells.delete(k);
  afterEdit();
}
function afterEdit() {
  const st = STEPS[S.step];
  if (st.id === 'xuong' || st.id === 'taode') { sheetBuild(refreshBuild()); renderGuide(); }
  else if (st.id === 'thuthach' && S.chs && S.chs.c.type === 'build') { refreshBuild({ghostTarget: S.chs.hint >= 2 ? S.chs.A.cells : null}); S.chs.fb = null; S.chs.tutor = null; scene.setTutor(null); scene.highlight3(null); sheetChallenge(); renderGuide(); }
}
const inGrid = (c) => c.every((x) => x >= 0 && x < N);
function buildTarget(hit, remove) {
  if (!hit) return null;
  if (hit.part === 'vox') {
    if (remove) return {cell: hit.cell, add: false};
    const n = hit.normal.map((x) => Math.round(x));
    const c = [hit.cell[0] + n[0], hit.cell[1] + n[1], hit.cell[2] + n[2]];
    return inGrid(c) && !S.cells.has(ckey(...c)) ? {cell: c, add: true} : null;
  }
  if (hit.part === 'plate' && !remove) {
    const c = [Math.floor(hit.point[0] / UNIT + N / 2), 0, Math.floor(hit.point[2] / UNIT + N / 2)];
    return inGrid(c) && !S.cells.has(ckey(...c)) ? {cell: c, add: true} : null;
  }
  return null;
}
const building = () => STEPS[S.step].id === 'xuong' || STEPS[S.step].id === 'taode' || (STEPS[S.step].id === 'thuthach' && S.chs && S.chs.c.type === 'build');

// ---------------------------------------------------------------- xưởng gia công phôi thép, thẩm định kích thước TCVN, cắt lớp in 3D & đấu trường QR
const MACH_OPS_CATALOG = [
  {uid: 'stepL', label: 'Phay bậc trái 30×28', match: (o) => o.k === 'stepL', make: () => ({k: 'stepL', w: 30, h: 28}), conflict: 'chamferL'},
  {uid: 'stepR', label: 'Phay bậc phải 26×24', match: (o) => o.k === 'stepR', make: () => ({k: 'stepR', w: 26, h: 24}), conflict: 'chamferR'},
  {uid: 'slotTop', label: 'Rãnh U đỉnh 36×22', match: (o) => o.k === 'slotTop', make: () => ({k: 'slotTop', w: 36, h: 22})},
  {uid: 'slotBot', label: 'Rãnh thoát đáy 40×12', match: (o) => o.k === 'slotBot', make: () => ({k: 'slotBot', w: 40, h: 12})},
  {uid: 'chamferL', label: 'Vát trái C14×45°', match: (o) => o.k === 'chamferL', make: () => ({k: 'chamferL', c: 14}), conflict: 'stepL'},
  {uid: 'chamferR', label: 'Vát phải C18×45°', match: (o) => o.k === 'chamferR', make: () => ({k: 'chamferR', c: 18}), conflict: 'stepR'},
  {uid: 'drillZ', label: 'Khoan ngang Ø22', match: (o) => o.k === 'drillZ', make: () => ({k: 'drillZ', x: 16, y: 8, d: 22})},
  {uid: 'blindY', label: 'Lỗ tịt đứng Ø16 sâu 24', match: (o) => o.k === 'drillY' && o.blind > 0, make: () => ({k: 'drillY', x: -35, z: 0, d: 16, blind: 24})},
  {uid: 'thruY', label: 'Lỗ xuyên đứng Ø14', match: (o) => o.k === 'drillY' && !o.blind && o.x > 0, make: () => ({k: 'drillY', x: 34, z: 0, d: 14, blind: 0})},
];
function hasMachOp(uid) {
  const it = MACH_OPS_CATALOG.find((x) => x.uid === uid);
  return it ? S.mach.ops.some(it.match) : false;
}
function toggleMachOp(uid) {
  const it = MACH_OPS_CATALOG.find((x) => x.uid === uid);
  if (!it) return;
  S.mach.presetId = '';
  const idx = S.mach.ops.findIndex(it.match);
  if (idx >= 0) S.mach.ops.splice(idx, 1);
  else {
    if (it.conflict) {
      const cf = MACH_OPS_CATALOG.find((x) => x.uid === it.conflict);
      if (cf) S.mach.ops = S.mach.ops.filter((o) => !cf.match(o));
    }
    S.mach.ops.push(it.make());
  }
  refreshMachining();
}
function loadMachPreset(id) {
  const jb = PRESET_JOBS.find((x) => x.id === id) || PRESET_JOBS[0];
  S.mach.presetId = jb.id;
  S.mach.stock = {...jb.stock};
  S.mach.ops = jb.ops.map((o) => ({...o}));
  refreshMachining();
}
function refreshMachining() {
  const solid = buildMachinedSolid(S.mach.stock, S.mach.ops);
  S.mach.prep = prepare(solid);
  scene.setMachined(S.mach.stock, S.mach.ops, S.mach.prep, S.R);
  const V = projectAll(S.mach.prep, S.R);
  S.views = {front: V.front, top: V.top, side: V.side};
  S.bb = V.bbox;
  scene.setDrawings(S.views);
  scene.setBeamBox(S.bb);
  scene.setRayPoints({front: [], top: [], side: []});
  sheetMachined();
}
function sheetMachined() {
  sheet.set({
    views: S.views, bb: S.bb,
    name: `Phôi gia công (${S.mach.ops.length} nguyên công)`,
    material: 'Thép C45',
    dims: S.dims, guides: S.guides, hidden: S.hidden, interactive: true,
    reveal: S.reveal, axoInset: currentAxo(),
  });
}

function refreshDimCheck() {
  if (S.cadId !== DIM_CHALLENGE.modelId || !S.views || scene.mode !== 'cad') {
    S.cadId = DIM_CHALLENGE.modelId;
    S.R = I3;
    scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R);
    computeCAD();
  }
  const au = S.dimCh.audit;
  const badIds = au ? au.issues.map((x) => x.id).filter(Boolean) : [];
  const goodIds = au ? au.goodIds : [];
  sheet.set({
    views: S.views, bb: S.bb,
    name: DIM_CHALLENGE.name, material: 'Thép C45',
    dims: false, guides: false, hidden: true, interactive: false,
    reveal: {front: 1, top: 1, side: 1},
    dimChallenge: {
      slots: DIM_CHALLENGE.slots,
      selectedIds: S.dimCh.selectedIds,
      variantOf: S.dimCh.variantOf,
      badIds, goodIds,
    },
  });
}
function toggleDimSlot(dimId) {
  if (STEPS[S.step].id !== 'kichthuoc') return;
  const slot = DIM_CHALLENGE.slots.find((s) => s.id === dimId);
  if (!slot) return;
  S.dimCh.audit = null;
  const idx = S.dimCh.selectedIds.indexOf(dimId);
  if (slot.kind === 'dia') {
    if (idx < 0) {
      S.dimCh.selectedIds.push(dimId);
      S.dimCh.variantOf[dimId] = slot.variants[0];
    } else {
      const cur = S.dimCh.variantOf[dimId] || slot.variants[0];
      const vi = slot.variants.indexOf(cur);
      if (vi + 1 < slot.variants.length) S.dimCh.variantOf[dimId] = slot.variants[vi + 1];
      else S.dimCh.selectedIds.splice(idx, 1);
    }
  } else if (idx >= 0) S.dimCh.selectedIds.splice(idx, 1);
  else S.dimCh.selectedIds.push(dimId);
  refreshDimCheck();
  renderGuide();
}
function runDimAudit() {
  const au = auditDimensions(S.dimCh.selectedIds, S.dimCh.variantOf);
  S.dimCh.audit = au;
  refreshDimCheck();
  renderGuide();
  toast(au.ok ? 'Chuẩn TCVN 100%!' : `Phát hiện ${au.issues.length} điểm sai/thiếu theo TCVN`, au.ok ? 'ok' : 'bad');
}
function loadDimPreset(mode) {
  if (mode === 'broken') {
    S.dimCh.selectedIds = [...DIM_CHALLENGE.brokenPreset.on];
    S.dimCh.variantOf = {...DIM_CHALLENGE.brokenPreset.variantOf};
    S.dimCh.audit = null;
    refreshDimCheck();
  } else if (mode === 'empty') {
    S.dimCh.selectedIds = [];
    S.dimCh.variantOf = {};
    S.dimCh.audit = null;
    refreshDimCheck();
  } else if (mode === 'clean') {
    S.dimCh.selectedIds = DIM_CHALLENGE.slots.filter((s) => s.good).map((s) => s.id);
    S.dimCh.variantOf = {vdia_t: 'Ø20', hdia_s: 'Ø18'};
    runDimAudit();
  }
}

let lastSliceLayer = -1;
function rebuildSlicer() {
  let prep;
  if (S.slicer.source === 'mach') {
    if (!S.mach.prep) {
      const solid = buildMachinedSolid(S.mach.stock, S.mach.ops);
      S.mach.prep = prepare(solid);
    }
    prep = S.mach.prep;
    scene.setMachined(S.mach.stock, S.mach.ops, prep, S.R);
    const V = projectAll(prep, S.R);
    S.views = {front: V.front, top: V.top, side: V.side};
    S.bb = V.bbox;
    scene.setDrawings(S.views);
    scene.setBeamBox(S.bb);
  } else {
    prep = prepOf(S.cadId);
    scene.setCAD(CAD_BY_ID[S.cadId], prep, S.R);
    computeCAD();
  }
  S.slicer.data = sliceObjectZ({prep, R: S.R, bbox: S.bb, layerCount: 20});
  lastSliceLayer = -1;
  refreshSlicerVisuals(true);
}
function refreshSlicerVisuals(forceSheet = false) {
  if (!S.slicer.data) return;
  const st3d = samplePrintState(S.slicer.data, S.slicer.progress);
  scene.setPrint3D(st3d);
  if (forceSheet || st3d.layerIdx !== lastSliceLayer) {
    lastSliceLayer = st3d.layerIdx;
    const nm = S.slicer.source === 'mach' ? 'Phôi gia công' : CAD_BY_ID[S.cadId].name;
    sheet.set({
      views: S.slicer.showSheet ? {front: [], top: [], side: []} : S.views,
      bb: S.bb,
      name: `${nm} · Z-Slicer (${S.slicer.data.layerCount} lớp)`,
      material: 'Nhựa PLA (In 3D)',
      dims: !S.slicer.showSheet, guides: false, hidden: true, interactive: false,
      reveal: {front: 1, top: 1, side: 1},
      sliceSheet: S.slicer.showSheet ? {layers: S.slicer.data.layers, bbox: S.bb, activeIdx: st3d.layerIdx} : null,
    });
  }
}

async function handleImageVectorize(dataUrl) {
  S.recon.bgImage = dataUrl;
  if (STEPS[S.step].id !== 'suyluan') enter(stepIdx('suyluan'));
  try {
    const vec = await autoVectorizeImageUrl(dataUrl, S.recon.gridSize || 4);
    S.recon.vecMsg = vec.msg;
    if (vec.ok) sheet.setMultiDrawing(vec.multi);
    runReconstruct(false);
    toast(vec.ok ? `Đã tự bắt ${vec.total} nét & dựng khối 3D!` : vec.msg, vec.ok ? 'ok' : '');
  } catch (err) {
    S.recon.vecMsg = 'Đã đặt ảnh nền mờ để đồ lại bằng tay.';
    runReconstruct(false);
  }
}
function makeDemoShadedDrawingDataUrl(sampleId = 'ham') {
  const sample = SAMPLES.find((s) => s.id === sampleId) || SAMPLES[3];
  const A = analyze(sample.cells);
  const cv = document.createElement('canvas');
  cv.width = 560; cv.height = 420;
  const g = cv.getContext('2d');
  // Nền giấy chụp có bóng râm chéo góc (kiểm chứng lọc ngưỡng thích nghi Bradley–Roth)
  const grad = g.createLinearGradient(0, 0, 560, 420);
  grad.addColorStop(0, '#fcfbf7');
  grad.addColorStop(0.55, '#ebe7dd');
  grad.addColorStop(1, '#c9c3b5');
  g.fillStyle = grad;
  g.fillRect(0, 0, 560, 420);
  const cell = 48;
  const spanY = A.gmax[1] - A.gmin[1] + 1;
  const drawV = (segs, x0, y0, flipV) => {
    for (const s of segs) {
      g.save();
      g.strokeStyle = s.t === 'h' ? '#27272a' : '#09090b';
      g.lineWidth = s.t === 'h' ? 2.6 : 3.4;
      g.lineCap = 'butt';
      if (s.t === 'h') g.setLineDash([8, 7]);
      const py0 = flipV ? y0 + (spanY - s.v0) * cell : y0 + s.v0 * cell;
      const py1 = flipV ? y0 + (spanY - s.v1) * cell : y0 + s.v1 * cell;
      g.beginPath();
      g.moveTo(x0 + s.u0 * cell, py0);
      g.lineTo(x0 + s.u1 * cell, py1);
      g.stroke();
      g.restore();
    }
  };
  drawV(mergeUnits(A.norm.front), 56, 40, true);
  drawV(mergeUnits(A.norm.top),   56, 212, false);
  drawV(mergeUnits(A.norm.side),  292, 40, true);
  return cv.toDataURL('image/png');
}

function ensureArenaHost(reset = false) {
  if (reset && S.arena.host) { S.arena.host.close(); S.arena.host = null; }
  if (!S.arena.host) {
    S.arena.host = createArenaHost((snap) => {
      S.arena.state = snap;
      if (STEPS[S.step]?.id === 'dautruong') renderGuide();
    });
    S.arena.state = S.arena.host.state;
  }
}
function startArenaPlayer(code, studentName) {
  if (S.arena.player) S.arena.player.close();
  S.arena.roomCode = code.trim().toUpperCase();
  if (studentName) S.arena.studentName = studentName;
  const pl = connectArenaPlayer(S.arena.roomCode, S.arena.studentName, () => {
    if (STEPS[S.step]?.id === 'thuthach') renderGuide();
  });
  S.arena.player = pl;
  // Xáo trộn thứ tự 5 câu theo mã định danh học sinh (chống nhìn bài bạn bên cạnh)
  const pack = ARENA_PACK.slice();
  let seed = [...pl.playerId].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
  for (let i = pack.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [pack[i], pack[j]] = [pack[j], pack[i]];
  }
  S.arena.pack = pack;
  S.arena.idx = 0;
  S.arena.score = 0;
  S.arena.answered = {};
  const firstIdx = CHALLENGES.findIndex((x) => x.id === pack[0]);
  S.ch = firstIdx >= 0 ? firstIdx : 0;
  enter(stepIdx('thuthach'));
  toast(`Đã vào Đấu trường phòng ${S.arena.roomCode}!`, 'ok');
}
function reportArenaProgress(wrongCid = null) {
  if (!S.arena.player) return;
  const pack = S.arena.pack.length ? S.arena.pack : ARENA_PACK;
  const done = pack.filter((cid) => S.arena.answered[cid]).length;
  S.arena.score = done;
  S.arena.player.report({score: S.arena.score, done, wrongCid});
}

// ---------------------------------------------------------------- nhập 3D (.stl/.obj/.glb), suy luận 2D→3D, dao cắt ảo & tạo đề
function refreshImport3D() {
  if (S.custom3D) {
    const cm = S.custom3D;
    scene.setCustomMesh(cm.geometry, cm.prep, S.R);
    const V = meshProjectAll(cm.prep, S.R);
    S.views = {front: V.front, top: V.top, side: V.side};
    S.bb = V.bbox;
    scene.setDrawings(S.views);
    scene.setBeamBox(S.bb);
    scene.setRayPoints({front: [], top: [], side: []});
    sheet.set({views: S.views, bb: S.bb, name: `${cm.name} (${cm.ext})`, material: 'Nhập 3D', dims: S.dims, guides: S.guides, hidden: S.hidden, interactive: false, reveal: S.reveal});
  } else {
    scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R);
    computeCAD();
    sheetCAD();
  }
}
async function handleFile3D(file) {
  try {
    toast('Đang đọc và hàn lưới 3D…');
    const loaded = await loadMeshFile(file);
    S.custom3D = loaded;
    S.R = I3;
    if (STEPS[S.step].id !== 'nhap3d') enter(STEPS.findIndex((s) => s.id === 'nhap3d'));
    else { refreshImport3D(); renderGuide(); }
    toast(`Đã nhập ${loaded.name}.${loaded.ext} (${loaded.tris} tam giác)`, 'ok');
  } catch (err) {
    toast(err.message || 'Không đọc được file 3D', 'bad');
  }
}
function openQRModal(mode = 'auto') {
  const st = STEPS[S.step];
  const base = location.href.split('?')[0];
  const isArena = mode === 'arena' || (mode === 'auto' && st.id === 'dautruong');
  let url = '', heading = '📱 Quét mã QR mở đề 3D';
  if (isArena) {
    ensureArenaHost();
    url = `${base}?phong=${S.arena.state.code}`;
    heading = `🏆 Quét mã QR vào Đấu trường · Phòng ${S.arena.state.code}`;
  } else {
    let cells = [...S.cells].map(parseKey);
    if (!cells.length) cells = (st.id === 'thuthach' && S.chs ? S.chs.c.cells : SAMPLES[3].cells);
    const code = encodeCells(cells, {t: S.teach.type, m: S.teach.miss});
    url = `${base}?de=${code}`;
  }
  const qr = makeQRSvg(url, 56);
  const isLocal = /127\.0\.0\.1|localhost/.test(base);
  const modal = $('qrModal');
  modal.dataset.url = url;
  $('qrCard').innerHTML = `<h3>${esc(heading)}</h3>`
    + `<p>${isLocal ? 'Lưu ý: để điện thoại cùng Wi-Fi quét được, hãy mở trang bằng IP mạng nội bộ (vd: <b>http://192.168.0.109:8765/cong-nghe/hinh-chieu-vuong-goc/</b>).' : 'Học sinh dùng camera điện thoại quét mã dưới đây để vào trực tiếp.'}</p>`
    + `<div class="qr-big">${qr || '<em>URL quá dài (hãy dùng domain ngắn khi đăng web)</em>'}</div>`
    + `<div class="qr-url">${esc(url)}</div>`
    + `<div class="cv-acts" style="justify-content:center">${btn('copyQR', '📋 Chép đường dẫn')}${btn('closeQR', 'Đóng', 'pri')}</div>`;
  modal.classList.add('on');
}
$('qrModal').addEventListener('click', (e) => { if (e.target === $('qrModal')) $('qrModal').classList.remove('on'); });
function downloadCurrentSTL() {
  const buf = exportBinarySTL(scene.obj);
  const blob = new Blob([buf], {type: 'application/octet-stream'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(S.custom3D?.name || S.cadId || 'vat-the')}.stl`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Đã xuất file .stl (có thể mở trong phần mềm CAD hoặc máy in 3D)', 'ok');
}

function unitMapToSegs(m) {
  return mergeUnits(m);
}
function loadReconPreset(kind) {
  const gs = 4;
  S.recon.gridSize = gs;
  if (kind === 'chu-l' || kind === 'ham') {
    const sample = SAMPLES.find((s) => s.id === kind) || SAMPLES[1];
    // dịch về góc (0,0,0) để vừa lưới 4×4
    const A = analyze(sample.cells);
    sheet.setMultiDrawing({front: unitMapToSegs(A.norm.front), top: unitMapToSegs(A.norm.top), side: unitMapToSegs(A.norm.side)});
  } else if (kind === 'ambig') {
    // Khối 5 ô chỉ cho Đứng + Bằng, bỏ trống Cạnh → có 2 vật thể 3D khác nhau cùng khớp cả nét thấy lẫn nét đứt!
    const lA = analyze([[0, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [1, 1, 0]]);
    sheet.setMultiDrawing({front: unitMapToSegs(lA.norm.front), top: unitMapToSegs(lA.norm.top), side: []});
  } else if (kind === 'conflict') {
    // Đứng rộng 3 ô nhưng Bằng chỉ rộng 2 ô → mâu thuẫn gióng chiều dài L!
    const a3 = analyze([[0, 0, 0], [1, 0, 0], [2, 0, 0]]);
    const a2 = analyze([[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]]);
    sheet.setMultiDrawing({front: unitMapToSegs(a3.norm.front), top: unitMapToSegs(a2.norm.top), side: []});
  }
  runReconstruct(false);
}
function runReconstruct(fromDraw = true) {
  const gs = S.recon.gridSize || 4;
  const md = sheet.multiDrawing;
  const uViews = {front: toUnits(md.front || []), top: toUnits(md.top || []), side: toUnits(md.side || [])};
  const res = reconstructFromViews(uViews, {gridSize: gs, maxSolutions: 6});
  S.recon.res = res;
  S.recon.solIdx = 0;
  applyReconSolution();
  if (!fromDraw) {
    const span = gs * UNIT;
    const bb = {min: [-span / 2, -span / 2, -span / 2], max: [span / 2, span / 2, span / 2]};
    sheet.set({
      views: {front: [], top: [], side: []}, bb,
      name: 'Suy luận từ bản vẽ → 3D', material: 'Tự suy luận',
      dims: false, guides: true, hidden: true, interactive: false,
      multiGrid: {size: gs}, bgImage: S.recon.bgImage,
      reveal: {front: 1, top: 1, side: 1},
    });
  }
  renderGuide();
}
function applyReconSolution() {
  const res = S.recon.res;
  const cells = res?.solutions?.[S.recon.solIdx] || res?.hull || [];
  const A = analyze(cells);
  scene.setVoxels(A, {plateOn: true});
  scene.setDrawings(A.lines);
  if (A.bb) scene.setBeamBox(A.bb);
  scene.setRayPoints({front: [], top: [], side: []});
}

function refreshSection() {
  const prep = prepOf(S.cadId);
  const def = CUT_DEF[S.cut.plane];
  const ax = def.axis;
  S.cut.pos = Math.max(S.bb.min[ax] + 2, Math.min(S.bb.max[ax] - 2, S.cut.pos));
  const res = computeSectionResult({
    prep, R: S.R, baseViews: S.views, bbox: S.bb,
    planeKey: S.cut.plane, pos: S.cut.pos, mode: S.cut.mode,
  });
  scene.setSection3D({planeKey: S.cut.plane, pos: S.cut.pos, hatch3D: res.hatch3D, contour3D: res.contour3D});
  scene.setDrawings(res.views);
  const m = CAD_BY_ID[S.cadId];
  sheet.set({
    views: res.views, hatch: res.hatch, cutMark: res.cutMark,
    viewLabels: {[S.cut.plane]: `${def.code}–${def.code} · ${res.title}`},
    bb: S.bb, name: `${m.name} (${res.title})`, material: 'Thép (gạch 45°)',
    dims: S.dims, guides: S.guides, hidden: true, interactive: false, reveal: S.reveal,
  });
}

// ---------------------------------------------------------------- thử thách
function seedPick(arr, seed) { return arr.length ? arr[seed % arr.length] : null; }
function openChallenge(idx) {
  S.ch = Math.max(0, Math.min(CHALLENGES.length - 1, idx));
  const c = CHALLENGES[S.ch], A = analyze(c.cells);
  S.chs = {c, A, hint: 0, checks: 0, fb: null, solved: false, err: null, picked: null, tutor: null, tutorMiss: false};
  scene.setTutor(null); scene.highlight3(null);
  sheet.clearDrawing(); sheet.setTool('v');
  if (c.type === 'build') {
    S.cells = new Set(); S.undo = [];
    refreshBuild(); // hình chiếu bài làm của em hiện ngay trên ba mặt phẳng
    S.rays = false;
    scene.setView('build');
  } else {
    scene.setVoxels(A, {plateOn: false});
    const v = {...A.lines};
    if (c.type === 'draw') v[c.miss] = [];
    if (c.type === 'error') {
      // một nét bị đổi loại: ưu tiên nét khuất đổi thành nét thấy; nếu không có, một nét thấy bên trong đổi thành nét khuất
      const cand = [];
      for (const vk of VK) A.lines[vk].forEach((l, i) => {
        const bb = A.bb, U = {front: [0, 1], top: [0, 2], side: [2, 1]}[vk];
        const onEdge = (l.a[0] === l.b[0] && (Math.abs(l.a[0] - bb.min[U[0]]) < 0.1 || Math.abs(l.a[0] - bb.max[U[0]]) < 0.1))
          || (l.a[1] === l.b[1] && (Math.abs(l.a[1] - bb.min[U[1]]) < 0.1 || Math.abs(l.a[1] - bb.max[U[1]]) < 0.1));
        if (l.t === 'h' || !onEdge) cand.push({vk, i, pr: l.t === 'h' ? 0 : 1});
      });
      const pr0 = cand.filter((x) => x.pr === 0), pick = seedPick(pr0.length ? pr0 : cand, c.seed);
      const lines = {front: A.lines.front.slice(), top: A.lines.top.slice(), side: A.lines.side.slice()};
      if (pick) { const l = lines[pick.vk][pick.i]; lines[pick.vk][pick.i] = {...l, t: l.t === 'h' ? 'v' : 'h'}; S.chs.err = {v: pick.vk, i: pick.i, from: l.t}; }
      S.chs.lines = lines;
      v.front = lines.front; v.top = lines.top; v.side = lines.side;
    }
    scene.setDrawings(v);
    scene.setBeamBox(A.bb);
    scene.setRayPoints({front: [], top: [], side: []});
    scene.setView('hero');
  }
  sheetChallenge();
}
function sheetChallenge() {
  const s = S.chs, c = s.c, A = s.A;
  const base = {bb: A.bb, name: `Thử thách ${S.ch + 1} · ${c.name}`, material: 'Gỗ', hidden: true, reveal: {front: 1, top: 1, side: 1}, feedback: s.fb};
  if (c.type === 'draw') {
    const A2 = s.A, span = (a) => A2.gmax[a] - A2.gmin[a] + 1;
    const gs = {front: [span(0), span(1)], top: [span(0), span(2)], side: [span(2), span(1)]}[c.miss];
    sheet.set({...base, views: A.lines, hide: {[c.miss]: true}, grid: c.miss, gridSize: gs, dims: false, guides: true, interactive: false});
  }
  else if (c.type === 'build') sheet.set({...base, views: A.lines, dims: S.dims, guides: S.guides, interactive: false});
  else sheet.set({...base, views: s.lines, dims: S.dims, guides: S.guides, interactive: true});
}
function stars(s) { const n = s.hint >= 3 ? 1 : s.checks <= 1 && s.hint === 0 ? 3 : s.checks <= 3 && s.hint <= 1 ? 2 : 1; return s.tutorMiss ? Math.min(2, n) : n; }
function solve(s) {
  if (s.solved) return;
  s.solved = true;
  const n = stars(s);
  S.prog[s.c.id] = Math.max(S.prog[s.c.id] || 0, n); saveProg();
  if (S.arena.player) { S.arena.answered[s.c.id] = true; reportArenaProgress(); }
  toast(`Chính xác! ${'★'.repeat(n)}${'☆'.repeat(3 - n)}`, 'ok');
  renderTabs();
}
function check() {
  const s = S.chs, c = s.c;
  s.checks++;
  if (c.type === 'draw') {
    const stu = toUnits(sheet.drawing), tgt = s.A.norm[c.miss];
    const r = compareUnits(stu, tgt);
    s.fb = {view: c.miss, right: r.right, bad: [...r.extra, ...r.wrongType], missing: s.hint >= 3 ? r.missing : []};
    s.res = r;
    s.tutor = r.ok ? null : tutorDraw(s, stu, r);
    if (r.ok) solve(s);
    else {
      reportArenaProgress(c.id);
      toast(`${r.right.length} đoạn đúng · ${r.extra.length + r.wrongType.length} đoạn sai · còn thiếu ${r.missing.length}`, 'bad');
    }
  } else if (c.type === 'build') {
    const B = analysisNow();
    if (!B.bb) { toast('Chưa có khối nào', 'bad'); s.checks--; return; }
    const ok = {};
    const cmp = {};
    for (const v of VK) {
      ok[v] = compareUnits(B.norm[v], s.A.norm[v]).ok;
      // nét bài làm, dời cho góc hộp bao trùng góc hộp bao của đề
      const d = [s.A.bb.min[0] - B.bb.min[0], s.A.bb.min[1] - B.bb.min[1], s.A.bb.min[2] - B.bb.min[2]];
      const U = {front: [0, 1], top: [0, 2], side: [2, 1]}[v];
      cmp[v] = B.lines[v].map((l) => ({t: l.t, a: [l.a[0] + d[U[0]], l.a[1] + d[U[1]]], b: [l.b[0] + d[U[0]], l.b[1] + d[U[1]]]}));
    }
    s.fb = {badge: ok, compare: cmp, viewOk: ok};
    s.res = ok;
    s.tutor = VK.every((v) => ok[v]) ? null : tutorBuild(s, B);
    if (VK.every((v) => ok[v])) solve(s);
    else {
      reportArenaProgress(c.id);
      toast(`Khớp ${VK.filter((v) => ok[v]).length}/3 hình chiếu. Nét đỏ là chỗ khác đề.`, 'bad');
    }
  }
  sheetChallenge(); renderGuide();
  if (s.tutor && s.tutor.items.length) selectTutor(0);
}

// ---------------------------------------------------------------- gia sư: giải thích từng lỗi bằng chính hình học của vật (khối che, tia nhìn)
const TU_COL = {nenDut: '#dc2626', nenLien: '#2563eb', thua: '#7c3aed', thieu: '#f97316'};
function tutorItem(kind, view, keys, A, t) {
  const mid = keys[Math.floor(keys.length / 2)], exp = explainUnit(A, view, mid);
  const n = exp.occ.length, d = DIRP[view];
  let label, text, occ = null, ray = null, edge = null;
  if (kind === 'nenDut') { label = 'Phải là nét đứt'; text = `Đoạn này phải là <b>nét đứt</b>: nhìn ${d}, cạnh tô cam nằm sau <b>${n} khối tô đỏ</b> nên bị che. Tia đỏ là tia nhìn bị chặn.`; occ = exp.occ; ray = exp.ray; edge = exp.edge; }
  else if (kind === 'nenLien') { label = 'Phải là nét liền'; text = `Đoạn này phải là <b>nét liền</b>: nhìn ${d}, tia xanh đi thẳng từ cạnh tô cam tới mắt, <b>không khối nào chắn</b>.`; ray = exp.ray; edge = exp.edge; }
  else if (kind === 'thua') {
    label = 'Thừa nét';
    text = exp.edges.length ? `Chỗ này có cạnh, nhưng loại nét chưa đúng.` : exp.cols[0] && exp.cols[1] ? `Thừa nét: nhìn ${d}, chỗ này là một <b>mặt phẳng liền</b> của vật. Không có cạnh nào nên không vẽ nét.` : exp.cols[0] || exp.cols[1] ? `Thừa nét: không có cạnh nào của vật chiếu vào đúng chỗ này.` : `Thừa nét: nhìn ${d}, chỗ này <b>nằm ngoài vật</b>.`;
  } else { label = t === 'h' ? 'Thiếu nét đứt' : 'Thiếu nét liền'; text = t === 'h' ? `Thiếu <b>nét đứt</b>: cạnh tô cam bị ${n} khối đỏ che khi nhìn ${d}, nhưng vẫn phải vẽ bằng nét đứt.` : `Thiếu <b>nét liền</b>: cạnh tô cam nhìn thấy được khi nhìn ${d}.`; occ = t === 'h' ? exp.occ : null; ray = exp.ray; edge = exp.edge; }
  return {kind, view, keys, label, text, occ, ray, edge};
}
function groupItems(kind, view, m, A) {
  return mergeUnits(m).map((sg) => tutorItem(kind, view, [...toUnits([sg]).keys()], A, sg.t));
}
function tutorDraw(s, stu, r) {
  const v = s.c.miss, A = s.A, wH = new Map(), wV = new Map(), ex = new Map(), mi = new Map();
  for (const k of r.wrongType) (stu.get(k) === 'v' ? wH : wV).set(k, 'v');
  for (const k of r.extra) ex.set(k, 'v');
  for (const k of r.missing) mi.set(k, A.norm[v].get(k));
  const items = [...groupItems('nenDut', v, wH, A), ...groupItems('nenLien', v, wV, A), ...groupItems('thua', v, ex, A)];
  const miss = groupItems('thieu', v, mi, A);
  return {items, miss, sel: -1, shownMiss: false};
}
function tutorBuild(s, B) {
  // so từng hình chiếu: nét thừa / sai loại giải thích bằng chính vật em dựng (B); nét thiếu chỉ vị trí trên đề
  const items = [];
  for (const v of VK) {
    const r = compareUnits(B.norm[v], s.A.norm[v]);
    if (r.ok) continue;
    const ex = new Map(), wt = new Map();
    for (const k of r.extra) ex.set(k, B.norm[v].get(k));
    for (const k of r.wrongType) wt.set(k, B.norm[v].get(k));
    for (const sg of mergeUnits(ex)) {
      const keys = [...toUnits([sg]).keys()], e = explainUnit(B, v, keys[Math.floor(keys.length / 2)]);
      items.push({kind: 'thua', view: v, keys, label: `Thừa nét · ${VIEW_NAME[v]}`, text: `Vật em dựng có cạnh tô cam này, nên ${VIEW_NAME[v]} của em có một nét mà đề không có.`, edge: e.edge, ray: null, occ: null});
    }
    for (const sg of mergeUnits(wt)) {
      const keys = [...toUnits([sg]).keys()], e = explainUnit(B, v, keys[Math.floor(keys.length / 2)]);
      const want = s.A.norm[v].get(keys[0]) === 'h' ? 'nét đứt' : 'nét liền';
      items.push({kind: sg.t === 'v' ? 'nenDut' : 'nenLien', view: v, keys, label: `Sai loại nét · ${VIEW_NAME[v]}`, text: `Đề vẽ chỗ này bằng <b>${want}</b>. ${sg.t === 'v' ? 'Ở vật của em, cạnh tô cam chưa bị khối nào che (tia xanh). Thêm khối đúng chỗ để che nó.' : `Ở vật của em, cạnh tô cam đang bị ${e.occ.length} khối đỏ che.`}`, edge: e.edge, ray: e.ray, occ: sg.t === 'h' ? e.occ : null});
    }
    if (r.missing.length) items.push({kind: 'thieu', view: v, keys: r.missing, label: `Thiếu nét · ${VIEW_NAME[v]}`, text: `${VIEW_NAME[v]} của đề có ${r.missing.length} đoạn nét (cam nhấp nháy) mà vật của em chưa tạo ra.`, edge: null, ray: null, occ: null});
  }
  return {items, miss: [], sel: -1, shownMiss: true};
}
function selectTutor(i) {
  const s = S.chs, T = s && s.tutor;
  if (!T) return;
  const list = T.shownMiss ? [...T.items, ...T.miss] : T.items;
  const it = list[i];
  if (!it) return;
  T.sel = i;
  sheet.setFeedback({...(s.fb || {}), focus: it.keys, focusView: it.view});
  scene.setTutor({occ: it.occ, ray: it.ray});
  scene.highlight3(it.edge ? [[it.edge.a3, it.edge.b3]] : null);
  renderGuide();
}
function showMissing() {
  const s = S.chs, T = s && s.tutor;
  if (!T || T.shownMiss || !T.miss.length) return;
  T.shownMiss = true; s.tutorMiss = true;
  selectTutor(T.items.length);
}
// đổi một nét đã gộp (toạ độ thế giới) thành khoá đoạn đơn vị đầu tiên (toạ độ chuẩn hoá)
function lineKey(A, v, l) {
  const U = {front: [0, 1], top: [0, 2], side: [2, 1]}[v];
  const g = (p) => [Math.round((p[0] - A.bb.min[U[0]]) / UNIT), Math.round((p[1] - A.bb.min[U[1]]) / UNIT)];
  const [a, b] = [g(l.a), g(l.b)];
  if (a[1] === b[1]) { const u = Math.min(a[0], b[0]); return `${u},${a[1]},${u + 1},${a[1]}`; }
  const w = Math.min(a[1], b[1]); return `${a[0]},${w},${a[0]},${w + 1}`;
}
function explainLine(v, i) {
  const s = S.chs, A = s.A, l = A.lines[v][i], key = lineKey(A, v, l);
  const it = tutorItem(l.t === 'h' ? 'nenDut' : 'nenLien', v, [key], A, l.t);
  s.tutor = {items: [it], miss: [], sel: -1, shownMiss: false};
  selectTutor(0);
}
function tapError(h) {
  const s = S.chs;
  if (s.solved) return;
  s.checks++;
  if (s.err && h.v === s.err.v && h.i === s.err.i) {
    sheet.flash(h.v, h.i, 'pick-ok');
    s.picked = 'ok';
    solve(s);
    explainLine(h.v, h.i);
  } else {
    sheet.flash(h.v, h.i, 'pick-bad');
    s.picked = 'bad';
    reportArenaProgress(s.c.id);
    toast('Nét này vẽ đúng rồi. Tìm nét khác.', 'bad');
    explainLine(h.v, h.i);
  }
  renderGuide();
}
function hint() {
  const s = S.chs, c = s.c;
  s.hint = Math.min(3, s.hint + 1);
  if (c.type === 'draw') {
    if (s.hint === 2) { scene.setView(c.miss); toast(`Camera đã quay về hướng chiếu ${DIR[c.miss]}`); }
    if (s.hint === 3) { const r = compareUnits(toUnits(sheet.drawing), s.A.norm[c.miss]); s.fb = {view: c.miss, right: r.right, bad: [...r.extra, ...r.wrongType], missing: r.missing}; sheetChallenge(); }
  } else if (c.type === 'build') {
    if (s.hint >= 2) refreshBuild({ghostTarget: s.A.cells});
  } else if (s.hint === 2) toast(`Nét sai nằm trên ${VIEW_NAME[s.err.v]}`);
  else if (s.hint === 3) sheet.flash(s.err.v, s.err.i, 'ask');
  renderGuide();
}
function challengeGuide() {
  const s = S.chs, c = s.c;
  const arenaBanner = S.arena.player
    ? `<div class="cv-abanner"><span>⚡ <b>Đấu trường Phòng ${esc(S.arena.roomCode)}</b> · Điểm <b>${S.arena.score}/${S.arena.pack.length}</b></span>`
      + `<label>Tên: <input id="arenaName" value="${esc(S.arena.studentName)}"></label>`
      + S.arena.pack.map((cid, idx) => `<button class="cv-tg ${c.id === cid ? 'on' : ''}" data-a="arenaGo:${idx}">Câu ${idx + 1}${S.arena.answered[cid] ? ' ✓' : ''}</button>`).join('')
      + `</div>`
    : '';
  const list = arenaBanner + `<div class="cv-chs">${CHALLENGES.map((x, i) => `<button class="cv-ch lv${x.lv} ${i === S.ch ? 'on' : ''}" data-ch="${i}" title="${esc(x.title)} · ${esc(x.name)}">${i + 1}<small>${S.prog[x.id] ? '★'.repeat(S.prog[x.id]) : ''}</small></button>`).join('')}</div>`;
  const lvN = ['', 'Dễ', 'Vừa', 'Khó'][c.lv];
  let b = '', acts = '', note = '';
  if (c.type === 'draw') {
    b = `Vật thể ở bên trái. Bản vẽ đã có hai hình chiếu. Hãy <b>vẽ ${VIEW_NAME[c.miss]}</b> trên lưới chấm xanh: kéo từ chấm này sang chấm khác để kẻ nét; chạm vào nét để xoá. Dùng đường gióng của hai hình chiếu kia để biết vị trí.`;
    acts = btn('pen:v', 'Nét liền', sheet.tool === 'v' ? 'on' : '') + btn('pen:h', 'Nét đứt', sheet.tool === 'h' ? 'on' : '') + btn('pen:erase', 'Tẩy', sheet.tool === 'erase' ? 'on' : '') + btn('drawClear', 'Xoá hết') + btn('check', 'Kiểm tra', 'pri');
  } else if (c.type === 'build') {
    b = 'Bản vẽ bên phải là đề bài. Hãy <b>ghép khối</b> trên bàn kính sao cho ba hình chiếu của em khớp đề. Hình chiếu của em hiện ngay trên ba mặt phẳng trong hộp.';
    acts = btn('tool:add', 'Thêm khối', S.tool === 'add' ? 'on' : '') + btn('tool:remove', 'Gỡ khối', S.tool === 'remove' ? 'on' : '') + btn('undo', 'Hoàn tác', '', S.undo.length ? '' : 'disabled') + btn('check', 'Kiểm tra', 'pri');
  } else {
    b = 'Bản vẽ của vật bên trái có <b>đúng một nét bị vẽ sai loại</b> (nét thấy thành nét đứt, hoặc ngược lại). Chạm vào nét sai đó.';
  }
  if (s.solved) {
    note = `<div class="cv-note ok"><span class="cv-stars">${'★'.repeat(S.prog[c.id] || 1)}${'☆'.repeat(3 - (S.prog[c.id] || 1))}</span> Chính xác!${c.type === 'error' && s.err ? ` Nét đó phải là <b>${s.err.from === 'h' ? 'nét đứt' : 'nét liền'}</b> vì cạnh ${s.err.from === 'h' ? 'bị phần vật phía trước che' : 'nhìn thấy trực tiếp'}.` : ''}</div>`;
    if (S.arena.player && S.arena.idx + 1 < S.arena.pack.length) acts = btn(`arenaGo:${S.arena.idx + 1}`, 'Câu tiếp trong Đấu trường →', 'pri') + btn('chRetry', 'Làm lại');
    else acts = (S.ch < CHALLENGES.length - 1 ? btn('chNext', 'Thử thách tiếp →', 'pri') : btn('chList', 'Xem tổng kết →', 'pri')) + btn('chRetry', 'Làm lại');
  } else if (s.res && c.type === 'draw') note = `<div class="cv-note bad">Xanh: đúng (${s.res.right.length}) · Đỏ: sai (${s.res.extra.length + rWrongCount(s.res)}) · Còn thiếu ${s.res.missing.length} đoạn${s.hint >= 3 ? ' (cam nhấp nháy)' : ''}.</div>`;
  else if (s.res && c.type === 'build') note = `<div class="cv-note bad">Khớp ${VK.filter((v) => s.res[v]).map((v) => VIEW_NAME[v]).join(', ') || 'chưa hình nào'}. Nét đỏ trên bản vẽ là hình chiếu của em ở chỗ còn khác đề.</div>`;
  else if (s.picked === 'bad') note = '<div class="cv-note bad">Nét vừa chạm vẽ đúng. Xét lại: nhìn theo hướng chiếu, cạnh đó có bị che không?</div>';
  if (s.hint && !s.solved) note += `<div class="cv-note hint">Gợi ý ${s.hint}/3: ${esc(c.hints[Math.min(s.hint, c.hints.length) - 1] || '')}${s.hint === 3 ? ' (đã hiện đáp án)' : ''}</div>`;
  if (s.tutor) {
    const T = s.tutor, list = T.shownMiss ? [...T.items, ...T.miss] : T.items;
    const cur = list[T.sel];
    const title = c.type === 'error' ? (s.picked === 'ok' ? 'Vì sao nét này sai?' : 'Vì sao nét này đúng?') : `Gia sư · ${list.length} điểm cần xem${!T.shownMiss && T.miss.length ? ` · còn ${T.miss.length} nét thiếu` : ''}`;
    note += `<div class="cv-tutor"><h4><i>?</i>${title}</h4>`
      + (list.length > 1 || (!T.shownMiss && T.miss.length) ? `<div class="cv-tus">${list.map((x, j) => `<button class="cv-tu ${j === T.sel ? 'on' : ''}" data-tu="${j}"><span class="dot" style="background:${TU_COL[x.kind]}"></span>${j + 1}. ${esc(x.label)}</button>`).join('')}${!T.shownMiss && T.miss.length ? `<button class="cv-tu" data-a="tuMiss"><span class="dot" style="background:${TU_COL.thieu}"></span>Chỉ chỗ thiếu (tối đa 2 sao)</button>` : ''}</div>` : '')
      + (cur ? `<div class="cv-tux">${cur.text}</div>` : '') + '</div>';
  }
  if (!s.solved) acts += btn('hint', `Gợi ý (${s.hint}/3)`, '', s.hint >= 3 ? 'disabled' : '');
  return {k: `Chặng 4 · Thử thách ${S.ch + 1}/12 · ${lvN}`, t: `${c.title}: ${c.name}`, b, acts, extra: list + note};
}
const rWrongCount = (res) => (res?.wrongType?.length || 0);

// ---------------------------------------------------------------- hành động
function act(a) {
  const [k, arg] = a.split(':');
  const st = STEPS[S.step];
  switch (k) {
    case 'next': enter(S.step + 1); return;
    case 'prev': enter(S.step - 1); return;
    case 'shine': shine(arg); break;
    case 'unfold': S.unfoldGoal = S.unfoldGoal > 45 ? 0 : 90; if (S.unfoldGoal === 90) scene.setView('flat'); else scene.setView(building() ? 'build' : 'hero'); setCoach(null); break;
    case 'view': scene.setView(arg); break;
    case 'xray': S.xray = S.xray > 0.3 ? 0 : 0.6; break;
    case 'rays': S.rays = !S.rays; break;
    case 'rotY':
      S.R = mat3mul(ROT_Y, S.R);
      if (st.id === 'nhap3d') refreshImport3D();
      else if (st.id === 'phoi') refreshMachining();
      else if (st.id === 'in3d') rebuildSlicer();
      else { scene.setOrientation(S.R); computeCAD(); if (st.id === 'daocat') refreshSection(); else sheetCAD(); }
      break;
    case 'rotX':
      S.R = mat3mul(ROT_X, S.R);
      if (st.id === 'nhap3d') refreshImport3D();
      else if (st.id === 'phoi') refreshMachining();
      else if (st.id === 'in3d') rebuildSlicer();
      else { scene.setOrientation(S.R); computeCAD(); if (st.id === 'daocat') refreshSection(); else sheetCAD(); }
      break;
    case 'bestR': if (bestCache[S.cadId]) { S.R = bestCache[S.cadId].R; scene.setOrientation(S.R); computeCAD(); sheetCAD(); } break;
    case 'machOp': toggleMachOp(arg); break;
    case 'machPre': loadMachPreset(arg); break;
    case 'machToSlice': S.slicer.source = 'mach'; enter(stepIdx('in3d')); return;
    case 'dimAudit': runDimAudit(); return;
    case 'dimBroken': loadDimPreset('broken'); break;
    case 'dimEmpty': loadDimPreset('empty'); break;
    case 'dimClean': loadDimPreset('clean'); return;
    case 'axoM':
      S.axoMode = arg;
      if (st.id === 'xuong' || st.id === 'taode') sheetBuild(analysisNow());
      else if (st.id === 'phoi') sheetMachined();
      else sheetCAD();
      renderPaperHead();
      break;
    case 'axoHid': S.axoHidden = !S.axoHidden; sheetCAD(); break;
    case 'axoQ': S.axoQuizAns = arg; break;
    case 'open3d': $('in3d').click(); return;
    case 'demoStl': {
      const buf = exportBinarySTL(scene.obj);
      handleFile3D({name: `${S.cadId}_xuat_thu.stl`, arrayBuffer: async () => buf});
      return;
    }
    case 'exportStl': downloadCurrentSTL(); return;
    case 'openImg': $('inImg').click(); return;
    case 'demoScanImg': handleImageVectorize(makeDemoShadedDrawingDataUrl('ham')); return;
    case 'clearImg': S.recon.bgImage = null; S.recon.vecMsg = ''; runReconstruct(false); return;
    case 'reconClear': sheet.clearMultiDrawing(); S.recon.vecMsg = ''; runReconstruct(false); return;
    case 'reconPre': S.recon.vecMsg = ''; loadReconPreset(arg); return;
    case 'reconSol': S.recon.solIdx = +arg; applyReconSolution(); break;
    case 'cutP': S.cut.plane = arg; S.cut.pos = 0; refreshSection(); break;
    case 'cutM': S.cut.mode = arg; refreshSection(); break;
    case 'slicePlay':
      if (!S.slicer.playing && S.slicer.progress >= 0.99) S.slicer.progress = 0.04;
      S.slicer.playing = !S.slicer.playing;
      break;
    case 'sliceSheetTg': S.slicer.showSheet = !S.slicer.showSheet; refreshSlicerVisuals(true); break;
    case 'sliceSrc': S.slicer.source = arg; rebuildSlicer(); break;
    case 'tType': { const [, tp, ms] = a.split(':'); S.teach.type = tp; S.teach.miss = ms; break; }
    case 'tryCustomDe': {
      const cells = [...S.cells].map(parseKey);
      if (!cells.length) { toast('Chưa có khối nào trong đề', 'bad'); return; }
      const VN = VIEW_NAME;
      CHALLENGES[0] = {...CHALLENGES[0], name: S.teach.title.slice(0, 24) || 'Đề giáo viên', type: S.teach.type, miss: S.teach.miss, title: S.teach.type === 'draw' ? `Vẽ ${VN[S.teach.miss]}` : 'Dựng lại vật thể', cells};
      S.ch = 0; enter(stepIdx('thuthach'));
      toast('Đã nạp đề vào Thử thách số 1 để giải thử!', 'ok');
      return;
    }
    case 'printA4': {
      const cells = [...S.cells].map(parseKey);
      const ok = openPrintSheet({cells, title: S.teach.title, school: S.teach.school, cls: S.teach.cls, taskType: S.teach.type, missView: S.teach.miss});
      if (!ok) toast('Trình duyệt chặn cửa sổ bật lên — hãy cho phép mở tab mới để in A4', 'bad');
      return;
    }
    case 'arenaSim': ensureArenaHost(); S.arena.host.simulateStudents(); toast('Đã mô phỏng 5 học sinh nộp bài trực tiếp!', 'ok'); break;
    case 'showArenaQR': openQRModal('arena'); return;
    case 'arenaReset': ensureArenaHost(true); toast(`Đã tạo phòng mới ${S.arena.state.code}`, 'ok'); break;
    case 'arenaJoinSelf': ensureArenaHost(); startArenaPlayer(S.arena.state.code, 'Em thử bài'); return;
    case 'arenaGo': {
      const pIdx = +arg;
      S.arena.idx = pIdx;
      const cid = S.arena.pack[pIdx];
      const ci = CHALLENGES.findIndex((x) => x.id === cid);
      if (ci >= 0) openChallenge(ci);
      break;
    }
    case 'arenaFix': {
      const ci = CHALLENGES.findIndex((x) => x.id === arg);
      if (ci >= 0) {
        S.ch = ci;
        enter(stepIdx('thuthach'));
        // Tự động mở Gia sư chỉ chỗ khó của câu đó để giáo viên giảng trên máy chiếu!
        const s = S.chs;
        if (s.c.type === 'draw') { sheet.setDrawing([]); check(); showMissing(); }
        else if (s.c.type === 'error' && s.err) { explainLine(s.err.v, s.err.i); renderGuide(); }
        else if (s.c.type === 'build') { S.cells = new Set(s.c.cells.slice(1).map((x) => ckey(x[0], x[1], x[2]))); refreshBuild(); check(); }
        toast(`Đã mở Gia sư chữa câu "${s.c.name}"`, 'ok');
      }
      return;
    }
    case 'showQR': openQRModal(); return;
    case 'closeQR': $('qrModal').classList.remove('on'); return;
    case 'copyQR': navigator.clipboard?.writeText($('qrModal').dataset.url || '').then(() => toast('Đã chép đường dẫn!', 'ok')); return;
    case 'showHelp': openHelpModal(); return;
    case 'viewMenu': S.viewMenu = !S.viewMenu; renderPaperHead(); return;
    case 'layout': setLayout(arg); return;
    case 'sz':
      if (arg === 'in') sheet.zoomBy(1.4); else if (arg === 'out') sheet.zoomBy(1 / 1.4); else sheet.resetZoom();
      return;
    case 'z3':
      if (arg === 'in') scene.zoom(0.78);
      else if (arg === 'out') scene.zoom(1.28);
      else if (arg === 'fit') scene.setView(S.unfoldGoal > 45 ? 'flat' : (building() ? 'build' : 'hero'));
      else if (arg === 'pan') { S.pan3d = !S.pan3d; renderZoomCtl(); }
      return;
    case 'closeHelp': $('helpModal').classList.remove('on'); return;
    case 'goStep': $('helpModal').classList.remove('on'); enter(stepIdx(arg)); return;
    case 'toggleTips':
      S.tipsOn = !S.tipsOn;
      showHoverTip(null);
      renderTabs(); renderPins(); renderGuide();
      toast(S.tipsOn ? 'Đã bật chỉ dẫn & chú thích nổi' : 'Đã ẩn bớt nhãn gợi ý cho gọn màn hình');
      return;
    case 'toggleEco':
      S.lowSpec = !S.lowSpec;
      scene.setLowSpec(S.lowSpec);
      try { localStorage.setItem('cvg:lowspec', S.lowSpec ? '1' : '0'); } catch (e) {}
      renderTabs();
      if ($('helpModal').classList.contains('on')) openHelpModal();
      toast(S.lowSpec ? '⚡ Đã bật Chế độ Máy yếu (tắt bóng đổ nặng, siêu mượt)' : 'Đã khôi phục đồ hoạ chất lượng cao', 'ok');
      return;
    case 'quizNew': startQuiz(); break;
    case 'quizHint': if (S.quiz && !S.quiz.done) { const it = S.quiz.list[S.quiz.i]; scene.setView(it.v); toast(`Nhìn theo hướng chiếu ${DIR[it.v]}: nét đứt là cạnh nằm sau.`); } break;
    case 'tool': S.tool = arg; break;
    case 'undo': if (S.undo.length) { S.cells = new Set(S.undo.pop()); afterEdit(); } break;
    case 'clear': if (S.cells.size) { S.undo.push([...S.cells]); S.cells = new Set(); afterEdit(); } break;
    case 'sample': loadSample(SAMPLES.find((s) => s.id === arg).cells); afterEdit(); break;
    case 'pen': sheet.setTool(arg); break;
    case 'drawClear': sheet.clearDrawing(); S.chs.fb = null; sheet.setFeedback(null); break;
    case 'check': check(); return;
    case 'hint': hint(); return;
    case 'chNext': openChallenge(S.ch + 1); break;
    case 'chRetry': openChallenge(S.ch); break;
    case 'chList': enter(STEPS.length - 1); return;
    case 'tuMiss': showMissing(); return;
    case 'restart': enter(0); return;
    case 'resetProg': S.prog = {}; saveProg(); toast('Đã xoá tiến độ thử thách'); renderTabs(); break;
  }
  renderOverlay(); renderGuide(); scene.dirty();
}
document.addEventListener('click', (e) => {
  if (S.viewMenu && !e.target.closest('.cv-vmenu') && !e.target.closest('[data-a="viewMenu"]')) { S.viewMenu = false; renderPaperHead(); }
  const a = e.target.closest('[data-a]'); if (a && !a.disabled) { act(a.dataset.a); return; }
  const tab = e.target.closest('[data-tab]'); if (tab) { enter(firstOf(+tab.dataset.tab)); return; }
  const mv = e.target.closest('[data-model]'); if (mv) { S.cadId = mv.dataset.model; S.R = I3; scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R); computeCAD(); enter(S.step); return; }
  const vw = e.target.closest('[data-view]'); if (vw) { scene.setView(vw.dataset.view); return; }
  const tg = e.target.closest('[data-tg]'); if (tg) {
    S[tg.dataset.tg] = !S[tg.dataset.tg];
    const st = STEPS[S.step];
    if (st.c <= 1 || st.id === 'trucdo' || st.id === 'dautruong' || st.id === 'tongket') sheetCAD();
    else if (st.id === 'xuong' || st.id === 'taode') sheetBuild(analysisNow());
    else if (st.id === 'phoi') sheetMachined();
    else if (st.id === 'nhap3d') refreshImport3D();
    else if (st.id === 'daocat') refreshSection();
    else if (st.id === 'thuthach') sheetChallenge();
    renderPaperHead(); scene.dirty(); return;
  }
  const ch = e.target.closest('[data-ch]'); if (ch) { openChallenge(+ch.dataset.ch); renderOverlay(); renderPaperHead(); renderGuide(); return; }
  const tu = e.target.closest('[data-tu]'); if (tu) selectTutor(+tu.dataset.tu);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'cutRange') { S.cut.pos = +e.target.value; refreshSection(); const lb = e.target.closest('.cv-sl'); if (lb) lb.firstChild.textContent = `${CUT_DEF[S.cut.plane].label} · vị trí ${vn(S.cut.pos)} mm `; }
  else if (e.target.id === 'sliceRange') {
    S.slicer.playing = false;
    S.slicer.progress = +e.target.value / 100;
    refreshSlicerVisuals(false);
    const sd = S.slicer.data;
    const curL = sd ? Math.min(sd.layerCount, Math.floor(S.slicer.progress * sd.layerCount) + 1) : 1;
    const lb = e.target.closest('.cv-sl');
    if (lb) lb.firstChild.textContent = `Tiến độ đắp lớp ${Math.round(S.slicer.progress * 100)}% (Lớp ${curL}/${sd?.layerCount || 20}) `;
  }
  else if (e.target.id === 'arenaName') { S.arena.studentName = e.target.value; }
  else if (e.target.id === 'tTitle') S.teach.title = e.target.value;
  else if (e.target.id === 'tSchool') S.teach.school = e.target.value;
  else if (e.target.id === 'tCls') S.teach.cls = e.target.value;
});
$('in3d').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) handleFile3D(f); e.target.value = ''; });
$('inImg').addEventListener('change', (e) => {
  const f = e.target.files?.[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => handleImageVectorize(r.result);
  r.readAsDataURL(f); e.target.value = '';
});
addEventListener('dragover', (e) => { e.preventDefault(); $('dropHint').classList.add('on'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('dropHint').classList.remove('on'); });
addEventListener('drop', (e) => {
  e.preventDefault(); $('dropHint').classList.remove('on');
  const f = e.dataTransfer?.files?.[0]; if (!f) return;
  if (/\.(stl|obj|glb|gltf)$/i.test(f.name)) handleFile3D(f);
  else if (f.type.startsWith('image/')) {
    const r = new FileReader();
    r.onload = () => handleImageVectorize(r.result);
    r.readAsDataURL(f);
  } else toast('Chỉ hỗ trợ file 3D (.stl, .obj, .glb) hoặc file ảnh', 'bad');
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('helpModal')?.classList.contains('on')) $('helpModal').classList.remove('on'); else if (S.layout !== 'both') setLayout('both'); }
  if (e.target.closest && e.target.closest('input,textarea')) return;
  if ((e.key === 'z' || e.key === 'Z') && building() && !e.ctrlKey) act('undo');
});

// ---------------------------------------------------------------- thao tác trên cảnh 3D: xoay, kéo mặt phẳng, ghép khối, chạm vật
function describe3DHover(hit) {
  const id = STEPS[S.step].id;
  if (!hit) return '🖱️ Cảnh 3D: nhấn giữ chuột kéo để xoay góc nhìn · lăn chuột phóng to/thu nhỏ';
  if (hit.isGrip) {
    return hit.part === 'p2'
      ? '🖐️ Tay nắm bản lề P₂: nhấn giữ kéo xuống (hoặc bấm) để quay mặt phẳng chiếu bằng 90°'
      : '🖐️ Tay nắm bản lề P₃: nhấn giữ kéo sang phải (hoặc bấm) để quay mặt phẳng chiếu cạnh 90°';
  }
  if (hit.part === 'p1') return '🟦 Mặt phẳng chiếu đứng P₁ (phía sau vật): nhận hình chiếu khi nhìn từ trước tới (hướng A)';
  if (hit.part === 'p2') return '🟩 Mặt phẳng chiếu bằng P₂ (dưới vật): nhận hình chiếu khi nhìn từ trên xuống (hướng B)';
  if (hit.part === 'p3') return '🟧 Mặt phẳng chiếu cạnh P₃ (bên phải vật): nhận hình chiếu khi nhìn từ trái sang (hướng C)';
  if (hit.part === 'plate') return '🏁 Bàn kính 5×5 ô: bấm chuột trái vào ô trống để đặt khối lập phương 20 mm';
  if (hit.part === 'vox') {
    return building()
      ? '🧱 Khối gỗ 20 mm: bấm vào mặt để chồng thêm khối mới · giữ phím Shift + bấm để gỡ khối này'
      : '🧱 Vật thể ghép từ các khối 20 mm · Nhấn giữ kéo chuột để xoay quan sát các mặt khuất';
  }
  if (hit.part === 'solid') {
    if (id === 'lienket' || id === 'giong') return '🔩 Vật thể 3D: bấm vào gần một cạnh để tô sáng nét chiếu của nó trên cả 3 hình chiếu!';
    if (id === 'khuat') return '🎯 Nhiệm vụ: bấm đúng vào vị trí cạnh khuất trên vật 3D tạo ra nét đứt đang nhấp nháy bên phải!';
    return '🔩 Chi tiết 3D: nhấn giữ chuột kéo để xoay mọi phía · lăn chuột thu phóng';
  }
  return null;
}

document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (t) showHoverTip(t.dataset.tip, e.clientX, e.clientY);
});
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (t) showHoverTip(t.dataset.tip, e.clientX, e.clientY);
});
document.addEventListener('pointerout', (e) => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (t && !t.contains(e.relatedTarget)) showHoverTip(null);
});

let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  showHoverTip(null);
  canvas.setPointerCapture(e.pointerId);
  const hit = scene.pick(e.clientX, e.clientY);
  const panning = S.pan3d || e.button === 1 || e.altKey;
  if (e.button === 1) e.preventDefault();
  const plane = !panning && hit && (hit.part === 'p2' || hit.part === 'p3') && STEPS[S.step].c !== 3 ? hit.part : null;
  drag = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, plane, panning, u0: S.unfold, shift: e.shiftKey || e.button === 2};
  if (!plane) canvas.classList.add('drag');
});
canvas.addEventListener('pointermove', (e) => {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 5) drag.moved = true;
    if (drag.plane) {
      const d = drag.plane === 'p2' ? e.clientY - drag.y0 : e.clientX - drag.x0;
      S.unfold = S.unfoldGoal = Math.max(0, Math.min(90, drag.u0 + d * 0.45));
      setCoach(null);
      if (STEPS[S.step].id === 'trai') renderGuide();
    } else if (drag.moved) { if (drag.panning) scene.pan(dx, dy); else scene.orbit(dx, dy); }
    drag.x = e.clientX; drag.y = e.clientY;
    return;
  }
  // rê chuột: bóng khối sắp đặt, con trỏ trên tay nắm, và chú thích nổi giải thích trực tiếp
  const hit = scene.pick(e.clientX, e.clientY);
  if (building()) {
    const tgt = buildTarget(hit, S.tool === 'remove' || e.shiftKey);
    S.hoverCell = tgt;
    scene.setGhost(tgt && tgt.add ? tgt.cell : null);
    canvas.className = tgt ? (tgt.add ? 'build' : 'erase') : '';
  } else canvas.className = hit && (hit.part === 'p2' || hit.part === 'p3') && STEPS[S.step].c !== 3 ? 'grip' : '';
  if (e.pointerType !== 'touch') showHoverTip(describe3DHover(hit), e.clientX, e.clientY);
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag; drag = null; canvas.classList.remove('drag');
  if (!d) return;
  if (d.plane) {
    if (!d.moved) S.unfoldGoal = S.unfold > 45 ? 0 : 90;
    else S.unfoldGoal = S.unfold > 45 ? 90 : 0;
    if (S.unfoldGoal === 90 && STEPS[S.step].id === 'trai') setTimeout(() => scene.setView('flat'), 250);
    renderOverlay(); renderGuide();
    return;
  }
  if (d.moved || d.panning) return;
  // chạm (không kéo)
  const hit = scene.pick(e.clientX, e.clientY);
  const id = STEPS[S.step].id;
  if (building()) {
    const tgt = buildTarget(hit, S.tool === 'remove' || d.shift);
    if (tgt) editCell(tgt.cell, tgt.add);
    return;
  }
  if (!hit || hit.part !== 'solid') { if (id === 'lienket') { clearSel(); renderGuide(); } return; }
  if (id === 'lienket' || id === 'giong') { const src = nearestSrc(hit.point); if (src) selectSrc(src); else toast('Chạm gần một cạnh của vật hơn'); }
  else if (id === 'khuat' && S.quiz && !S.quiz.done) quizAnswer(hit.point);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerleave', () => { if (!drag) { scene.setGhost(null); canvas.className = ''; } showHoverTip(null); });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); scene.zoom(Math.exp(e.deltaY * 0.001)); }, {passive: false});

// ---------------------------------------------------------------- vòng vẽ
const stageEl = $('cv').querySelector('.cv-stage');
new ResizeObserver(() => { const r = stageEl.getBoundingClientRect(); scene.resize(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height))); }).observe(stageEl);
let FRAMES = 0, lastNow = 0;
// một bước hoạt ảnh theo thời gian thật (không phụ thuộc số khung hình mỗi giây)
function stepAnim(now) {
  const dt = Math.min(0.1, lastNow ? (now - lastNow) / 1000 : 1 / 60); lastNow = now;
  let anim = tickBeam(now);
  if (Math.abs(S.unfoldGoal - S.unfold) > 0.05 && !(drag && drag.plane)) {
    S.unfold += (S.unfoldGoal - S.unfold) * (1 - Math.exp(-dt * 7));
    if (Math.abs(S.unfoldGoal - S.unfold) < 0.1) S.unfold = S.unfoldGoal;
    anim = true;
    if (STEPS[S.step].id === 'trai') renderGuide();
  }
  if (STEPS[S.step].id === 'in3d' && S.slicer.playing && S.slicer.data) {
    S.slicer.progress = Math.min(1, S.slicer.progress + dt * 0.12);
    refreshSlicerVisuals(false);
    const sr = $('sliceRange');
    if (sr) {
      sr.value = Math.round(S.slicer.progress * 100);
      const curL = Math.min(S.slicer.data.layerCount, Math.floor(S.slicer.progress * S.slicer.data.layerCount) + 1);
      const lb = sr.closest('.cv-sl');
      if (lb) lb.firstChild.textContent = `Tiến độ đắp lớp ${Math.round(S.slicer.progress * 100)}% (Lớp ${curL}/${S.slicer.data.layerCount}) `;
    }
    if (S.slicer.progress >= 1) {
      S.slicer.playing = false;
      renderGuide();
      toast('Đã đắp xong 20/20 lớp in 3D!', 'ok');
    }
    anim = true;
  }
  return anim;
}
function loop(now) {
  FRAMES++;
  const anim = stepAnim(now);
  const v = scene.vis;
  v.unfold = S.unfold; v.xray = S.xray; v.rays = S.rays; v.focus = S.focus; v.hidden = S.hidden;
  v.reveal = S.reveal;
  scene.frame(anim || !!coachAt);
  placeCoach();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- khởi động
const q = new URLSearchParams(location.search);
scene.setCAD(CAD_BY_ID[S.cadId], prepOf(S.cadId), S.R);
computeCAD();
let startStep = Math.max(0, Math.min(STEPS.length - 1, (+q.get('buoc') || 1) - 1));
if (q.has('id')) {
  const byId = stepIdx(q.get('id'));
  if (byId >= 0) startStep = byId;
}
if (q.has('de')) {
  const dec = decodeCells(q.get('de'));
  if (dec) {
    CHALLENGES[0] = {...CHALLENGES[0], name: 'Đề của Giáo viên', type: dec.type, miss: dec.miss, title: dec.type === 'draw' ? `Vẽ ${VIEW_NAME[dec.miss]}` : 'Dựng lại vật thể', cells: dec.cells};
    S.ch = 0;
    startStep = stepIdx('thuthach');
  }
}
if (q.has('thu')) S.ch = Math.max(0, Math.min(11, +q.get('thu') - 1));
applyLayoutClass();
enter(startStep, true);
if (q.has('phong')) {
  startArenaPlayer(q.get('phong'), q.get('ten') || 'Học sinh');
}
requestAnimationFrame(loop);

if (window.BGShell && window.BGShell.mount) {
  try {
    window.BGShell.mount({
      id: 'hinh-chieu-vuong-goc',
      title: 'Phương pháp hình chiếu vuông góc',
      subject: 'Công nghệ 10',
      variant: 'pho-thong',
      steps: STEPS.map((s) => ({t: s.t, note: CHANG[s.c], ask: s.ask})),
      go: (i) => enter(i, true),
      objectives: [
        'Trình bày được nguyên lí phương pháp hình chiếu vuông góc theo góc chiếu thứ nhất (TCVN 7583-1).',
        'Xác định được vị trí, hướng chiếu, hình chiếu trục đo, mặt cắt – hình cắt và quy tắc ghi kích thước TCVN.',
        'Đọc, vẽ, gia công phôi ảo, cắt lớp in 3D và suy luận hai chiều giữa bản vẽ 2D và vật thể 3D.',
      ],
      credit: 'Bài của Sáng Ăn Khoai. Hình chiếu do máy tính trực tiếp từ hình khối (dò cạnh, dò tia tìm nét khuất), theo TCVN 7583-1 / ISO 128. Tiến độ thử thách chỉ lưu trên máy của em.',
    });
    window.BGShell.update(S.step);
  } catch (e) { console.error(e); }
}
window.CV = {S, enter, act, scene, sheet};

// ---------------------------------------------------------------- tự kiểm thử trong trình duyệt (?kiemthu): đi qua mọi bước và chấm mọi đề
async function selfTest() {
  const R = [], keep = JSON.stringify(S.prog), keepEco = S.lowSpec;
  S.lowSpec = true; scene.setLowSpec(true);
  const ok = (c, m) => { R.push(!!c); console.log(`KIEMTHU ${c ? 'PASS' : 'FAIL'} ${m}`); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    for (let i = 0; i < STEPS.length; i++) { enter(i); await wait(25); ok(S.step === i && $('guide').textContent.length > 40, `vào bước ${i + 1} (${STEPS[i].id})`); }
    const waitFor = async (fn, ms) => { const t0 = Date.now(), f0 = FRAMES; let sim = 0, last = FRAMES; while (!fn() && Date.now() - t0 < ms) { await wait(16); if (FRAMES === last) { stepAnim(performance.now()); sim++; } last = FRAMES; } return `${FRAMES - f0} khung hình thật, ${sim} bước mô phỏng / ${Date.now() - t0} ms`; };
    enter(stepIdx('chieu')); act('shine:front'); let info = await waitFor(() => S.shone.front, 8000); ok(S.shone.front && S.reveal.front === 1, `đèn A chiếu xong, hình chiếu đứng hiện ra (${info})`);
    enter(stepIdx('trai')); act('unfold'); info = await waitFor(() => S.unfold > 88, 8000); ok(S.unfold > 88, `trải phẳng tới ${S.unfold.toFixed(1)}° (${info})`);
    enter(stepIdx('huong')); const f0 = S.views.front.map((l) => l.t).join(''); act('rotY'); ok(S.views.front.map((l) => l.t).join('') !== f0, 'xoay vật làm hình chiếu đứng đổi');
    act('rotY'); act('rotY'); act('rotY');
    enter(stepIdx('lienket')); const lh = S.views.front.find((x) => x.t === 'h' && x.src); selectSrc(lh.src); ok(S.sel && S.sel.lines.length >= 1, `chọn nét khuất → tô sáng ${S.sel ? S.sel.lines.length : 0} nét liên quan`);
    enter(stepIdx('khuat')); ok(S.quiz && S.quiz.list.length > 0, `câu đố nét khuất có ${S.quiz.list.length} câu`);
    const qIt = S.quiz.list[0], mid = [0, 1, 2].map((a) => (qIt.l.p3[0][a] + qIt.l.p3[1][a]) / 2);
    quizAnswer(mid); ok(S.quiz.score === 1, 'trả lời đúng câu đố được tính điểm');
    enter(stepIdx('xuong')); const n0 = S.cells.size; editCell([4, 0, 4], true); ok(S.cells.size === n0 + 1, 'xưởng: thêm khối'); act('undo'); ok(S.cells.size === n0, 'xưởng: hoàn tác');

    // Nâng cấp Thế hệ 2 #1: Xưởng gia công phôi thép ảo
    enter(stepIdx('phoi'));
    loadMachPreset('chi-tiet-khoan-vat');
    ok(S.mach.ops.length === 5 && S.views.front.some((l) => l.t === 'h') && S.views.front.some((l) => l.t === 'c'), 'xưởng phôi thép: 5 nguyên công sinh đủ nét thấy, nét đứt lỗ tịt & đường tâm');
    toggleMachOp('slotTop');
    ok(S.mach.ops.length === 6, 'xưởng phôi thép: bật thêm nguyên công phay rãnh U đỉnh');

    // 12 Thử thách có Gia sư
    enter(stepIdx('thuthach'));
    for (let i = 0; i < CHALLENGES.length; i++) {
      openChallenge(i);
      const s = S.chs, c = s.c;
      if (c.type === 'draw') {
        sheet.setDrawing([]); check(); ok(!s.solved, `đề ${c.id}: bài trống bị chấm sai`);
        ok(s.tutor && s.tutor.miss.length > 0 && s.tutor.miss.every((x) => x.edge), `đề ${c.id}: gia sư tìm được cạnh 3D cho ${s.tutor ? s.tutor.miss.length : 0} nét thiếu`);
        const segs = [...s.A.norm[c.miss]].map(([k, t]) => { const [a, b, cc, d] = k.split(',').map(Number); return {u0: a, v0: b, u1: cc, v1: d, t}; });
        const wrong = segs.map((x, j) => (j === 0 ? {...x, t: x.t === 'v' ? 'h' : 'v'} : x));
        sheet.setDrawing(wrong); check();
        const it = s.tutor && s.tutor.items[0];
        ok(it && (it.kind === 'nenDut' ? it.occ.length > 0 && it.ray.blocked : it.kind === 'nenLien' ? it.ray && !it.ray.blocked : false), `đề ${c.id}: gia sư giải thích "${it ? it.label : '—'}"`);
        sheet.setDrawing(segs); check(); ok(s.solved, `đề ${c.id}: vẽ đúng ${segs.length} đoạn được chấm đúng`);
      } else if (c.type === 'build') {
        S.cells = new Set(c.cells.slice(1).map((x) => ckey(x[0] + 1, x[1], x[2] + 1))); check(); ok(!s.solved && s.tutor && s.tutor.items.length > 0, `đề ${c.id}: thiếu một khối bị chấm sai, gia sư chỉ ${s.tutor ? s.tutor.items.length : 0} điểm`);
        S.cells = new Set(c.cells.map((x) => ckey(x[0] + 1, x[1], x[2] + 1))); check(); ok(s.solved, `đề ${c.id}: dựng đúng (đặt lệch chỗ) được chấm đúng`);
      } else {
        tapError({v: s.err.v === 'front' ? 'top' : 'front', i: 0}); ok(!s.solved, `đề ${c.id}: chạm nét vẽ đúng không được tính`);
        tapError({v: s.err.v, i: s.err.i}); ok(s.solved && s.tutor && s.tutor.items[0].edge, `đề ${c.id}: chạm đúng nét sai, gia sư giải thích "${s.tutor ? s.tutor.items[0].label : '—'}"`);
      }
    }

    // Nâng cấp Thế hệ 2 #3: Thẩm định ghi kích thước TCVN
    enter(stepIdx('kichthuoc'));
    loadDimPreset('broken'); runDimAudit();
    ok(S.dimCh.audit && !S.dimCh.audit.ok && S.dimCh.audit.issues.length >= 4, `thẩm định kích thước TCVN: bắt được ${S.dimCh.audit?.issues.length} lỗi ghi kích thước`);
    loadDimPreset('clean');
    ok(S.dimCh.audit && S.dimCh.audit.ok && S.dimCh.audit.goodIds.length === 9, 'thẩm định kích thước TCVN: bộ chuẩn 9 kích thước đạt chuẩn 100%');

    // Nâng cấp Thế hệ 2 #2: Hình chiếu trục đo vuông góc đều & xiên góc cân
    enter(stepIdx('trucdo'));
    act('axoM:iso'); const isoCnt = $('sheet').querySelectorAll('.cv-axo line.ln').length;
    act('axoM:cab'); const cabCnt = $('sheet').querySelectorAll('.cv-axo line.ln').length;
    ok(isoCnt > 6 && cabCnt > 6, `hình chiếu trục đo: vẽ tự động cả Vuông góc đều (${isoCnt} nét) và Xiên góc cân q=0,5 (${cabCnt} nét)`);

    // Nhập/xuất STL 3D
    enter(stepIdx('nhap3d'));
    const stlBytes = exportBinarySTL(scene.obj);
    await handleFile3D({name: 'test_gia_chu_l.stl', arrayBuffer: async () => stlBytes});
    ok(S.custom3D && S.views.front.length > 10 && S.views.side.length > 5, `nhập STL (${S.custom3D?.tris} tam giác) → sinh 3 hình chiếu`);
    S.custom3D = null;

    // Suy luận 2D → 3D + Nâng cấp Thế hệ 2 #6: Bắt nét tự động từ ảnh chụp có bóng râm
    enter(stepIdx('suyluan'));
    loadReconPreset('ambig');
    ok(S.recon.res?.status === 'ambiguous' && S.recon.res.solutions.length >= 2, `suy luận 2D→3D: phát hiện bản vẽ mơ hồ (${S.recon.res?.solutions.length} nghiệm)`);
    loadReconPreset('conflict');
    ok(S.recon.res?.status === 'conflict_dim', 'suy luận 2D→3D: bắt đúng bản vẽ mâu thuẫn kích thước');
    await handleImageVectorize(makeDemoShadedDrawingDataUrl('ham'));
    ok(S.recon.res?.status === 'unique' && S.recon.res.solutions[0].length === 15, 'bắt nét tự động từ ảnh chụp có bóng râm → dựng đúng Khối có hầm (15 khối)');

    // Dao cắt ảo Hình cắt A–A
    enter(stepIdx('daocat'));
    S.cut.plane = 'front'; S.cut.pos = 0; S.cut.mode = 'full'; refreshSection();
    ok($('sheet').querySelectorAll('line.t-x').length > 15 && $('sheet').querySelector('.cv-cutmark'), 'dao cắt ảo: vẽ gạch 45° và ký hiệu vết mặt phẳng cắt A–A trên tờ A4');

    // Nâng cấp Thế hệ 2 #4: Cắt lớp Z-Slicer & Đầu phun In 3D
    enter(stepIdx('in3d'));
    S.slicer.progress = 0.5; refreshSlicerVisuals(true);
    ok(S.slicer.data?.layers.length === 20 && $('sheet').querySelectorAll('.cv-slices rect').length >= 12, 'cắt lớp Z-Slicer & đầu in 3D: xắt 20 lớp G-code và vẽ khay 12 lát cắt ngang');

    // Tạo đề & QR offline
    enter(stepIdx('taode'));
    ok($('guide').querySelector('.cv-qrbox svg') !== null, 'tạo đề giáo viên: kiểm định đơn nghiệm & sinh mã QR SVG offline');

    // Nâng cấp Thế hệ 2 #5: Đấu trường cả lớp qua Mã QR
    enter(stepIdx('dautruong'));
    act('arenaSim');
    ok(S.arena.state?.players.length === 5 && S.arena.state?.hardestId === 'c9', `đấu trường QR: bảng xếp hạng 5 học sinh & phát hiện điểm nóng câu ${S.arena.state?.hardestId}`);

    // Kiểm thử Chế độ Máy yếu + Hệ thống Chống rối / Chú giải
    const eco0 = scene.lowSpec;
    act('toggleEco');
    ok(scene.lowSpec === !eco0, 'chế độ Máy yếu (Eco Mode): bật/tắt thành công');
    act('toggleEco');
    act('showHelp');
    ok($('helpModal').classList.contains('on') && $('helpCard').textContent.includes('Nét liền đậm'), 'bảng Chú giải & Hướng dẫn nhanh mở đúng nội dung');
    act('closeHelp');
    sheet.resetZoom(); act('sz:in'); act('sz:in');
    ok(sheet.zoom > 1.9 && sheet.svg.getAttribute('viewBox') !== '0 0 297 210', `tờ A4 zoom được (${Math.round(sheet.zoom * 100)}%)`);
    act('sz:fit');
    ok(sheet.zoom === 1 && sheet.svg.getAttribute('viewBox') === '0 0 297 210', 'tờ A4: nút Vừa khung về 100%');
    const d3 = scene.cam.d; act('z3:in');
    ok(scene.cam.d < d3, 'cảnh 3D: nút phóng to hoạt động'); act('z3:fit');
    act('layout:a4'); ok($('cv').classList.contains('l-a4'), 'bố cục A4 lớn');
    act('layout:3d'); ok($('cv').classList.contains('l-3d'), 'bố cục 3D lớn');
    act('layout:both'); ok(!$('cv').classList.contains('l-3d') && !$('cv').classList.contains('l-a4'), 'bố cục cả hai');
    enter(0);
    ok($('guide').querySelector('.cv-do') && $('pin3d').textContent.length > 5 && $('ph').textContent.length > 5, 'hiển thị đầy đủ thanh LÀM NGAY và nhãn chỉ dẫn ① ②');
  } catch (e) { ok(false, 'lỗi: ' + (e && e.stack || e)); }
  S.prog = JSON.parse(keep); saveProg();
  S.lowSpec = keepEco; scene.setLowSpec(keepEco);
  console.log(`KIEMTHU KET QUA ${R.filter(Boolean).length}/${R.length}`);
  enter(0);
}
if (q.has('kiemthu')) setTimeout(selfTest, 300);
// ?demo=giasu: mở một thử thách vẽ, điền sẵn bài có một nét sai loại rồi chấm, để xem gia sư (dùng khi soạn bài, chụp ảnh)
if (q.get('demo') === 'giasu' && S.chs && S.chs.c.type === 'draw') {
  const s = S.chs, segs = [...s.A.norm[s.c.miss]].map(([k, t]) => { const [a, b, cc, d] = k.split(',').map(Number); return {u0: a, v0: b, u1: cc, v1: d, t}; });
  const j = segs.findIndex((x) => x.t === 'h');
  sheet.setDrawing(segs.map((x, i) => (i === (j >= 0 ? j : 0) ? {...x, t: x.t === 'v' ? 'h' : 'v'} : x)).slice(0, -1));
  check();
}
if (q.get('demo') === 'audit') runDimAudit();
if (q.get('demo') === 'arena') act('arenaSim');
if (q.get('demo') === 'scan') act('demoScanImg');
if (q.get('demo') === 'help') openHelpModal();
if (q.get('demo') === 'tip') showHoverTip('━ Nét liền đậm (Hình chiếu đứng): cạnh nhìn thấy trực tiếp · Chạm để soi cạnh 3D bên trái', 980, 290);
