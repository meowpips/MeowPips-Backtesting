'use strict';
// Drawing menus stay inside the local replay chart; no hosted chart is involved.
(() => {
  const svg = paths => `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const anchors = points => points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.6" fill="var(--panel)"/>`).join('');
  const lineIcon = (path,points=[]) => svg(`<path d="${path}"/>`+anchors(points));
  const icons = {
    long: svg('<path d="M4 5h22M4 14h22M4 23h22M9 2v24M14 9h8M14 19h5"/><circle cx="9" cy="5" r="2" fill="var(--panel)"/><circle cx="9" cy="14" r="2" fill="var(--panel)"/><circle cx="9" cy="23" r="2" fill="var(--panel)"/>'),
    short: svg('<path d="M4 5h22M4 14h22M4 23h22M9 2v24M14 9h5M14 19h8"/><circle cx="9" cy="5" r="2" fill="var(--panel)"/><circle cx="9" cy="14" r="2" fill="var(--panel)"/><circle cx="9" cy="23" r="2" fill="var(--panel)"/>'),
    candles: svg('<path d="M5 5v19M13 2v21M21 4v21"/><path d="M3 10h4v8H3zM11 5h4v9h-4zM19 10h4v9h-4z"/>'),
    bars: svg('<path d="M4 15v10M10 9v13M16 3v15M22 6v18M2 18h4M8 12h4M14 7h4M20 10h4"/>'),
    ghost: svg('<path d="M3 20L8 15l5 2 5-9 7 3M5 12v12M11 9v12M17 3v14M23 5v13"/><path d="M3 17h4M9 14h4M15 8h4M21 10h4"/>'),
    sector: svg('<path d="M5 23V4a19 19 0 0119 19zM5 4l19 19"/><circle cx="5" cy="4" r="2" fill="var(--panel)"/><circle cx="5" cy="23" r="2" fill="var(--panel)"/><circle cx="24" cy="23" r="2" fill="var(--panel)"/>'),
    volume: svg('<path d="M6 2v24M6 5h11v3H6M6 11h18v3H6M6 17h13v3H6M6 23h8"/><circle cx="6" cy="5" r="2" fill="var(--panel)"/>'),
    vwap: svg('<path d="M3 21l6-7 5 3 5-11 6 4M6 7v16M12 5v16M18 2v15M24 4v15"/>'),
    price: svg('<path d="M6 3v22M3 6l3-3 3 3M3 22l3 3 3-3M11 4h13M11 24h13M14 8h9v12h-9z"/>'),
    date: svg('<path d="M3 22h22M6 19l-3 3 3 3M22 19l3 3-3 3M4 3v13M24 3v13M8 6h12v9H8z"/>'),
    range: svg('<path d="M4 6h20v18H4zM4 2v24M2 6h24M8 3l-4 3 4 3M20 3l4 3-4 3M1 10l3-4 3 4M1 20l3 4 3-4"/>'),
    pattern: svg('<path d="M4 22L8 5l6 12L21 3l3 19-10-5z"/><circle cx="4" cy="22" r="2"/><circle cx="8" cy="5" r="2"/><circle cx="14" cy="17" r="2"/><circle cx="21" cy="3" r="2"/><circle cx="24" cy="22" r="2"/>')
  };
  icons.long=svg('<path d="M3 5h23M3 15h10M3 24h23M7 2v25M14 9v4h4M14 19h10"/>'+anchors([[7,5],[7,15],[7,24]]));
  icons.short=svg('<path d="M3 5h23M3 15h10M3 24h23M7 2v25M14 9h10M18 18h-3a1 1 0 000 2h2a1 1 0 010 2h-3"/>'+anchors([[7,5],[7,15],[7,24]]));
  let favorites;
  try { favorites = new Set(JSON.parse(localStorage.getItem('meowpips-tool-favorites') || '["long-position","short-position","fixed-range-volume-profile"]')); } catch { favorites = new Set(); }
  const group = document.querySelector('#longPositionTool').closest('details');
  group.classList.add('forecast-group');
  group.querySelector('summary').innerHTML = icons.volume + '<small>‹</small>';
  group.querySelector('summary').setAttribute('aria-label','Forecasting and measurement tools');
  const menu = group.querySelector('.tool-menu');
  menu.classList.add('forecast-menu');
  menu.replaceChildren();
  const sections = [
    ['FORECASTING', [['long-position','Long position','long'],['short-position','Short position','short'],['position-forecast','Position forecast','candles'],['bar-pattern','Bars pattern','bars'],['ghost-feed','Ghost feed','ghost'],['sector','Sector','sector']]],
    ['VOLUME-BASED', [['anchored-vwap','Anchored VWAP','vwap'],['fixed-range-volume-profile','Fixed range volume profile','volume'],['anchored-volume-profile','Anchored volume profile','volume']]],
    ['MEASURERS', [['price-range','Price range','price'],['date-range','Date range','date'],['date-and-price-range','Date and price range','range']]]
  ];
  for (const [heading, tools] of sections) {
    const section = document.createElement('section');
    section.className = 'forecast-section';
    const title = document.createElement('div'); title.className='forecast-heading'; title.textContent=heading; section.append(title);
    for (const [kind,label,icon] of tools) {
      const row=document.createElement('div'); row.className='forecast-row';
      const button=document.createElement('button');button.dataset.tool=kind;button.title=label;button.setAttribute('aria-label',label);
      if(kind==='long-position')button.id='longPositionTool';if(kind==='short-position')button.id='shortPositionTool';
      button.innerHTML=icons[icon]+'<span>'+label+'</span>';
      const star=document.createElement('button');star.className='tool-favorite';star.type='button';
      const update=()=>{star.textContent=favorites.has(kind)?'★':'☆';star.setAttribute('aria-pressed',String(favorites.has(kind)));star.setAttribute('aria-label',(favorites.has(kind)?'Unfavorite ':'Favorite ')+label);};
      update();star.onclick=()=>{favorites.has(kind)?favorites.delete(kind):favorites.add(kind);localStorage.setItem('meowpips-tool-favorites',JSON.stringify([...favorites]));update();renderFavorites();};
      row.append(button,star);section.append(row);
    }
    menu.append(section);
  }
  const fib=document.querySelector('summary[aria-label="Fibonacci drawing tools"]').closest('details');
  const patterns=document.createElement('details');patterns.className='tool-group';
  patterns.innerHTML='<summary title="Patterns" aria-label="Pattern drawing tools">'+icons.pattern+'<small>▸</small></summary><div class="tool-menu"><span>PATTERNS</span>'+[['xabcd-pattern','XABCD pattern'],['abcd-pattern','ABCD pattern'],['head-and-shoulders','Head and shoulders'],['elliott-impulse','Elliott impulse wave']].map(([k,n])=>'<button data-tool="'+k+'"><b>'+n+'</b></button>').join('')+'</div>';
  fib.after(patterns);patterns.after(group);
  const shapes=document.querySelector('summary[aria-label="Shapes drawing tools"]');
  shapes.innerHTML=svg('<path d="M3 22c3-1 2-6 6-6 3 0 3 3 7 1l9-10-3-3-9 11M4 22c5 1 7-2 6-6"/>')+'<small>▸</small>';
  const annotations=document.querySelector('summary[aria-label="Text drawing tools"]').closest('details');
  const symbols=document.createElement('details');symbols.className='tool-group';
  symbols.innerHTML='<summary title="Icons" aria-label="Icon drawing tools">'+svg('<circle cx="14" cy="14" r="11"/><path d="M9 17q5 6 10 0M9 10h.1M19 10h.1"/>')+'<small>▸</small></summary><div class="tool-menu"><span>ICONS</span><button data-tool="font-icon"><b>Emoji / symbol</b></button></div>';
  annotations.after(symbols);
  const toolIcon = kind => {
    const lineIcons={
      'trend-line':()=>lineIcon('M5 23L23 5',[[5,23],[23,5]]),
      'ray':()=>lineIcon('M4 24L25 3',[[6,22],[18,10]]),
      'extended-line':()=>lineIcon('M2 26L26 2',[[9,19],[19,9]]),
      'info-line':()=>svg('<path d="M4 24L24 4"/>'+anchors([[6,22],[22,6]])+'<path d="M19 17v7M19 13v.2"/>'),
      'trend-angle':()=>svg('<path d="M4 24L24 4M4 24h22M15 24a11 11 0 00-3-8"/>'+anchors([[4,24],[24,4]])),
      'horizontal-line':()=>lineIcon('M2 14h24',[[7,14],[21,14]]),
      'horizontal-ray':()=>lineIcon('M5 14h21',[[5,14]]),
      'vertical-line':()=>lineIcon('M14 3v22',[[14,10],[14,18]]),
      'parallel-channel':()=>lineIcon('M3 17L23 5M5 25L25 13M4 21L24 9',[[3,17],[23,5],[5,25]]),
      'regression-trend':()=>svg('<path d="M3 17L23 5L25 13L5 25zM4 21L24 9"/><path d="M8 16v5M13 12v5M18 9v5"/>'),
      'flat-top-bottom':()=>lineIcon('M3 22L25 11M3 5h22',[[3,22],[25,11],[3,5]]),
      'disjoint-channel':()=>lineIcon('M3 12L25 4M3 20L25 25M3 16L25 14',[[3,12],[25,4],[3,20],[25,25]]),
      'pitchfork':()=>lineIcon('M3 25L23 3M9 25L26 7M3 15L18 15M11 25L26 10',[[3,25],[9,17],[16,23]]),
      'schiff-pitchfork':()=>lineIcon('M2 23L22 3M8 26L27 7M2 16L17 16M11 26L27 10',[[4,22],[10,16],[17,23]]),
      'modified-schiff-pitchfork':()=>lineIcon('M2 24L22 4M9 26L27 8M3 17L18 17M13 26L27 12',[[3,23],[11,16],[18,23]]),
      'inside-pitchfork':()=>lineIcon('M4 25L24 3M10 26L27 7M4 17L18 17M13 25L27 10',[[4,25],[9,14],[20,21]]),
      'brush':()=>svg('<path d="M4 23c5 1 9-2 9-6 0-3-5-4-7-1-1 2 0 5-2 7zM12 16L23 4M15 17L26 5M22 3l4 3"/>'),
      'highlighter':()=>svg('<path d="M4 21l6-8 7 7-8 6zM11 14L21 4l6 6-10 10M4 21l5 5M2 26h12"/>'),
      'path':()=>lineIcon('M4 23L9 7l10 10 6-13',[[4,23],[9,7],[19,17],[25,4]]),
      'polyline':()=>lineIcon('M4 23L8 6l12-2 5 17-12-5z',[[4,23],[8,6],[20,4],[25,21],[13,16]]),
      'curve':()=>lineIcon('M4 24Q10 2 24 4',[[4,24],[11,9],[24,4]]),
      'double-curve':()=>lineIcon('M4 24C22 28 2 1 24 4',[[4,24],[10,20],[18,8],[24,4]]),
      'arc':()=>lineIcon('M4 23Q14 0 24 23',[[4,23],[14,12],[24,23]]),
      'rectangle':()=>lineIcon('M4 4h20v20H4z',[[4,4],[24,4],[4,24],[24,24]]),
      'rotated-rectangle':()=>lineIcon('M14 3L25 14 14 25 3 14z',[[14,3],[25,14],[14,25],[3,14]]),
      'triangle':()=>lineIcon('M4 24L7 4l17 20z',[[4,24],[7,4],[24,24]]),
      'circle':()=>svg('<circle cx="14" cy="14" r="10"/>'+anchors([[14,14],[24,14]])),
      'ellipse':()=>svg('<ellipse cx="14" cy="14" rx="12" ry="8"/>'+anchors([[2,14],[26,14],[14,6]])),
      'comment':()=>svg('<rect x="3" y="6" width="22" height="16" rx="7"/><path d="M8 22l-4 4v-7"/>'),
      'callout':()=>svg('<path d="M3 4h22v15H12L3 25z"/>'),
      'fib-retracement':()=>lineIcon('M3 4h22M3 10h22M3 16h22M3 24h22',[[6,4],[20,24]]),
      'trend-based-fib-extension':()=>lineIcon('M3 24L10 12l7 8M10 4h16M10 9h16M17 15h9',[[3,24],[10,12],[17,20]])
    };
    if(lineIcons[kind])return lineIcons[kind]();
    const specific={
      'fib-retracement':'M3 4h22M3 10h22M3 16h22M3 24h22M6 24L23 4',
      'fib-time-zone':'M3 3v22M7 3v22M12 3v22M20 3v22M25 3v22',
      'trend-based-fib-time':'M4 4v20M10 4v20M20 4v20M25 4v20M4 20L10 7l10 9',
      'fib-spiral':'M14 14c-3-4-6 1-2 4 5 4 11-3 7-9C12-1 0 6 3 17c3 12 20 12 24-1',
      'fib-channel':'M3 17L24 4M3 22L24 9M8 25L24 14M16 25l8-5',
      'fib-speed-resistance-fan':'M3 25V3M3 25h22M3 25L24 4M3 25l21-13M3 25l21-6',
      'gann-box':'M4 4h20v20H4zM4 10h20M4 17h20M10 4v20M17 4v20',
      'gann-square-fixed':'M4 4h20v20H4zM4 4l20 20M4 24L24 4M4 14h20M14 4v20',
      'gann-square':'M4 4h20v20H4zM4 4l20 20M4 24L24 4M4 10h20M4 18h20M10 4v20M18 4v20',
      'gann-fan':'M3 25V3M3 25h22M3 25L8 3M3 25L15 3M3 25L24 3M3 25l21-13M3 25l21-6',
      'text':'M5 5h18M14 5v20M10 25h8',
      'note':'M5 3h18v18H5zM14 21v5M8 7h12M14 7v10',
      'price-note':'M5 3h18v18H5zM14 21v5M17 7h-5c-4 0-4 5 0 5h3c4 0 4 5 0 5h-5M14 5v14',
      'pin':'M14 25s-9-10-9-15a9 9 0 0118 0c0 5-9 15-9 15zM11 10a3 3 0 106 0 3 3 0 00-6 0',
      'table':'M3 4h22v20H3zM3 10h22M3 17h22M10 4v20M18 4v20',
      'price-label':'M4 4h20v17H10l-6 5zM9 9h10M9 14h6',
      'flag-mark':'M5 26V3M5 4c8-5 10 6 19 0v13c-9 6-11-5-19 0',
      'signpost':'M14 27v-7M5 3h18v15H5zM9 8h10M14 5v10',
      'image':'M3 4h22v20H3zM3 21l7-9 5 6 4-4 6 7M18 9h.1',
      'rectangle':'M4 4h20v20H4z',
      'rotated-rectangle':'M14 2L26 14 14 26 2 14z',
      'triangle':'M4 24L8 4l16 20z',
      'arrow-mark-up':'M14 3L3 15h7v10h8V15h7z',
      'arrow-mark-down':'M14 25L3 13h7V3h8v10h7z',
      'arrow-marker':'M3 25L13 4l1 10 11 1z',
      'cyclic-lines':'M4 3v22M11 3v22M18 3v22M25 3v22',
      'time-cycles':'M2 22q4-20 8 0q4-20 8 0q4-20 8 0',
      'sine-line':'M2 14q5-22 12 0t12 0',
      'head-and-shoulders':'M2 24l3-12 4 8 5-17 5 17 4-8 3 12',
      'triangle-pattern':'M3 3l6 20 6-14 5 14 5-9M3 3l22 11M9 23h11',
      'abcd-pattern':'M3 23L10 4l7 15 8-16',
      'xabcd-pattern':'M3 23L8 4l6 16 6-9 5 12M3 23l11-3L8 4l17 19',
      'cypher-pattern':'M3 23L8 10l6 8 5-15 6 19M3 23l16-20M8 10l17 12',
      'three-drives-pattern':'M2 25l4-11 4 5 4-14 5 8 5-11',
      'elliott-impulse':'M2 24l4-10 4 6 6-17 4 7 6-9',
      'elliott-correction':'M2 4l7 17 7-12 10 17',
      'elliott-triangle':'M2 4l7 19 5-13 5 10 6-7',
      'elliott-double-combo':'M2 6l5 16 7-13 6 14 6-18',
      'elliott-triple-combo':'M2 6l4 16 5-13 5 14 4-16 6 15'
    };
    const patternPoints={
      'xabcd-pattern':[[3,23],[8,4],[14,20],[20,11],[25,23]],'cypher-pattern':[[3,23],[8,10],[14,18],[19,3],[25,22]],
      'abcd-pattern':[[3,23],[10,4],[17,19],[25,3]],'head-and-shoulders':[[2,24],[5,12],[9,20],[14,3],[19,20],[23,12],[26,24]],
      'triangle-pattern':[[3,3],[9,23],[15,9],[20,23],[25,14]],'three-drives-pattern':[[2,25],[6,14],[10,19],[14,5],[19,13],[24,2]],
      'elliott-impulse':[[2,24],[6,14],[10,20],[16,3],[20,10],[26,1]],'elliott-correction':[[2,4],[9,21],[16,9],[26,26]],
      'elliott-triangle':[[2,4],[9,23],[14,10],[19,20],[25,13]],'elliott-double-combo':[[2,6],[7,22],[14,9],[20,23],[26,5]],
      'elliott-triple-combo':[[2,6],[6,22],[11,9],[16,23],[20,7],[26,22]]
    };
    if(specific[kind])return svg('<path d="'+specific[kind]+'"/>'+anchors(patternPoints[kind]||[]));
    if(kind==='fib-circles')return svg('<circle cx="14" cy="14" r="3"/><circle cx="14" cy="14" r="7"/><circle cx="14" cy="14" r="12"/>');
    if(['fib-speed-resistance-arcs','fib-wedge'].includes(kind))return svg('<path d="M3 25a7 7 0 017-7M3 25a14 14 0 0114-14M3 25a22 22 0 0122-22M3 25h22M3 25V3"/>');
    if(kind.includes('fib') || kind.includes('gann') || kind==='pitchfan') return svg('<path d="M4 24V4M4 24h21M4 24L24 4M4 24L24 11M4 24L24 18M4 8h20M4 15h20M4 21h20"/>');
    if(kind.includes('pattern') || kind.includes('elliott') || kind.includes('cycle')) return icons.pattern;
    if(kind.includes('pitchfork')) return svg('<path d="M3 24L20 3M9 24L26 3M3 15L20 15M13 24L26 8"/>');
    if(kind.includes('channel') || kind==='regression-trend' || kind==='flat-top-bottom') return svg('<path d="M3 15L24 4M3 24L24 13M3 19L24 8M5 14v9M22 5v9"/>');
    if(kind.includes('horizontal')) return svg('<path d="M3 14h22"/><circle cx="5" cy="14" r="2" fill="var(--panel)"/>');
    if(kind==='vertical-line') return svg('<path d="M14 3v22"/><circle cx="14" cy="14" r="2" fill="var(--panel)"/>');
    if(kind==='cross-line') return svg('<path d="M14 3v22M3 14h22"/>');
    if(['trend-line','ray','extended-line','info-line','trend-angle'].includes(kind)) return svg('<path d="M3 25L25 3"/><circle cx="7" cy="21" r="2" fill="var(--panel)"/><circle cx="21" cy="7" r="2" fill="var(--panel)"/>');
    if(kind.includes('arrow')) return svg('<path d="M4 24L24 4M14 4h10v10"/>');
    if(['brush','highlighter','curve','double-curve','arc','path','polyline'].includes(kind)) return svg('<path d="M3 24C6 2 13 24 18 7S25 5 25 3"/><circle cx="3" cy="24" r="2"/><circle cx="25" cy="3" r="2"/>');
    if(['circle','ellipse'].includes(kind)) return svg('<ellipse cx="14" cy="14" rx="11" ry="9"/>');
    if(kind==='triangle')return icons.sector;
    if(['rectangle','rotated-rectangle','table','image'].includes(kind))return svg('<rect x="4" y="4" width="20" height="20"/><path d="M4 11h20M11 4v20"/>');
    if(kind==='text')return svg('<path d="M5 5h18M14 5v20M10 25h8"/>');
    return svg('<path d="M4 4h20v16H11l-6 5v-5H4z"/><path d="M8 9h12M8 14h8"/>');
  };
  function populate(target, sections, width=240) {
    const menu=target.querySelector('.tool-menu');menu.className='tool-menu forecast-menu reference-menu';menu.style.width=width+'px';menu.style.minWidth=width+'px';menu.replaceChildren();
    for(const [heading,tools] of sections){
      const section=document.createElement('section');section.className='forecast-section';
      const caption=document.createElement('div');caption.className='forecast-heading';caption.textContent=heading;section.append(caption);
      for(const [kind,label,shortcut] of tools){
        const row=document.createElement('div');row.className='forecast-row';
        const button=document.createElement('button');button.dataset.tool=kind;button.setAttribute('aria-label',label);button.title=label;button.innerHTML=toolIcon(kind)+'<span>'+label+'</span>'+(shortcut?'<kbd>'+shortcut+'</kbd>':'');
        const star=document.createElement('button');star.className='tool-favorite';star.type='button';
        const update=()=>{star.textContent=favorites.has(kind)?'★':'☆';star.setAttribute('aria-pressed',String(favorites.has(kind)));star.setAttribute('aria-label',(favorites.has(kind)?'Unfavorite ':'Favorite ')+label);};
        update();star.onclick=()=>{favorites.has(kind)?favorites.delete(kind):favorites.add(kind);localStorage.setItem('meowpips-tool-favorites',JSON.stringify([...favorites]));update();renderFavorites();};
        row.append(button,star);section.append(row);
      }menu.append(section);
    }
  }
  populate(document.querySelector('summary[aria-label="Lines drawing tools"]').closest('details'),[
    ['LINES',[['trend-line','Trendline','Alt + T'],['ray','Ray'],['info-line','Info line'],['extended-line','Extended line'],['trend-angle','Trend angle'],['horizontal-line','Horizontal line','Alt + H'],['horizontal-ray','Horizontal ray','Alt + J'],['vertical-line','Vertical line','Alt + V'],['cross-line','Crossline','Alt + C']]],
    ['CHANNELS',[['parallel-channel','Parallel channel'],['regression-trend','Regression trend'],['flat-top-bottom','Flat top/bottom'],['disjoint-channel','Disjoint channel']]],
    ['PITCHFORKS',[['pitchfork','Pitchfork'],['schiff-pitchfork','Schiff pitchfork'],['modified-schiff-pitchfork','Modified Schiff pitchfork'],['inside-pitchfork','Inside pitchfork']]]
  ],280);
  populate(fib,[['FIBONACCI',[['fib-retracement','Fib retracement','Alt + F'],['trend-based-fib-extension','Trend-based fib extension'],['fib-channel','Fib channel'],['fib-time-zone','Fib time zone'],['fib-speed-resistance-fan','Fib speed resistance fan'],['trend-based-fib-time','Trend-based fib time'],['fib-circles','Fib circles'],['fib-spiral','Fib spiral'],['fib-speed-resistance-arcs','Fib speed resistance arcs'],['fib-wedge','Fib wedge'],['pitchfan','Pitchfan']]],['GANN',[['gann-box','Gann box'],['gann-square-fixed','Gann square fixed'],['gann-square','Gann square'],['gann-fan','Gann fan']]]],288);
  populate(patterns,[['CHART PATTERNS',[['xabcd-pattern','XABCD pattern'],['cypher-pattern','Cypher pattern'],['head-and-shoulders','Head and shoulders'],['abcd-pattern','ABCD pattern'],['triangle-pattern','Triangle pattern'],['three-drives-pattern','Three drives pattern']]],['ELLIOTT WAVES',[['elliott-impulse','Elliott impulse wave (1·2·3·4·5)'],['elliott-correction','Elliott correction wave (A·B·C)'],['elliott-triangle','Elliott triangle wave (A·B·C·D·E)'],['elliott-double-combo','Elliott double combo wave (W·X·Y)'],['elliott-triple-combo','Elliott triple combo wave (W·X·Y·X·Z)']]],['CYCLES',[['cyclic-lines','Cyclic lines'],['time-cycles','Time cycles'],['sine-line','Sine line']]]],364);
  populate(shapes.closest('details'),[['BRUSHES',[['brush','Brush'],['highlighter','Highlighter']]],['ARROWS',[['arrow-marker','Arrow marker'],['arrow','Arrow'],['arrow-mark-up','Arrow mark up'],['arrow-mark-down','Arrow mark down']]],['SHAPES',[['rectangle','Rectangle','Alt + Shift + R'],['rotated-rectangle','Rotated rectangle'],['path','Path'],['circle','Circle'],['ellipse','Ellipse'],['polyline','Polyline'],['triangle','Triangle'],['arc','Arc'],['curve','Curve'],['double-curve','Double curve']]]],288);
  populate(annotations,[['TEXT AND NOTES',[['text','Text'],['note','Note'],['price-note','Price note'],['pin','Pin'],['table','Table'],['callout','Callout'],['comment','Comment'],['price-label','Price label'],['signpost','Signpost'],['flag-mark','Flag mark']]],['CONTENT',[['image','Image'],['text','Post (local note)'],['note','Idea (local note)']]]],224);
  const railIcons=[['Lines drawing tools',toolIcon('trend-line')],['Fibonacci drawing tools',toolIcon('fib-retracement')],['Pattern drawing tools',toolIcon('xabcd-pattern')],['Forecasting and measurement tools',icons.long],['Text drawing tools',toolIcon('text')]];
  for(const [label,markup]of railIcons)document.querySelector('summary[aria-label="'+label+'"]').innerHTML=markup+'<small>‹</small>';
  document.querySelector('[data-tool="cursor"]').innerHTML=svg('<path d="M14 2v8M14 18v8M2 14h8M18 14h8"/>');
  document.querySelector('summary[aria-label="Measure drawing tools"]').innerHTML=svg('<path d="M3 20L20 3l5 5L8 25zM6 17l3 3M9 14l2 2M12 11l3 3M15 8l2 2M18 5l3 3"/>');
  document.querySelectorAll('.drawing-toolbar svg').forEach(icon=>icon.setAttribute('stroke-width','1'));
  const catalog=document.querySelector('summary[aria-label="All drawing tools"]').closest('details');catalog.classList.add('rail-catalog');document.querySelector('.drawing-toolbar').append(catalog);
  catalog.querySelector('summary').innerHTML=svg('<path d="M14 2l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z"/>');
  const emojiMenu=symbols.querySelector('.tool-menu');emojiMenu.className='tool-menu emoji-picker';emojiMenu.replaceChildren();
  const categories=[
    ['☺','SMILES & PEOPLE','😀 😃 😄 😁 😆 😅 😂 🤣 🥲 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 👾 🤖 🎃 😺 😸 😹 😻 😼 😽 🙀 😿 😾 👋 🤚 🖐️ ✋ 🖖 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏'],
    ['♧','ANIMALS & NATURE','🐱 🐈 🐶 🐕 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🦉 🦋 🐝 🐞 🌱 🌲 🌴 🌵 🌷 🌹 🌻 🌞 🌝 🌙 ⭐ 🌟 ✨ ⚡ 🔥 🌈 ☀️ ☁️ ❄️ 💧'],
    ['♜','FOOD & DRINK','🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥑 🥦 🥕 🌽 🍞 🥐 🧀 🍳 🍕 🍔 🍟 🌮 🍣 🍜 🍰 🍩 🍪 🍫 ☕ 🍵 🥤 🍺 🍷'],
    ['⚽','ACTIVITY','⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🏆 🥇 🥈 🥉 🎯 🎮 🎲 🎨 🎭 🎸 🎹 🎤 🎧'],
    ['♧','TRAVEL & PLACES','🚀 ✈️ 🚁 🚂 🚗 🚕 🚌 🏎️ 🚲 🚢 ⛵ 🗺️ 🗽 🗼 🏰 🏠 🏢 🏔️ 🌋 🏖️ 🏝️ 🌅 🌇'],
    ['♙','OBJECTS','💡 🔦 🕯️ 💰 💵 💎 ⚖️ 🔧 🔨 ⚙️ 🧲 📈 📉 📊 📌 📍 📝 📖 📅 ⏰ 🔔 🔑 🔒'],
    ['♡','SYMBOLS','❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💯 ✅ ❌ ❗ ❓ ⚠️ ⛔ 🚫 ♻️ 🔴 🟢 🔵 🟡 🟠 🟣 ⚫ ⚪ ⬆️ ⬇️ ⬅️ ➡️ ↗️ ↘️ ⭐ ★'],
    ['⚑','FLAGS','🏁 🚩 🏳️ 🏴 🇺🇸 🇬🇧 🇪🇺 🇮🇳 🇯🇵 🇨🇦 🇦🇺 🇨🇭 🇩🇪 🇫🇷 🇧🇷 🇸🇬 🇦🇪']
  ];
  const cats=document.createElement('div');cats.className='emoji-categories';const title=document.createElement('div');title.className='forecast-heading';const grid=document.createElement('div');grid.className='emoji-grid';
  const modes=document.createElement('div');modes.className='emoji-modes';let category=0,mode='Emojis';
  function render(){title.textContent=mode==='Icons'?'ICONS':mode==='Stickers'?'STICKERS':categories[category][1];grid.replaceChildren();const glyphs=mode==='Icons'?'★ ☆ ✓ ✕ + − ↑ ↓ ← → ↗ ↘ ⚑ ⚠ ♡ ● ○ ■ □ ◆ ◇ △ ▽ ☀ ☁ ☂ ⚡ ⚙ ⌛ ⌂ ♬'.split(' '):categories[category][2].split(' ');for(const glyph of glyphs){const button=document.createElement('button');button.dataset.tool='font-icon';button.dataset.glyph=glyph;button.className=mode==='Stickers'?'emoji sticker':'emoji';button.textContent=glyph;button.setAttribute('aria-label','Place '+glyph);grid.append(button);}cats.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===category));modes.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.textContent===mode));document.dispatchEvent(new Event('drawing-picker-updated'));}
  categories.forEach(([icon,label],i)=>{const button=document.createElement('button');button.textContent=icon;button.title=label;button.setAttribute('aria-label',label);button.onclick=()=>{category=i;render();};cats.append(button);});
  for(const name of ['Emojis','Stickers','Icons']){const button=document.createElement('button');button.textContent=name;button.onclick=()=>{mode=name;render();};modes.append(button);}
  emojiMenu.append(cats,title,grid,modes);render();
  const favoritePanel=document.createElement('div');favoritePanel.id='favoriteTools';favoritePanel.setAttribute('aria-label','Favorite drawing tools');
  favoritePanel.innerHTML='<button id="favoritesDrag" aria-label="Move favorite tools" title="Drag to move · double-click to reset">'+svg('<path d="M11 8h.1M17 8h.1M11 14h.1M17 14h.1M11 20h.1M17 20h.1"/>')+'</button><div id="favoriteToolButtons"></div>';
  document.body.append(favoritePanel);
  const toggle=document.createElement('button');toggle.id='toggleFavorites';toggle.title='Show / hide favorite drawing tools';toggle.setAttribute('aria-label','Show favorite drawing tools');toggle.setAttribute('aria-pressed','true');toggle.innerHTML=svg('<path d="M14 2l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z"/>');document.querySelector('.drawing-toolbar').append(toggle);
  catalog.querySelector('summary').innerHTML=svg('<rect x="4" y="4" width="8" height="8"/><rect x="16" y="4" width="8" height="8"/><rect x="4" y="16" width="8" height="8"/><rect x="16" y="16" width="8" height="8"/>');catalog.classList.remove('rail-catalog');toggle.className='rail-catalog';
  let favoritesVisible=localStorage.getItem('meowpips-favorites-visible')!=='false';
  toggle.onclick=()=>{favoritesVisible=!favoritesVisible;localStorage.setItem('meowpips-favorites-visible',String(favoritesVisible));renderFavorites();};
  function renderFavorites(){
    const target=document.getElementById('favoriteToolButtons');if(!target)return;target.replaceChildren();
    for(const kind of favorites){const source=[...document.querySelectorAll('.tool-menu [data-tool]')].find(b=>b.dataset.tool===kind);if(!source)continue;const b=document.createElement('button');b.dataset.tool=kind;b.title=source.getAttribute('aria-label')||kind;b.setAttribute('aria-label',b.title);const icon=source.querySelector('svg');b.innerHTML=icon?icon.outerHTML:toolIcon(kind);target.append(b);}
    document.getElementById('favoriteTools').hidden=!favoritesVisible||!target.children.length;document.getElementById('toggleFavorites').setAttribute('aria-pressed',String(favoritesVisible));
    document.dispatchEvent(new Event('drawing-picker-updated'));
  }
  renderFavorites();
})();
