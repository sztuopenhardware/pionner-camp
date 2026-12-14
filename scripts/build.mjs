import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderLayoutSVG } from './renderer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const mapAssets = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'shenzhen_10districts.json'), 'utf8')
);
const data = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'enterprises-data.json'), 'utf8')
);
const logoPng = fs.readFileSync(path.join(__dirname, 'logo_masked.png'));
const brandLogoDataUrl = `data:image/png;base64,${logoPng.toString('base64')}`;

// 1. Write standalone SVG deliverable
const svgContent = renderLayoutSVG(data, mapAssets, brandLogoDataUrl, {
  interactive: false,
});
const svgOutPath = path.join(ROOT, '鹏企创新先锋营校企合作布局.svg');
fs.writeFileSync(svgOutPath, svgContent, 'utf8');
console.log('Generated SVG:', svgOutPath);

// 2. Build self-contained layout-editor.html (works via file:// with zero server)
const rendererSource = fs
  .readFileSync(path.join(__dirname, 'renderer.mjs'), 'utf8')
  .replace(/^export\s+/gm, '');

const editorHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>鹏企创新先锋营校企合作布局 · 可视化编辑器</title>
<style>
  :root {
    --bg: #f1f5f9;
    --panel: #ffffff;
    --border: #dbe4ef;
    --text: #0f172a;
    --muted: #64748b;
    --primary: #1d4ed8;
    --primary-hover: #1e40af;
    --danger: #dc2626;
    --accent-bg: #eff6ff;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    font-family: 'PingFang SC', 'Microsoft YaHei', system-ui, -apple-system, sans-serif;
    background: var(--bg); color: var(--text); font-size: 13px;
  }
  .app { display: flex; flex-direction: column; height: 100vh; }
  .toolbar {
    height: 54px; flex-shrink: 0; background: #0f2554; color: #fff;
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 16px; gap: 12px; box-shadow: 0 2px 8px rgba(15,23,42,0.18);
  }
  .toolbar-left { display: flex; align-items: center; gap: 12px; }
  .toolbar-title { font-size: 15px; font-weight: 700; letter-spacing: 0.4px; }
  .save-badge {
    font-size: 11px; padding: 2px 8px; border-radius: 999px;
    background: rgba(255,255,255,0.14); color: #bfdbfe;
  }
  .toolbar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  button, .btn {
    border: 1px solid transparent; border-radius: 6px; cursor: pointer;
    font-family: inherit; font-size: 12.5px; font-weight: 600;
    padding: 6px 12px; display: inline-flex; align-items: center; gap: 5px;
    transition: all 0.15s ease;
  }
  .btn-primary { background: #2563eb; color: #fff; }
  .btn-primary:hover { background: #1d4ed8; }
  .btn-success { background: #059669; color: #fff; }
  .btn-success:hover { background: #047857; }
  .btn-ghost { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.2); }
  .btn-ghost:hover { background: rgba(255,255,255,0.22); }
  .btn-light { background: #fff; color: var(--text); border-color: var(--border); }
  .btn-light:hover { background: #f8fafc; border-color: #cbd5e1; }
  .btn-danger-outline { background: #fff; color: var(--danger); border-color: #fecaca; padding: 4px 8px; font-size: 12px; }
  .btn-danger-outline:hover { background: #fef2f2; }
  .btn-sm { padding: 4px 9px; font-size: 12px; }

  .workspace { flex: 1; display: flex; min-height: 0; }
  .canvas-area {
    flex: 1; position: relative; overflow: auto;
    background: radial-gradient(circle at 1px 1px, #cbd5e1 1px, transparent 0);
    background-size: 20px 20px; background-color: #e2e8f0;
    display: flex; align-items: flex-start; justify-content: flex-start; padding: 24px;
  }
  .stage-wrap {
    margin: auto; background: #fff; border-radius: 8px;
    box-shadow: 0 10px 30px rgba(15,23,42,0.16);
    transform-origin: top left; position: relative;
  }
  #svg-stage svg { display: block; width: 100%; height: auto; user-select: none; }
  .canvas-floating-bar {
    position: fixed; left: 20px; bottom: 20px; z-index: 20;
    display: flex; align-items: center; gap: 6px;
    background: rgba(255,255,255,0.95); backdrop-filter: blur(8px);
    padding: 6px 10px; border-radius: 8px; border: 1px solid var(--border);
    box-shadow: 0 4px 14px rgba(15,23,42,0.12);
  }
  .hint-pill {
    position: fixed; left: 20px; top: 68px; z-index: 20;
    background: rgba(15,37,84,0.88); color: #fff; padding: 6px 12px;
    border-radius: 6px; font-size: 12px; pointer-events: none;
  }
  .hint-pill.picking { background: #d97706; }

  .sidebar {
    width: 410px; flex-shrink: 0; background: var(--panel);
    border-left: 1px solid var(--border); display: flex; flex-direction: column; min-height: 0;
  }
  .tabs {
    display: flex; border-bottom: 1px solid var(--border); background: #f8fafc;
  }
  .tab {
    flex: 1; text-align: center; padding: 11px 8px; cursor: pointer;
    font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent;
  }
  .tab.active { color: var(--primary); border-bottom-color: var(--primary); background: #fff; }
  .tab-body { flex: 1; overflow-y: auto; padding: 14px; }

  .row { display: flex; align-items: center; gap: 8px; }
  .col { display: flex; flex-direction: column; gap: 6px; }
  input[type="text"], select {
    width: 100%; padding: 6px 9px; border: 1px solid #cbd5e1; border-radius: 6px;
    font-family: inherit; font-size: 12.5px; color: var(--text); background: #fff;
  }
  input[type="text"]:focus, select:focus {
    outline: none; border-color: var(--primary); box-shadow: 0 0 0 2px rgba(37,99,235,0.14);
  }
  input[type="color"] {
    width: 34px; height: 30px; padding: 2px; border: 1px solid #cbd5e1;
    border-radius: 6px; cursor: pointer; background: #fff; flex-shrink: 0;
  }
  label.field-label { font-size: 12px; font-weight: 600; color: #334155; display: block; margin-bottom: 4px; }

  .street-card {
    border: 1px solid var(--border); border-radius: 8px; margin-bottom: 10px;
    background: #fff; overflow: hidden; transition: border-color 0.15s;
  }
  .street-card.selected { border-color: var(--primary); box-shadow: 0 0 0 2px rgba(37,99,235,0.12); }
  .street-head {
    padding: 9px 11px; background: #f8fafc; display: flex; align-items: center;
    justify-content: space-between; cursor: pointer; gap: 8px;
  }
  .street-head:hover { background: #f1f5f9; }
  .street-body { padding: 10px 11px; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 9px; }
  .badge-count {
    background: #182235; color: #fff; border-radius: 999px;
    padding: 1px 7px; font-size: 11px; font-weight: 700;
  }
  .dist-tag {
    background: #e0f2fe; color: #0369a1; border-radius: 4px;
    padding: 2px 6px; font-size: 11px; font-weight: 600;
  }
  .ent-item {
    border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px;
    background: #fafcff; display: flex; flex-direction: column; gap: 6px;
  }
  .logo-preview {
    width: 36px; height: 22px; border: 1px solid #cbd5e1; border-radius: 4px;
    background: #fff; display: flex; align-items: center; justify-content: center;
    overflow: hidden; flex-shrink: 0;
  }
  .logo-preview img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .section-box {
    border: 1px solid var(--border); border-radius: 8px; padding: 12px;
    margin-bottom: 12px; background: #fff;
  }
  .muted { color: var(--muted); font-size: 12px; }
</style>
</head>
<body>
<div class="app">
  <header class="toolbar">
    <div class="toolbar-left">
      <span class="toolbar-title">鹏企创新先锋营校企合作布局 · 可视化编辑器</span>
      <span id="save-badge" class="save-badge">已自动保存</span>
    </div>
    <div class="toolbar-actions">
      <button class="btn-success" onclick="exportSVG()">导出 SVG</button>
      <button class="btn-primary" onclick="exportPNG()">导出高清 PNG</button>
      <button class="btn-ghost" onclick="exportJSON()">导出 JSON</button>
      <button class="btn-ghost" onclick="document.getElementById('import-json-input').click()">导入 JSON</button>
      <button class="btn-ghost" onclick="resetDefault()">恢复默认</button>
      <input id="import-json-input" type="file" accept=".json,application/json" style="display:none" />
    </div>
  </header>

  <div class="workspace">
    <div class="canvas-area" id="canvas-area">
      <div class="hint-pill" id="canvas-hint">提示：直接拖拽地图上的街道名称框、地图锚点圆点或区号徽章即可调整位置</div>
      <div class="stage-wrap" id="stage-wrap">
        <div id="svg-stage"></div>
      </div>
      <div class="canvas-floating-bar">
        <button class="btn-light btn-sm" onclick="setZoom(zoom - 0.1)">－</button>
        <span id="zoom-label" style="min-width:44px;text-align:center;font-weight:600">70%</span>
        <button class="btn-light btn-sm" onclick="setZoom(zoom + 0.1)">＋</button>
        <button class="btn-light btn-sm" onclick="fitCanvas()">适应窗口</button>
      </div>
    </div>

    <aside class="sidebar">
      <div class="tabs">
        <div class="tab active" data-tab="streets" onclick="switchTab('streets')">企业管理</div>
        <div class="tab" data-tab="categories" onclick="switchTab('categories')">分类图例</div>
        <div class="tab" data-tab="meta" onclick="switchTab('meta')">标题与Logo</div>
      </div>
      <div class="tab-body" id="tab-body"></div>
    </aside>
  </div>
</div>

<script>
const MAP_ASSETS = ${JSON.stringify(mapAssets)};
const DEFAULT_BRAND_LOGO = ${JSON.stringify(brandLogoDataUrl)};
const DEFAULT_DATA = ${JSON.stringify(data)};
const STORAGE_KEY = 'pengqi_coop_layout_v1';

${rendererSource}

let state = loadState();
let activeTab = 'streets';
let selectedStreetId = state.streets[0]?.id || null;
let filterDistrict = 'ALL';
let pickMode = null; // null | { type: 'new-street' } | { type: 'reanchor', streetId: string }
let zoom = 0.68;

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.streets)) return parsed;
    }
  } catch (e) {}
  return clone(DEFAULT_DATA);
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const badge = document.getElementById('save-badge');
    badge.textContent = '已自动保存 ' + new Date().toLocaleTimeString('zh-CN', { hour12: false });
  } catch (e) {}
}

function renderStage() {
  const stage = document.getElementById('svg-stage');
  stage.innerHTML = renderLayoutSVG(state, MAP_ASSETS, DEFAULT_BRAND_LOGO, {
    interactive: true,
    selectedStreetId,
  });
  const wrap = document.getElementById('stage-wrap');
  wrap.style.width = Math.round(1920 * zoom) + 'px';
  wrap.style.height = Math.round(1200 * zoom) + 'px';
  const svg = stage.querySelector('svg');
  if (svg) {
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.cursor = pickMode ? 'crosshair' : 'default';
  }
  const hint = document.getElementById('canvas-hint');
  if (pickMode) {
    hint.classList.add('picking');
    hint.textContent = pickMode.type === 'new-street'
      ? '请在地图上点击要放置新街道锚点的位置（点击空白处可取消）'
      : '请在地图上点击新的街道锚点位置';
  } else {
    hint.classList.remove('picking');
    hint.textContent = '提示：直接拖拽地图上的街道名称框、地图锚点圆点或区号徽章即可调整位置';
  }
}

function setZoom(val) {
  zoom = Math.max(0.25, Math.min(1.6, Math.round(val * 100) / 100));
  document.getElementById('zoom-label').textContent = Math.round(zoom * 100) + '%';
  renderStage();
}

function fitCanvas() {
  const area = document.getElementById('canvas-area');
  const wRatio = (area.clientWidth - 48) / 1920;
  const hRatio = (area.clientHeight - 48) / 1200;
  setZoom(Math.min(wRatio, hRatio));
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tab);
  });
  renderSidebar();
}

function getDistrictName(id) {
  const d = MAP_ASSETS.districts.find((x) => x.id === id);
  return d ? d.id + ' ' + d.name : id;
}

function renderSidebar() {
  const body = document.getElementById('tab-body');
  if (activeTab === 'streets') {
    const distOptions = ['<option value="ALL">全部区（10个区）</option>']
      .concat(MAP_ASSETS.districts.map((d) => \`<option value="\${d.id}" \${filterDistrict===d.id?'selected':''}>\${d.id} \${d.name}</option>\`))
      .join('');

    const visibleStreets = state.streets.filter(
      (s) => filterDistrict === 'ALL' || s.districtId === filterDistrict
    );

    let html = \`
      <div class="row" style="margin-bottom:10px">
        <select onchange="filterDistrict=this.value;renderSidebar()" style="flex:1">\${distOptions}</select>
        <button class="btn-primary btn-sm" onclick="startAddStreet()">＋ 新增街道</button>
      </div>
      <div class="muted" style="margin-bottom:10px">共 \${state.streets.length} 个街道标注，\${state.streets.reduce((sum,s)=>sum+(s.enterprises?.length||0),0)} 家合作企业</div>
    \`;

    for (const street of visibleStreets) {
      const isSel = street.id === selectedStreetId;
      const dOptions = MAP_ASSETS.districts
        .map((d) => \`<option value="\${d.id}" \${street.districtId===d.id?'selected':''}>\${d.id} \${d.name}</option>\`)
        .join('');
      html += \`
        <div class="street-card \${isSel?'selected':''}">
          <div class="street-head" onclick="selectStreet('\${street.id}')">
            <div class="row">
              <span class="dist-tag">\${getDistrictName(street.districtId)}</span>
              <strong>\${escapeXml(street.name)}</strong>
            </div>
            <span class="badge-count">\${(street.enterprises||[]).length}</span>
          </div>
      \`;
      if (isSel) {
        html += \`<div class="street-body">
          <div class="row">
            <div style="flex:1">
              <label class="field-label">街道名称</label>
              <input type="text" value="\${escapeXml(street.name)}" oninput="updateStreetField('\${street.id}','name',this.value)" />
            </div>
            <div style="width:125px">
              <label class="field-label">所属行政区</label>
              <select onchange="updateStreetField('\${street.id}','districtId',this.value)">\${dOptions}</select>
            </div>
          </div>
          <div class="row" style="justify-content:space-between">
            <button class="btn-light btn-sm" onclick="startReanchor('\${street.id}')">在地图上重定锚点</button>
            <button class="btn-danger-outline" onclick="deleteStreet('\${street.id}')">删除该街道</button>
          </div>
          <div style="border-top:1px dashed #e2e8f0;padding-top:8px">
            <div class="row" style="justify-content:space-between;margin-bottom:6px">
              <strong style="font-size:12px">合作企业列表</strong>
              <button class="btn-primary btn-sm" onclick="addEnterprise('\${street.id}')">＋ 添加企业</button>
            </div>
            <div class="col">\`;
        (street.enterprises || []).forEach((ent, idx) => {
          const catOpts = state.categories
            .map((c) => \`<option value="\${c.id}" \${ent.categoryId===c.id?'selected':''}>\${escapeXml(c.name)}</option>\`)
            .join('');
          html += \`
            <div class="ent-item">
              <div class="row">
                <input type="text" value="\${escapeXml(ent.name)}" placeholder="输入企业全称"
                  oninput="updateEnterprise('\${street.id}',\${idx},'name',this.value)" style="flex:1" />
                <button class="btn-danger-outline" title="删除企业" onclick="deleteEnterprise('\${street.id}',\${idx})">✕</button>
              </div>
              <div class="row" style="justify-content:space-between">
                <select onchange="updateEnterprise('\${street.id}',\${idx},'categoryId',this.value)" style="width:115px">\${catOpts}</select>
                <div class="row" style="gap:5px">
                  <div class="logo-preview">
                    \${ent.logoDataUrl ? \`<img src="\${ent.logoDataUrl}" alt="logo"/>\` : '<span style="font-size:10px;color:#94a3b8;white-space:nowrap">无图</span>'}
                  </div>
                  <button class="btn-light btn-sm" onclick="uploadEntLogo('\${street.id}',\${idx})">上传Logo</button>
                  \${ent.logoDataUrl ? \`<button class="btn-light btn-sm" onclick="clearEntLogo('\${street.id}',\${idx})">清除</button>\` : ''}
                </div>
              </div>
            </div>
          \`;
        });
        html += \`</div></div></div>\`;
      }
      html += \`</div>\`;
    }
    body.innerHTML = html;
  } else if (activeTab === 'categories') {
    const showBar = state.meta?.showCategoryBar !== false;
    let html = \`
      <div class="section-box">
        <label class="row" style="cursor:pointer">
          <input type="checkbox" \${showBar?'checked':''} onchange="state.meta.showCategoryBar=this.checked;onStateChanged()" />
          <strong>显示分类色条与右下角分类图例</strong>
        </label>
        <div class="muted" style="margin-top:6px">开启后，企业列表左侧会按所属分类自动分组显示对应颜色的竖向色条。</div>
      </div>
      <div class="row" style="justify-content:space-between;margin-bottom:8px">
        <strong>分类方向列表</strong>
        <button class="btn-primary btn-sm" onclick="addCategory()">＋ 新增分类</button>
      </div>
      <div class="col">
    \`;
    state.categories.forEach((cat, idx) => {
      html += \`
        <div class="section-box" style="margin-bottom:4px;padding:10px">
          <div class="row">
            <input type="color" value="\${cat.color}" oninput="updateCategory(\${idx},'color',this.value)" />
            <input type="text" value="\${escapeXml(cat.name)}" oninput="updateCategory(\${idx},'name',this.value)" style="flex:1" />
            \${state.categories.length > 1 ? \`<button class="btn-danger-outline" onclick="deleteCategory(\${idx})">删除</button>\` : ''}
          </div>
        </div>
      \`;
    });
    html += \`</div>\`;
    body.innerHTML = html;
  } else if (activeTab === 'meta') {
    const m = state.meta || {};
    body.innerHTML = \`
      <div class="section-box col" style="gap:10px">
        <div>
          <label class="field-label">主标题（中文）</label>
          <input type="text" value="\${escapeXml(m.title||'')}" oninput="state.meta.title=this.value;onStateChanged()" />
        </div>
        <div>
          <label class="field-label">副标题（英文）</label>
          <input type="text" value="\${escapeXml(m.subtitle||'')}" oninput="state.meta.subtitle=this.value;onStateChanged()" />
        </div>
        <div>
          <label class="field-label">右上角品牌中文名</label>
          <input type="text" value="\${escapeXml(m.brandCn||'')}" oninput="state.meta.brandCn=this.value;onStateChanged()" />
        </div>
        <div>
          <label class="field-label">右上角品牌英文名</label>
          <input type="text" value="\${escapeXml(m.brandEn||'')}" oninput="state.meta.brandEn=this.value;onStateChanged()" />
        </div>
        <div>
          <label class="field-label">右上角主 Logo</label>
          <div class="row">
            <button class="btn-light btn-sm" onclick="uploadBrandLogo()">更换 Logo 图片</button>
            \${m.brandLogoDataUrl ? '<button class="btn-light btn-sm" onclick="delete state.meta.brandLogoDataUrl;onStateChanged(true)">恢复默认圆形Logo</button>' : ''}
          </div>
        </div>
      </div>
      <div class="section-box">
        <strong>工作流提示</strong>
        <p class="muted" style="line-height:1.6;margin:6px 0 0">
          1. 编辑完成后点击上方 <b>导出 SVG</b> 即可获得独立矢量文件（内嵌所有Logo，可直接用浏览器、AI、Figma 或 Inkscape 打开）。<br/>
          2. 也可以点击 <b>导出 JSON</b> 覆盖保存本地的 <code>enterprises-data.json</code>，再用 <code>node scripts/build.mjs</code> 同步生成 SVG 与编辑器。
        </p>
      </div>
    \`;
  }
}

function onStateChanged(rerenderSide = false) {
  saveState();
  renderStage();
  if (rerenderSide) renderSidebar();
}

function selectStreet(id) {
  selectedStreetId = selectedStreetId === id ? null : id;
  renderStage();
  renderSidebar();
}

function updateStreetField(id, key, val) {
  const s = state.streets.find((x) => x.id === id);
  if (s) {
    s[key] = val;
    onStateChanged(false);
  }
}

function deleteStreet(id) {
  state.streets = state.streets.filter((x) => x.id !== id);
  if (selectedStreetId === id) selectedStreetId = state.streets[0]?.id || null;
  onStateChanged(true);
}

function addEnterprise(streetId) {
  const s = state.streets.find((x) => x.id === streetId);
  if (!s) return;
  const defaultCat = state.categories[0]?.id || 'cat1';
  s.enterprises.push({ name: '深圳新合作企业有限公司', categoryId: defaultCat, logoDataUrl: '' });
  onStateChanged(true);
}

function updateEnterprise(streetId, idx, key, val) {
  const s = state.streets.find((x) => x.id === streetId);
  if (s && s.enterprises[idx]) {
    s.enterprises[idx][key] = val;
    onStateChanged(false);
  }
}

function deleteEnterprise(streetId, idx) {
  const s = state.streets.find((x) => x.id === streetId);
  if (s) {
    s.enterprises.splice(idx, 1);
    onStateChanged(true);
  }
}

function resizeImageFile(file, maxW, maxH, cb) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      cb(c.toDataURL('image/png'));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function pickImageFile(cb) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = () => { if (inp.files[0]) cb(inp.files[0]); };
  inp.click();
}

function uploadEntLogo(streetId, idx) {
  pickImageFile((file) => {
    resizeImageFile(file, 160, 80, (dataUrl) => {
      const s = state.streets.find((x) => x.id === streetId);
      if (s && s.enterprises[idx]) {
        s.enterprises[idx].logoDataUrl = dataUrl;
        onStateChanged(true);
      }
    });
  });
}

function clearEntLogo(streetId, idx) {
  const s = state.streets.find((x) => x.id === streetId);
  if (s && s.enterprises[idx]) {
    s.enterprises[idx].logoDataUrl = '';
    onStateChanged(true);
  }
}

function uploadBrandLogo() {
  pickImageFile((file) => {
    resizeImageFile(file, 512, 512, (dataUrl) => {
      state.meta.brandLogoDataUrl = dataUrl;
      onStateChanged(true);
    });
  });
}

function addCategory() {
  const palette = ['#8B5CF6', '#EC4899', '#10B981', '#F97316', '#3B82F6'];
  const id = 'cat_' + Date.now().toString(36);
  const color = palette[state.categories.length % palette.length];
  state.categories.push({ id, name: '新方向' + (state.categories.length + 1), color });
  onStateChanged(true);
}

function updateCategory(idx, key, val) {
  if (state.categories[idx]) {
    state.categories[idx][key] = val;
    onStateChanged(false);
  }
}

function deleteCategory(idx) {
  const removed = state.categories.splice(idx, 1)[0];
  const fallbackId = state.categories[0]?.id || '';
  if (removed) {
    for (const s of state.streets) {
      for (const e of s.enterprises || []) {
        if (e.categoryId === removed.id) e.categoryId = fallbackId;
      }
    }
  }
  onStateChanged(true);
}

function startAddStreet() {
  pickMode = { type: 'new-street' };
  renderStage();
}

function startReanchor(streetId) {
  pickMode = { type: 'reanchor', streetId };
  renderStage();
}

// SVG Coordinate Conversion & Drag Handling
function clientToSvg(clientX, clientY) {
  const svg = document.querySelector('#svg-stage svg');
  if (!svg) return [0, 0];
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return [0, 0];
  const res = pt.matrixTransform(ctm.inverse());
  return [Math.round(res.x * 10) / 10, Math.round(res.y * 10) / 10];
}

let dragInfo = null;
document.getElementById('svg-stage').addEventListener('pointerdown', (e) => {
  if (pickMode) {
    const [sx, sy] = clientToSvg(e.clientX, e.clientY);
    if (pickMode.type === 'new-street') {
      // Find district clicked if available
      const distEl = e.target.closest('[data-district]');
      const districtId = distEl?.getAttribute('data-district') || (filterDistrict !== 'ALL' ? filterDistrict : '01');
      const id = 'street-' + Date.now().toString(36);
      const boxX = sx < 960 ? Math.max(40, sx - 280) : Math.min(1650, sx + 70);
      const boxY = Math.max(170, Math.min(1000, sy - 40));
      state.streets.push({
        id,
        districtId,
        name: '新街道',
        anchor: [sx, sy],
        box: [Math.round(boxX), Math.round(boxY)],
        enterprises: [{ name: '深圳新合作企业有限公司', categoryId: state.categories[0]?.id || 'cat1', logoDataUrl: '' }],
      });
      selectedStreetId = id;
      pickMode = null;
      onStateChanged(true);
    } else if (pickMode.type === 'reanchor') {
      const s = state.streets.find((x) => x.id === pickMode.streetId);
      if (s) s.anchor = [sx, sy];
      pickMode = null;
      onStateChanged(true);
    }
    return;
  }

  const target = e.target.closest('[data-drag]');
  if (!target) return;
  const kind = target.getAttribute('data-drag');
  const [sx, sy] = clientToSvg(e.clientX, e.clientY);

  if (kind === 'box') {
    const sid = target.getAttribute('data-street-id');
    const s = state.streets.find((x) => x.id === sid);
    if (!s) return;
    selectedStreetId = sid;
    dragInfo = { kind: 'box', streetId: sid, startX: sx, startY: sy, orig: [...s.box] };
    renderSidebar();
  } else if (kind === 'anchor') {
    const sid = target.getAttribute('data-street-id');
    const s = state.streets.find((x) => x.id === sid);
    if (!s) return;
    selectedStreetId = sid;
    dragInfo = { kind: 'anchor', streetId: sid, startX: sx, startY: sy, orig: [...s.anchor] };
    renderSidebar();
  } else if (kind === 'pin') {
    const did = target.getAttribute('data-district');
    const d = MAP_ASSETS.districts.find((x) => x.id === did);
    const cur = state.districtPins[did] || d.defaultPin;
    dragInfo = { kind: 'pin', districtId: did, startX: sx, startY: sy, orig: [...cur] };
  }
});

window.addEventListener('pointermove', (e) => {
  if (!dragInfo) return;
  const [sx, sy] = clientToSvg(e.clientX, e.clientY);
  const dx = sx - dragInfo.startX;
  const dy = sy - dragInfo.startY;
  if (dragInfo.kind === 'box') {
    const s = state.streets.find((x) => x.id === dragInfo.streetId);
    if (s) s.box = [Math.round(dragInfo.orig[0] + dx), Math.round(dragInfo.orig[1] + dy)];
  } else if (dragInfo.kind === 'anchor') {
    const s = state.streets.find((x) => x.id === dragInfo.streetId);
    if (s) s.anchor = [Math.round(dragInfo.orig[0] + dx), Math.round(dragInfo.orig[1] + dy)];
  } else if (dragInfo.kind === 'pin') {
    state.districtPins[dragInfo.districtId] = [
      Math.round((dragInfo.orig[0] + dx) * 10) / 10,
      Math.round((dragInfo.orig[1] + dy) * 10) / 10,
    ];
  }
  renderStage();
});

window.addEventListener('pointerup', () => {
  if (dragInfo) {
    dragInfo = null;
    saveState();
  }
});

// Exports & Imports
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportSVG() {
  const svgStr = renderLayoutSVG(state, MAP_ASSETS, DEFAULT_BRAND_LOGO, { interactive: false });
  const name = (state.meta?.title || '鹏企创新先锋营校企合作布局') + '.svg';
  downloadBlob(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), name);
}

function exportPNG() {
  const svgStr = renderLayoutSVG(state, MAP_ASSETS, DEFAULT_BRAND_LOGO, { interactive: false });
  const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 3840; c.height = 2400;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 3840, 2400);
    c.toBlob((blob) => {
      const name = (state.meta?.title || '鹏企创新先锋营校企合作布局') + '.png';
      downloadBlob(blob, name);
    }, 'image/png');
  };
  img.src = svgUrl;
}

function exportJSON() {
  const jsonStr = JSON.stringify(state, null, 2);
  downloadBlob(new Blob([jsonStr], { type: 'application/json;charset=utf-8' }), 'enterprises-data.json');
}

function resetDefault() {
  if (!confirm('确定要恢复为默认示例数据吗？当前页面未导出的修改将被重置。')) return;
  state = clone(DEFAULT_DATA);
  selectedStreetId = state.streets[0]?.id || null;
  onStateChanged(true);
}

document.getElementById('import-json-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || !Array.isArray(parsed.streets)) throw new Error('JSON 格式不正确');
      state = parsed;
      selectedStreetId = state.streets[0]?.id || null;
      onStateChanged(true);
    } catch (err) {
      alert('导入失败：' + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

renderStage();
renderSidebar();
window.addEventListener('load', fitCanvas);
</script>
</body>
</html>
`;

const htmlOutPath = path.join(ROOT, 'layout-editor.html');
const indexOutPath = path.join(ROOT, 'index.html');
fs.writeFileSync(htmlOutPath, editorHtml, 'utf8');
fs.writeFileSync(indexOutPath, editorHtml, 'utf8');
console.log('Generated Editor:', htmlOutPath, 'and', indexOutPath);
