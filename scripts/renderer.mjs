// Pure JavaScript SVG renderer shared between Node build script and layout-editor.html.
// Must remain DOM-free and ES2020-compatible so it can be inlined directly into HTML.

export function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function estimateTextWidth(text, fontSize = 10.5) {
  let w = 0;
  for (const ch of String(text || '')) {
    const code = ch.charCodeAt(0);
    if (code > 0x2e80) {
      w += fontSize; // CJK full-width
    } else if (ch === ' ') {
      w += fontSize * 0.32;
    } else {
      w += fontSize * 0.58;
    }
  }
  return w;
}

export function computeStreetMetrics(street, data) {
  const showBar = data.meta?.showCategoryBar !== false;
  const barOffset = showBar ? 12 : 0;
  const logoW = 24;
  const logoGap = 5;
  const rightPad = 14;
  const nameFont = 10.5;
  const titleFont = 13;

  let maxEntW = 0;
  for (const ent of street.enterprises || []) {
    maxEntW = Math.max(maxEntW, estimateTextWidth(ent.name, nameFont));
  }
  const titleW = estimateTextWidth(street.name, titleFont) + 34;
  const contentW = barOffset + logoW + logoGap + maxEntW + rightPad;
  const barWidth = Math.max(152, Math.ceil(Math.max(contentW, titleW)));
  const count = (street.enterprises || []).length;
  const rowH = 18;
  const rowsHeight = Math.max(1, count) * rowH;
  return { barWidth, rowsHeight, rowH, barOffset, showBar };
}

export function renderLayoutSVG(data, mapAssets, brandLogoDataUrl, options = {}) {
  const { interactive = false, selectedStreetId = null } = options;
  const meta = data.meta || {};
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const catOrder = new Map(categories.map((c, idx) => [c.id, idx]));
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const showCategoryBar = meta.showCategoryBar !== false && categories.length > 0;
  const activeLogoUrl = meta.brandLogoDataUrl || brandLogoDataUrl || '';

  const fontStack =
    "'PingFang SC','Microsoft YaHei','Noto Sans SC','Source Han Sans SC','Hiragino Sans GB','Heiti SC',sans-serif";

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1920 1200" width="1920" height="1200" font-family="${fontStack}">`
  );

  // Defs: gradients, filters, clipPaths
  parts.push(`<defs>
    <linearGradient id="bg-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#BBE0F7"/>
      <stop offset="55%" stop-color="#D4ECFA"/>
      <stop offset="100%" stop-color="#E7F4FC"/>
    </linearGradient>
    <linearGradient id="header-band-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#69B5E4" stop-opacity="0.96"/>
      <stop offset="55%" stop-color="#8EC8EA" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#BBE0F7" stop-opacity="0"/>
    </linearGradient>
    <filter id="map-shadow" x="-6%" y="-6%" width="114%" height="118%">
      <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#7EAAC8" flood-opacity="0.28"/>
    </filter>
    <filter id="logo-shadow" x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#1E3A6E" flood-opacity="0.25"/>
    </filter>
    <filter id="cloud-blur" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="14"/>
    </filter>
    <clipPath id="brand-logo-clip">
      <circle cx="44" cy="44" r="43.5"/>
    </clipPath>
  </defs>`);

  // 1. Background & soft cloud/sea horizon textures
  parts.push(`<g id="layer-background">
    <rect x="0" y="0" width="1920" height="1200" fill="url(#bg-sky-grad)"/>
    <g filter="url(#cloud-blur)" opacity="0.45">
      <ellipse cx="260" cy="1080" rx="340" ry="95" fill="#F2F9FE"/>
      <ellipse cx="760" cy="1030" rx="280" ry="75" fill="#FFFFFF"/>
      <ellipse cx="1440" cy="940" rx="330" ry="90" fill="#F4FAFF"/>
      <ellipse cx="1710" cy="790" rx="240" ry="70" fill="#EDF7FE"/>
      <ellipse cx="1220" cy="860" rx="260" ry="65" fill="#FFFFFF"/>
      <ellipse cx="160" cy="720" rx="210" ry="65" fill="#F0F8FE"/>
    </g>
    <!-- Subtle geometric coastal wave accent in lower-right sea -->
    <path d="M 920,1200 Q 1180,1040 1480,1065 T 1920,990 L 1920,1200 Z" fill="#C7E4F6" opacity="0.32"/>
    <path d="M 0,1200 L 0,1080 Q 220,1020 460,1090 T 940,1135 L 940,1200 Z" fill="#CBE7F8" opacity="0.25"/>
  </g>`);

  // 2. Top Header (Title Left + Brand Lockup Right)
  const title = escapeXml(meta.title || '鹏企创新先锋营校企合作布局');
  const subtitle = escapeXml(meta.subtitle || 'University – Enterprise Cooperation Layout of Pengqi Innovation Pioneer Camp');
  const brandCn = escapeXml(meta.brandCn || '鹏 企 创 新 先 锋 营');
  const brandEn = escapeXml(meta.brandEn || 'PENGQI INNOVATION PIONEER CAMP');

  parts.push(`<g id="layer-header">
    <rect x="0" y="0" width="880" height="148" fill="url(#header-band-grad)"/>
    <text x="68" y="78" font-size="48" font-weight="700" fill="#FFFFFF" letter-spacing="1.5">${title}</text>
    <text x="70" y="112" font-size="16" font-weight="500" fill="#FFFFFF" opacity="0.95" letter-spacing="0.4">${subtitle}</text>
    <g id="brand-lockup" transform="translate(1392, 30)">
      ${
        activeLogoUrl
          ? `<g filter="url(#logo-shadow)">
               <image href="${activeLogoUrl}" x="0" y="0" width="88" height="88" clip-path="url(#brand-logo-clip)" preserveAspectRatio="xMidYMid slice"/>
               <circle cx="44" cy="44" r="43.5" fill="none" stroke="#DCE8F5" stroke-width="1.2"/>
             </g>`
          : `<circle cx="44" cy="44" r="43" fill="#0D3485" stroke="#DCE8F5" stroke-width="2"/>`
      }
      <text x="106" y="42" font-size="30" font-weight="700" fill="#0F3586" textLength="354" lengthAdjust="spacing">${brandCn}</text>
      <text x="106" y="71" font-size="12.5" font-weight="600" fill="#18479E" textLength="354" lengthAdjust="spacing">${brandEn}</text>
    </g>
  </g>`);

  // 3. Shenzhen 10-District Map Polygons
  parts.push(`<g id="layer-shenzhen-map" filter="url(#map-shadow)">`);
  for (const dist of mapAssets.districts) {
    parts.push(
      `  <g id="district-${dist.id}" data-district="${dist.id}" data-name="${escapeXml(dist.name)}">` +
        `<path d="${dist.path}" fill="${dist.color}" stroke="#FFFFFF" stroke-width="2.2" stroke-linejoin="round"/>` +
        `</g>`
    );
  }
  parts.push(`</g>`);

  // 4. District Number Pins (01 - 10)
  const pinsConfig = data.districtPins || {};
  parts.push(`<g id="layer-district-pins">`);
  for (const dist of mapAssets.districts) {
    const pos = pinsConfig[dist.id] || dist.defaultPin;
    const px = Number(pos[0]);
    const py = Number(pos[1]);
    const interactiveAttrs = interactive
      ? ` data-drag="pin" data-district="${dist.id}" style="cursor:grab"`
      : '';
    parts.push(`  <g id="pin-${dist.id}"${interactiveAttrs}>
    ${interactive ? `<circle cx="${px}" cy="${py - 14}" r="20" fill="transparent"/>` : ''}
    <line x1="${px}" y1="${py - 8.5}" x2="${px}" y2="${py}" stroke="#182235" stroke-width="1.6"/>
    <circle cx="${px}" cy="${py - 19}" r="10.5" fill="rgba(255,255,255,0.28)" stroke="#182235" stroke-width="1.6"/>
    <text x="${px}" y="${py - 18.7}" font-size="10.5" font-weight="700" fill="#182235" text-anchor="middle" dominant-baseline="central">${dist.id}</text>
    <circle cx="${px}" cy="${py}" r="4.6" fill="#182235"/>
    <circle cx="${px}" cy="${py}" r="2" fill="none" stroke="#FFFFFF" stroke-width="0.6" opacity="0.35"/>
  </g>`);
  }
  parts.push(`</g>`);

  // 5. Street Enterprise Callouts
  parts.push(`<g id="layer-callouts">`);
  for (const street of data.streets || []) {
    const rawEnts = Array.isArray(street.enterprises) ? street.enterprises : [];
    const sortedEnts = [...rawEnts].sort((a, b) => {
      const ia = catOrder.has(a.categoryId) ? catOrder.get(a.categoryId) : 999;
      const ib = catOrder.has(b.categoryId) ? catOrder.get(b.categoryId) : 999;
      return ia - ib;
    });

    const { barWidth, rowsHeight, rowH, barOffset, showBar } = computeStreetMetrics(
      { ...street, enterprises: sortedEnts },
      data
    );
    const [ax, ay] = street.anchor || [960, 600];
    const [bx, by] = street.box || [1000, 560];
    const count = sortedEnts.length;

    const anchorOnRight = ax > bx + barWidth * 0.5;
    let lineD;
    if (anchorOnRight) {
      const attachX = bx + barWidth;
      const elbowX = ax > attachX ? Math.max(attachX, ax - Math.abs(ay - by)) : attachX;
      lineD = `M ${ax},${ay} L ${elbowX},${by} L ${bx},${by}`;
    } else {
      const attachX = bx;
      const elbowX = ax < attachX ? Math.min(attachX, ax + Math.abs(ay - by)) : attachX;
      lineD = `M ${ax},${ay} L ${elbowX},${by} L ${bx + barWidth},${by}`;
    }

    const badgeX = anchorOnRight ? bx + barWidth - 11 : bx + 11;
    const titleX = anchorOnRight ? bx + barWidth - 25 : bx + 25;
    const titleAnchor = anchorOnRight ? 'end' : 'start';
    const isSelected = interactive && selectedStreetId === street.id;

    parts.push(
      `  <g id="${escapeXml(street.id)}" data-street-id="${escapeXml(street.id)}" data-district="${escapeXml(street.districtId || '')}">`
    );

    if (isSelected) {
      parts.push(
        `    <rect x="${bx - 6}" y="${by - 24}" width="${barWidth + 12}" height="${rowsHeight + 34}" rx="6" fill="rgba(37, 99, 235, 0.08)" stroke="#2563EB" stroke-width="1.5" stroke-dasharray="4 3"/>`
      );
    }

    // Leader line & anchor dot
    parts.push(`    <path d="${lineD}" fill="none" stroke="#182235" stroke-width="1.6" stroke-linejoin="round"/>`);
    parts.push(
      `    <circle cx="${ax}" cy="${ay}" r="3.4" fill="#182235"${
        interactive ? ` data-drag="anchor" data-street-id="${escapeXml(street.id)}" style="cursor:move"` : ''
      }/>`
    );
    if (interactive) {
      parts.push(
        `    <circle cx="${ax}" cy="${ay}" r="11" fill="transparent" data-drag="anchor" data-street-id="${escapeXml(street.id)}" style="cursor:move"/>`
      );
    }

    // Callout Box Group (draggable as a whole in editor)
    parts.push(
      `    <g${
        interactive ? ` data-drag="box" data-street-id="${escapeXml(street.id)}" style="cursor:grab"` : ''
      }>`
    );
    if (interactive) {
      parts.push(
        `      <rect x="${bx - 4}" y="${by - 22}" width="${barWidth + 8}" height="${rowsHeight + 30}" fill="transparent"/>`
      );
    }

    // Street title & count circle
    parts.push(
      `      <text x="${titleX}" y="${by - 6}" font-size="13" font-weight="700" fill="#182235" text-anchor="${titleAnchor}">${escapeXml(street.name)}</text>`
    );
    parts.push(`      <circle cx="${badgeX}" cy="${by}" r="8.5" fill="#182235"/>`);
    parts.push(
      `      <text x="${badgeX}" y="${by + 0.3}" font-size="10.5" font-weight="700" fill="#FFFFFF" text-anchor="middle" dominant-baseline="central">${count}</text>`
    );

    // Segmented category color bar
    const listTop = by + 7;
    if (showBar && showCategoryBar && sortedEnts.length > 0) {
      const runs = [];
      for (let i = 0; i < sortedEnts.length; i++) {
        const cid = sortedEnts[i].categoryId || '';
        if (runs.length === 0 || runs[runs.length - 1].cid !== cid) {
          runs.push({ cid, start: i, count: 1 });
        } else {
          runs[runs.length - 1].count += 1;
        }
      }
      for (const run of runs) {
        const cat = catMap.get(run.cid);
        const col = cat ? cat.color : '#CBD5E1';
        const segY = listTop + run.start * rowH + 1.5;
        const segH = run.count * rowH - 3;
        parts.push(
          `      <rect x="${bx + 1}" y="${segY}" width="7.5" height="${segH}" rx="1" fill="${escapeXml(col)}" stroke="#182235" stroke-width="0.75"/>`
        );
      }
    }

    // Enterprise rows
    const logoX = bx + barOffset;
    const textX = logoX + 29;
    for (let i = 0; i < sortedEnts.length; i++) {
      const ent = sortedEnts[i];
      const ry = listTop + i * rowH + 2;
      const cat = catMap.get(ent.categoryId);
      const accent = cat ? cat.color : '#64748B';

      parts.push(
        `      <rect x="${logoX}" y="${ry}" width="24" height="13" rx="1.5" fill="#FFFFFF" stroke="#B6C9DA" stroke-width="0.75"/>`
      );
      if (ent.logoDataUrl) {
        parts.push(
          `      <image href="${escapeXml(ent.logoDataUrl)}" x="${logoX + 1}" y="${ry + 1}" width="22" height="11" preserveAspectRatio="xMidYMid meet"/>`
        );
      } else {
        // Clean minimalist placeholder badge inside logo box
        parts.push(
          `      <rect x="${logoX + 3}" y="${ry + 3.5}" width="5" height="6" rx="1" fill="${escapeXml(accent)}"/>` +
            `<line x1="${logoX + 10.5}" y1="${ry + 5}" x2="${logoX + 20}" y2="${ry + 5}" stroke="#64748B" stroke-width="1.4" stroke-linecap="round"/>` +
            `<line x1="${logoX + 10.5}" y1="${ry + 8.5}" x2="${logoX + 17}" y2="${ry + 8.5}" stroke="#94A3B8" stroke-width="1.2" stroke-linecap="round"/>`
        );
      }
      parts.push(
        `      <text x="${textX}" y="${ry + 9.8}" font-size="10.5" font-weight="500" fill="#182235">${escapeXml(ent.name)}</text>`
      );
    }

    parts.push(`    </g>`);
    parts.push(`  </g>`);
  }
  parts.push(`</g>`);

  // 6. Bottom-Right Legend (All 10 District Pins + Category Color Blocks)
  parts.push(`<g id="layer-legend">`);
  const pinStartX = 1005;
  const pinEndX = 1845;
  const nDist = mapAssets.districts.length;
  const pinStep = nDist > 1 ? (pinEndX - pinStartX) / (nDist - 1) : 0;
  const legendPinY = 1068;

  for (let i = 0; i < nDist; i++) {
    const d = mapAssets.districts[i];
    const lx = Math.round((pinStartX + i * pinStep) * 10) / 10;
    parts.push(`  <g transform="translate(${lx}, ${legendPinY})">
    <line x1="0" y1="-9" x2="0" y2="0" stroke="#182235" stroke-width="1.6"/>
    <circle cx="0" cy="-20" r="10.5" fill="rgba(255,255,255,0.28)" stroke="#182235" stroke-width="1.6"/>
    <text x="0" y="-19.7" font-size="10.5" font-weight="700" fill="#182235" text-anchor="middle" dominant-baseline="central">${d.id}</text>
    <circle cx="0" cy="0" r="4.6" fill="#182235"/>
    <text x="0" y="21" font-size="13.5" font-weight="600" fill="#182235" text-anchor="middle">${escapeXml(d.name)}</text>
  </g>`);
  }

  if (showCategoryBar) {
    const catY = 1126;
    const catCount = categories.length;
    const catAreaStart = 1015;
    const catAreaWidth = 830;
    const itemWidth = Math.min(250, catAreaWidth / Math.max(1, catCount));
    const totalW = itemWidth * catCount;
    const catStartX = catAreaStart + (catAreaWidth - totalW) * 0.5 + 20;

    for (let i = 0; i < catCount; i++) {
      const cat = categories[i];
      const cx = Math.round((catStartX + i * itemWidth) * 10) / 10;
      parts.push(`  <g transform="translate(${cx}, ${catY})">
    <rect x="0" y="0" width="70" height="26" fill="${escapeXml(cat.color)}" stroke="#182235" stroke-width="1.5"/>
    <text x="84" y="18.5" font-size="17.5" font-weight="600" fill="#182235">${escapeXml(cat.name)}</text>
  </g>`);
    }
  }
  parts.push(`</g>`);

  parts.push(`</svg>`);
  return parts.join('\n');
}
