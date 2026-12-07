'use strict';
const $ = id => document.getElementById(id);
function drawingTextEditor(title,initial=''){
  const dialog=$('drawingTextDialog'),form=$('drawingTextForm');
  $('drawingTextTitle').textContent=title;$('drawingTextValue').value=initial;
  return new Promise(resolve=>{let value=null;form.onsubmit=e=>{e.preventDefault();value=$('drawingTextValue').value;dialog.close();};$('drawingTextCancel').onclick=()=>dialog.close();dialog.onclose=()=>resolve(value);dialog.showModal();$('drawingTextValue').focus();});
}
ReplayChart.editText=drawingTextEditor;
const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const price = n => n == null ? '—' : n.toFixed(5);
const stamp = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
let sessionId, sessionRevision;
let engine, chart, timeframe = 5, side = 'buy', tab = 'positions', timer, editId, selectedDrawing, drawingIds = [], indicators = [], saveTimer, toastTimer;
let loadedSession = null, dataSignature, updatingLines = false;
let draftActive = false;
let levelLabelOffsets = {};
let stayDrawing=false,lastDrawingTool=null;
let theme='dark', drawingsLocked=false, drawingsHidden=false, magnetMode=false;
let chartPreferences={style:'candle_solid',grid:true,crosshair:true,up:'#39ff14',down:'#ff0055'};
try{theme=localStorage.getItem('meowpips-theme')==='light'?'light':'dark';chartPreferences={...chartPreferences,...JSON.parse(localStorage.getItem('meowpips-chart-preferences')||'{}')};}catch{}
document.documentElement.dataset.theme=theme;
function applyAppearance(){
  const light=theme==='light',muted=light?'#667085':'#8d98a9',border=light?'#dfe4eb':'#24262b',grid=light?'#f0f1f4':'#191b20';
  document.documentElement.dataset.theme=theme;
  $('themeToggle').textContent=light?'☾':'☀';$('themeToggle').title=light?'Switch to dark theme':'Switch to light theme';$('themeToggle').setAttribute('aria-label',$('themeToggle').title);
  const up=light&&chartPreferences.up==='#39ff14'?'#16a34a':chartPreferences.up,down=light&&chartPreferences.down==='#ff0055'?'#df1755':chartPreferences.down;
  chart.setStyles({grid:{show:chartPreferences.grid,horizontal:{show:chartPreferences.grid,color:grid},vertical:{show:chartPreferences.grid,color:grid}},candle:{type:chartPreferences.style,bar:{upColor:up,downColor:down,upBorderColor:up,downBorderColor:down,upWickColor:up,downWickColor:down},tooltip:{text:{color:muted,size:13}},priceMark:{last:{upColor:up,downColor:down}}},xAxis:{axisLine:{color:border},tickLine:{color:border},tickText:{color:muted,size:13}},yAxis:{axisLine:{color:border},tickLine:{color:border},tickText:{color:muted,size:13}},crosshair:{show:chartPreferences.crosshair,horizontal:{show:chartPreferences.crosshair,line:{color:muted},text:{backgroundColor:light?'#64748b':'#3b4658',color:'#ffffff'}},vertical:{show:chartPreferences.crosshair,line:{color:muted},text:{backgroundColor:light?'#64748b':'#3b4658',color:'#ffffff'}}},indicator:{tooltip:{text:{color:muted,size:13}}},separator:{color:border},overlay:{text:{backgroundColor:light?'#ffffff':'#151b24',color:light?'#202938':'#d4dbe6'},line:{color:light?'#16a34a':'#39ff14'}}});
  $('chartStyle').value=chartPreferences.style;$('showGrid').checked=chartPreferences.grid;$('showCrosshair').checked=chartPreferences.crosshair;$('upColor').value=up;$('downColor').value=down;
  try{localStorage.setItem('meowpips-theme',theme);localStorage.setItem('meowpips-chart-preferences',JSON.stringify(chartPreferences));}catch{}
}
function renderObjects(){
  $('objectList').replaceChildren();
  for(const id of drawingIds){const o=chart.getOverlayById(id);if(!o)continue;
    const row=document.createElement('div');row.className='object-row';const select=document.createElement('button');select.textContent=o.name.replace(/([A-Z])/g,' $1');select.onclick=()=>{selectedDrawing=id;chart.scrollToTimestamp(o.points[0]?.timestamp);showDrawingEditor();toast('Drawing selected. Drag its points on the chart or press Delete.');$('objectsDialog').close();};row.append(select);
    for(const [label,action]of [[o.visible?'Hide':'Show',()=>{chart.overrideOverlay({id,visible:!o.visible});persist();renderObjects();}],['Delete',()=>{chart.removeOverlay({id});drawingIds=drawingIds.filter(x=>x!==id);persist();renderObjects();}]]){const b=document.createElement('button');b.textContent=label;b.onclick=action;row.append(b);}$('objectList').append(row);
  }
  if(!$('objectList').children.length)$('objectList').textContent='No drawings yet. Choose a tool from the left toolbar.';
}
function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500); }
function safe(action) { try { action(); } catch (e) { toast(e.message); } }
function pause() { clearInterval(timer); timer = null; $('play').textContent = '▶'; $('replayState').textContent='Paused'; $('replayPanel').classList.remove('playing'); }
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { saveCurrentSession(); $('saveStatus').textContent = 'Session saved'; }
    catch (error) { $('saveStatus').textContent = error.message; }
  }, 180);
}
function saveCurrentSession() {
  if(!engine||!chart||!sessionId)return;
  sessionRevision=ReplaySessions.update(sessionId,session(),sessionRevision).revision;
}
function drawings() {
  return drawingIds.map(id => chart.getOverlayById(id)).filter(o => o && o.currentStep === -1).map(o => ({ name: o.name, id: o.id, groupId: 'drawings', lock:o.lock,visible:o.visible,mode:o.mode, points: o.points, styles: o.styles, extendData: o.extendData, native: o.native, imageData:o.imageData }));
}
function session() { return { signature: dataSignature, engine: engine.snapshot(), timeframe, startIndex: loadedSession?.startIndex ?? 0, labelOffsets: levelLabelOffsets, drawings: drawings(), indicators: indicators.map(i => i.name) }; }
function drawOptions(o) { return { ...o, onSelected: e => { selectedDrawing = e.overlay.id; showDrawingEditor(); return false; }, onDrawEnd: () => { selectCursor(); persist(); if(stayDrawing&&lastDrawingTool)setTimeout(()=>document.querySelector('[data-tool="'+lastDrawingTool+'"]').click(),0); return false; }, onPressedMoveEnd: () => { persist(); return false; }, onRemoved: () => { persist(); return false; } }; }
function restoreExtras(s) {
  levelLabelOffsets=Object.fromEntries(Object.entries(s.labelOffsets||{}).filter(([k,v])=>typeof k==='string'&&Number.isFinite(v)&&v>=0&&v<=1).slice(0,1000));
  timeframe = [1, 5, 15, 30, 60, 240, 1440, 10080].includes(s.timeframe) ? s.timeframe : 5;
  document.querySelectorAll('[data-tf]').forEach(b => b.classList.toggle('active', +b.dataset.tf === timeframe));
  chart.removeOverlay(); drawingIds = []; selectedDrawing = null;
  for (const o of (s.drawings || []).slice(0, 500)) if (typeof o.name === 'string' && Array.isArray(o.points)) drawingIds.push(chart.createOverlay(drawOptions({ ...o, groupId: 'drawings' })));
  clearIndicators(); for (const name of s.indicators || []) if (['MA','EMA','BOLL','RSI','MACD','KDJ','ATR'].includes(name)) addIndicator(name);
}
function renderChart(reset = false) {
  chart.setInterval(timeframe===1440?'1D':timeframe===10080?'1W':String(timeframe));
  $('timeframes').value=String(timeframe);
  document.querySelectorAll('[data-tf]').forEach(b=>{const active=+b.dataset.tf===timeframe;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  $('replayStep').querySelector('[value="chart"]').textContent=`${timeframe===10080?'1W':timeframe===1440?'1D':timeframe>=60?timeframe/60+'h':timeframe+'m'} step`;
  const data = Replay.aggregate(engine.bars, engine.index, timeframe);
  const old = chart.getDataList();
  if (!reset && data.length >= old.length && data.length <= old.length + 1 && old.length && old.at(-1).timestamp === data[old.length - 1].timestamp) {
    chart.updateData(data[old.length - 1]); if (data.length > old.length) chart.updateData(data.at(-1));
  } else chart.applyNewData(data, false);
  const b = data.at(-1);
  $('candleInfo').textContent = `EURUSD · ${timeframe < 60 ? timeframe + 'm' : timeframe < 1440 ? timeframe / 60 + 'h' : timeframe===10080?'1W':'1D'}    O ${price(b.open)}    H ${price(b.high)}    L ${price(b.low)}    C ${price(b.close)}`;
  updateTradeLines();
  updateDraft();
}
function updateTradeLines() {
  updatingLines = true; chart.removeOverlay({ groupId: 'trades' });
  for (const p of [...engine.positions, ...engine.orders]) {
    const pending = engine.orders.includes(p);
    const pnl=engine.pnl(p);
    for (const [key, color, label] of [['entry', pending ? '#8c9fcb' : pnl>=0?'#39ff14':'#ff719f', `#${p.id} ${pending ? p.type.toUpperCase() : `${p.side.toUpperCase()} · ${pnl>=0?'+':''}${money(pnl)}`} · ${price(p.entry)}`], ['sl', theme==='light'?'#ef4444':'#ff0055', `#${p.id} SL`], ['tp', theme==='light'?'#16a34a':'#39ff14', `#${p.id} TP`]]) {
      if (p[key] == null) continue;
      chart.createOverlay({ name: 'tradeLevel', id: `trade-${p.id}-${key}`, groupId: 'trades', lock: key === 'entry', points: [{ timestamp: engine.bar.timestamp, value: p[key] }], extendData: label, styles: { line: { color, size: 1, style: 'dashed', dashedValue: [5, 4] }, text: { color, size: 11, backgroundColor:'#101810',borderColor:color,borderSize:1 } }, onPressedMoveEnd: e => {
        if (updatingLines || key === 'entry') return false;
        try { const value = +e.overlay.points[0].value.toFixed(5); engine.modify(p.id, key === 'sl' ? value : p.sl, key === 'tp' ? value : p.tp); persist(); renderAccount(); toast(`#${p.id} ${key.toUpperCase()} moved to ${price(value)}`); }
        catch (error) { toast(error.message); }
        setTimeout(updateTradeLines, 0); return false;
      } });
    }
  }
  updatingLines = false;
  requestAnimationFrame(syncLevelHandles);
}
function renderAccount() {
  for (const [id, value] of [['balance', engine.balance], ['equity', engine.equity], ['floating', engine.floating], ['margin', engine.margin], ['freeMargin', engine.freeMargin]]) $(id).textContent = money(value);
  $('floating').className = engine.floating >= 0 ? 'positive' : 'negative';
  $('popupBalance').textContent=money(engine.balance);
  $('bid').textContent = price(engine.bid); $('ask').textContent = price(engine.ask);
  $('clock').textContent = stamp(engine.bar.timestamp);
  $('spreadNote').textContent = `${engine.settings.spread.toFixed(1)} pip spread · 1:${engine.settings.leverage} leverage`;
  $('progress').style.width = `${(engine.index + 1) / engine.bars.length * 100}%`;
  $('remaining').textContent = `${(engine.bars.length - engine.index - 1).toLocaleString()} M1 bars left`;
  const replayPercent=(engine.index+1)/engine.bars.length*100;
  $('replayRemaining').textContent=`${(engine.bars.length-engine.index-1).toLocaleString()} candles left`;
  $('replayPercent').textContent=replayPercent.toFixed(1)+'%';$('replayProgress').style.width=replayPercent+'%';
  document.querySelector('.replay-meter').setAttribute('aria-valuenow',replayPercent.toFixed(1));
  $('positionCount').textContent = engine.positions.length; $('orderCount').textContent = engine.orders.length; $('closedCount').textContent = engine.closed.length;
  $('step').disabled = $('minute').disabled = $('play').disabled = engine.index === engine.bars.length - 1;
  $('closeAll').disabled = !engine.positions.length;
  renderTable(); riskPreview();
}
function renderTable() {
  const closed = tab === 'closed', pending = tab === 'orders';
  $('tableHead').innerHTML = '<tr>' + ['Order', 'Side', 'Lots', 'Entry', 'SL', 'TP', closed ? 'Exit' : 'Current', closed ? 'Net P&L' : pending ? 'Type' : 'Open P&L', closed ? 'Exit reason' : 'Actions'].map(x => `<th>${x}</th>`).join('') + '</tr>';
  const list = closed ? [...engine.closed].reverse() : pending ? engine.orders : engine.positions;
  $('emptyState').hidden = !!list.length;
  $('emptyState').querySelector('strong').textContent = closed ? 'No closed trades yet' : pending ? 'No pending orders' : 'Your next setup starts here';
  const tbody = $('tableBody'); tbody.replaceChildren();
  for (const p of list) {
    const pnl = closed ? p.pnl : engine.pnl(p), row = document.createElement('tr');
    const cells = [`#${p.id}`, p.side.toUpperCase(), p.lots.toFixed(2), price(p.entry), price(p.sl), price(p.tp), price(closed ? p.exit : p.side === 'buy' ? engine.bid : engine.ask), pending ? p.type.toUpperCase() : money(pnl)];
    cells.forEach((text, i) => { const td = document.createElement('td'); td.textContent = text; if (i === 1) td.className = p.side === 'buy' ? 'positive' : 'negative'; if (i === 7 && !pending) td.className = pnl >= 0 ? 'positive' : 'negative'; row.append(td); });
    const actions = document.createElement('td');
    if (closed) { actions.textContent = p.reason; actions.title = `${stamp(p.opened)} → ${stamp(p.ended)}`; }
    else {
      for (const [label, action] of [['Edit', () => editTrade(p)], [pending ? 'Cancel' : 'Close', () => { if (pending) engine.orders = engine.orders.filter(o => o.id !== p.id); else engine.close(p.id); refresh(); }]]) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => safe(action); actions.append(b); }
    }
    row.append(actions); tbody.append(row);
  }
}
function refresh(reset = false) { renderChart(reset); renderAccount(); persist(); if (engine.events.length) toast(engine.events.splice(0).at(-1)); }
function next(minute = $('replayStep').value==='minute') {
  if (engine.index >= engine.bars.length - 1) { pause(); return; }
  if (minute) engine.step();
  else {
    const currentBucket = Replay.bucketTime(engine.bar.timestamp,timeframe);
    // Finish the next displayed bucket, without consuming a candle after it.
    engine.step(); const nextBucket = Replay.bucketTime(engine.bar.timestamp,timeframe);
    const target = nextBucket === currentBucket ? currentBucket : nextBucket;
    while (engine.index < engine.bars.length - 1 && Replay.bucketTime(engine.bars[engine.index + 1].timestamp,timeframe) === target) engine.step();
  }
  refresh(); if (engine.index === engine.bars.length - 1) { pause(); toast('End of supplied data. Start a new session to replay again.'); }
}
function play() { if (timer) return pause(); if (engine.index === engine.bars.length - 1) return; $('play').textContent = 'Ⅱ'; $('replayState').textContent='Playing';$('replayPanel').classList.add('playing');timer = setInterval(() => next(), +$('speed').value); }
function levels() {
  const entry = $('orderType').value === 'market' ? side === 'buy' ? engine.ask : engine.bid : +$('entryPrice').value;
  let sl = $('sl').value === '' ? null : +$('sl').value, tp = $('tp').value === '' ? null : +$('tp').value;
  if ($('levelMode').value === 'pips') {
    const direction = side === 'buy' ? 1 : -1;
    if (sl != null) sl = +(entry - direction * sl * Replay.PIP).toFixed(5);
    if (tp != null) tp = +(entry + direction * tp * Replay.PIP).toFixed(5);
  }
  return { entry, sl, tp };
}
function riskPreview() {
  if (!engine) return; const { entry, sl, tp } = levels(), lots = +$('lots').value;
  let calculatedLots = lots;
  $('sizingError').textContent = '';
  if ($('sizeMode').value === 'risk') {
    try { calculatedLots = Replay.lotsForRisk(engine.balance, +$('riskPercent').value, entry, sl, engine.settings.commission); }
    catch (e) { calculatedLots = 0; $('sizingError').textContent = e.message; }
    $('lots').value = calculatedLots.toFixed(2);
  }
  const risk = sl == null ? null : Math.abs(entry - sl) * calculatedLots * 100000 + calculatedLots * engine.settings.commission;
  $('risk').textContent = risk == null ? 'No stop set' : `${money(risk)} (${(risk / engine.balance * 100).toFixed(2)}%)`;
  $('rr').textContent = sl == null || tp == null || entry === sl ? '—' : `1 : ${(Math.abs(tp - entry) / Math.abs(entry - sl)).toFixed(2)}`;
  $('orderMargin').textContent = Number.isFinite(entry) ? money(entry * calculatedLots * 100000 / engine.settings.leverage) : '—';
  $('calculatedSize').textContent = `${calculatedLots.toFixed(2)} lots`;
  $('ticketEntry').textContent=Number.isFinite(entry)?price(entry):'—';
  $('ticketReward').textContent=tp==null?'No target':money(Math.abs(tp-entry)*calculatedLots*100000-calculatedLots*engine.settings.commission);
  $('setupSummary').textContent = sl == null ? 'Add a stop to size by risk' : `SL ${(Math.abs(entry-sl)/Replay.PIP).toFixed(1)} pips · TP ${tp == null ? '—' : (Math.abs(tp-entry)/Replay.PIP).toFixed(1)+' pips'}`;
  $('draftSummary').textContent=`${side.toUpperCase()} · ${calculatedLots.toFixed(2)} lots · ${risk==null?'No stop':money(risk)+' risk'}`;
  $('riskBasis').textContent = `${$('riskPercent').value}% of ${money(engine.balance)} balance · rounded down to 0.01 lot`;
}
function updateDraft() {
  $('draftBar').hidden=!draftActive;
  chart.removeOverlay({ groupId: 'draft' });
  requestAnimationFrame(syncLevelHandles);
  if (!draftActive) return;
  const values = levels();
  if (!Number.isFinite(values.entry) || values.entry <= 0) return;
  for (const [key, color] of [['entry', theme==='light'?'#50627b':'#bdc7d8'], ['sl', '#ff0055'], ['tp', '#39ff14']]) {
    if (values[key] == null || values[key] <= 0) continue;
    const movable = key !== 'entry' || $('orderType').value !== 'market';
    chart.createOverlay({name:'tradeLevel', id:'draft-'+key, groupId:'draft', lock:!movable,
      points:[{timestamp:engine.bar.timestamp, value:values[key]}], extendData:`${movable ? '↕ DRAG ' : ''}${key === 'entry' ? 'ENTRY' : key.toUpperCase()} · ${price(values[key])}`,
      styles:{line:{color,size:2,style:'dashed',dashedValue:[6,4]},text:{color,size:12,backgroundColor:'#101810',borderColor:color,borderSize:1}},
      onPressedMoving:e => { moveDraft(key, e.overlay.points[0].value); return false; },
      onPressedMoveEnd:e => { moveDraft(key, e.overlay.points[0].value); setTimeout(updateDraft,0); return false; }
    });
  }
  if (values.sl != null && values.tp != null) chart.createOverlay({name:'tradeZones',id:'draft-zones',groupId:'draft',lock:true,zLevel:-1,points:[{timestamp:engine.bar.timestamp,value:values.entry},{timestamp:engine.bar.timestamp,value:values.sl},{timestamp:engine.bar.timestamp,value:values.tp}]});
}
function moveDraft(key, value) {
  value = +value.toFixed(5);
  const entry = levels().entry;
  if (key === 'entry') {
    const type=$('orderType').value,quote=side==='buy'?engine.ask:engine.bid;
    if(type!=='market'&&(side==='buy'?(type==='limit'?value>=quote:value<=quote):(type==='limit'?value<=quote:value>=quote))){$('sizingError').textContent='Keep entry on the correct side of the quote for this pending order.';return;}
    const old = levels(); $('entryPrice').value = value;
    if ($('levelMode').value === 'price') { if(old.sl!=null)$('sl').value=+(old.sl+value-entry).toFixed(5);if(old.tp!=null)$('tp').value=+(old.tp+value-entry).toFixed(5); }
  } else {
    const valid = key === 'sl' ? (side==='buy'?value<entry:value>entry) : (side==='buy'?value>entry:value<entry);
    if (!valid) { $('sizingError').textContent = `${key.toUpperCase()} must stay ${key==='sl'?(side==='buy'?'below':'above'):(side==='buy'?'above':'below')} entry.`; return; }
    $(key).value = $('levelMode').value === 'price' ? value : +(Math.abs(value-entry)/Replay.PIP).toFixed(2);
  }
  riskPreview();
  const v=levels(); const zone=chart.getOverlayById('draft-zones');
  if(zone) chart.overrideOverlay({id:'draft-zones',points:[v.entry,v.sl,v.tp].map(value=>({timestamp:engine.bar.timestamp,value}))});
}
function planTrade(announce=true) {
  pause(); draftActive = true;
  const type=$('orderType').value, quote=side==='buy'?engine.ask:engine.bid, pendingEntry=+$('entryPrice').value;
  const wrongSide=side==='buy'?(type==='limit'?pendingEntry>=quote:pendingEntry<=quote):(type==='limit'?pendingEntry<=quote:pendingEntry>=quote);
  if(type !== 'market' && (!pendingEntry || wrongSide)) {
    const direction = side==='buy'?1:-1;
    $('entryPrice').value = +(quote + direction*($('orderType').value==='limit'?-1:1)*10*Replay.PIP).toFixed(5);
  }
  const entry=levels().entry, direction=side==='buy'?1:-1;
  if(!$('sl').value) $('sl').value = $('levelMode').value==='pips'?15:+(entry-direction*15*Replay.PIP).toFixed(5);
  if(!$('tp').value) $('tp').value = $('levelMode').value==='pips'?30:+(entry+direction*30*Replay.PIP).toFixed(5);
  riskPreview();updateDraft(); $('planTrade').classList.add('active');
  if(announce)toast('Drag the SL and TP lines, then place your trade.');
}
function syncLevelHandles() {
  const container=$('levelHandles');
  if(!container || container.dataset.dragging==='true')return;
  container.replaceChildren();
  const draft=()=>({...levels(),id:'draft',side,lots:+$('lots').value});
  const items=[...(draftActive?[draft()]:[]),...engine.positions,...engine.orders];
  const paneHeight=$('chart').querySelector('canvas')?.getBoundingClientRect().height||$('chart').clientHeight;
  const clampY=y=>Math.max(16,Math.min(paneHeight-16,y));
  function label(p,key,value){
    if(key==='entry')return p.id==='draft'?`ENTRY · ${p.side.toUpperCase()} ${p.lots.toFixed(2)} lots`:engine.positions.includes(p)?`#${p.id} ${p.side.toUpperCase()} ${engine.pnl(p)>=0?'+':''}${money(engine.pnl(p))}`:`#${p.id} ${p.type.toUpperCase()} ENTRY`;
    const net=(p.side==='buy'?value-p.entry:p.entry-value)*p.lots*100000-p.lots*engine.settings.commission;
    return `${p.id==='draft'?'':`#${p.id} `}${key.toUpperCase()} ${net>=0?'+':'−'}${money(Math.abs(net))}`;
  }
  for(const p of items)for(const key of ['entry','sl','tp']){
    if(p[key]==null)continue;
    const point=chart.convertToPixel({value:p[key]}, {paneId:'candle_pane'});
    if(!Number.isFinite(point.y))continue;
    const handle=document.createElement('button');handle.type='button';handle.className='level-handle '+key;
    if(key==='entry'&&engine.positions.includes(p))handle.classList.add(engine.pnl(p)>=0?'positive':'negative');
    handle.dataset.owner=String(p.id);handle.dataset.level=key;
    handle.style.zIndex=p.id==='draft'?'4':'2';handle.style.right='auto';
    handle.setAttribute('aria-label',`${p.id==='draft'?'Planned':`Order ${p.id}`} ${{entry:'entry',sl:'stop loss',tp:'take profit'}[key]} drag handle`);
    handle.title=key==='entry'&&(p.id!=='draft'||$('orderType').value==='market')?'Drag sideways to move this entry label.':'Drag sideways to move the box; drag vertically to adjust the level. Exact price is on the chart axis.';
    const icon=$('replayDrag').firstElementChild.cloneNode(true);icon.classList.add('level-grip');handle.append(icon);
    const text=document.createElement('span');text.className='level-label';text.textContent=label(p,key,p[key]);handle.append(text);
    handle.style.top=clampY(point.y)+'px';container.append(handle);
    const identity=p.id+'-'+key, maxLeft=()=>Math.max(8,container.clientWidth-handle.offsetWidth-76);
    handle.style.left=Number.isFinite(levelLabelOffsets[identity])?Math.max(8,Math.min(maxLeft(),levelLabelOffsets[identity]*container.clientWidth))+'px':maxLeft()+'px';
    handle.onpointerdown=e=>{
      e.preventDefault();e.stopPropagation();pause();container.dataset.dragging='true';handle.setPointerCapture(e.pointerId);
      const startX=e.clientX,startY=e.clientY,startLeft=parseFloat(handle.style.left),startTop=parseFloat(handle.style.top);
      const canEditPrice=key!=='entry'||p.id==='draft'&&$('orderType').value!=='market';
      let candidate=p[key],changed=false;
      handle.onpointermove=event=>{
        const dx=event.clientX-startX,dy=event.clientY-startY;
        handle.style.left=Math.max(8,Math.min(maxLeft(),startLeft+dx))+'px';
        if(!canEditPrice||Math.abs(dy)<4)return;
        const value=chart.convertFromPixel({y:startTop+dy},{paneId:'candle_pane'}).value;
        if(!Number.isFinite(value)||value<=0)return;
        const nextValue=+value.toFixed(5);
        if(p.id==='draft'){
          moveDraft(key,nextValue);candidate=levels()[key];changed=candidate!==p[key];
          const current=draft();
          for(const part of ['entry','sl','tp'])if(current[part]!=null){
            chart.overrideOverlay({id:'draft-'+part,points:[{timestamp:engine.bar.timestamp,value:current[part]}]});
            const sibling=container.querySelector(`[data-owner="draft"][data-level="${part}"]`);
            if(sibling){sibling.style.top=clampY(chart.convertToPixel({value:current[part]}).y)+'px';sibling.querySelector('.level-label').textContent=label(current,part,current[part]);}
          }
        }else{
          const reference=engine.positions.includes(p)?(p.side==='buy'?engine.bid:engine.ask):p.entry;
          try{engine.levels(p.side,reference,key==='sl'?nextValue:p.sl,key==='tp'?nextValue:p.tp);}catch{return;}
          candidate=nextValue;changed=candidate!==p[key];
          chart.overrideOverlay({id:`trade-${p.id}-${key}`,points:[{timestamp:engine.bar.timestamp,value:candidate}]});
          handle.style.top=clampY(chart.convertToPixel({value:candidate}).y)+'px';text.textContent=label(p,key,candidate);
        }
      };
      const finish=()=>{
        handle.onpointermove=null;handle.onpointerup=null;handle.onpointercancel=null;container.dataset.dragging='false';
        levelLabelOffsets[identity]=parseFloat(handle.style.left)/container.clientWidth;
        if(p.id!=='draft'&&changed&&key!=='entry')try{engine.modify(p.id,key==='sl'?candidate:p.sl,key==='tp'?candidate:p.tp);renderAccount();}catch(error){toast(error.message);}
        persist();updateTradeLines();updateDraft();
      };
      handle.onpointerup=finish;handle.onpointercancel=finish;
    };
  }
}

function movablePanel(panel, handle, key, defaultPosition) {
  let dragging=false,positionedByUser=false;
  function place(left,top){
    const r=panel.getBoundingClientRect();if(!r.width)return;
    panel.style.left=Math.max(8,Math.min(innerWidth-r.width-8,left))+'px';
    panel.style.top=Math.max(8,Math.min(innerHeight-r.height-8,top))+'px';
    panel.style.bottom='auto';panel.style.margin='0';panel.style.transform='none';
  }
  function save(){positionedByUser=true;const r=panel.getBoundingClientRect();try{localStorage.setItem(key,JSON.stringify({left:r.left,top:r.top}));}catch{}}
  function reset(){positionedByUser=false;const r=panel.getBoundingClientRect();const p=defaultPosition(r);place(p.left,p.top);try{localStorage.removeItem(key);}catch{}}
  function restore(){let p;try{p=JSON.parse(localStorage.getItem(key));}catch{}if(p&&Number.isFinite(p.left)&&Number.isFinite(p.top)){positionedByUser=true;place(p.left,p.top);}else reset();}
  function fit(){if(!dragging){const r=panel.getBoundingClientRect();if(r.width){const p=positionedByUser?{left:r.left,top:r.top}:defaultPosition(r);place(p.left,p.top);}}}
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('input,select')||e.target.closest('button')&&e.target.closest('button')!==handle)return;
    e.preventDefault();const r=panel.getBoundingClientRect(),x=e.clientX,y=e.clientY;dragging=true;
    handle.setPointerCapture(e.pointerId);panel.classList.add('is-moving');
    const move=event=>place(r.left+event.clientX-x,r.top+event.clientY-y);
    const finish=()=>{dragging=false;panel.classList.remove('is-moving');handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',finish);save();};
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
  });
  handle.addEventListener('keydown',e=>{
    if(e.target!==handle)return;
    if(e.key==='Home'){e.preventDefault();reset();return;}
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(delta){e.preventDefault();e.stopPropagation();const r=panel.getBoundingClientRect(),step=e.shiftKey?40:10;place(r.left+delta[0]*step,r.top+delta[1]*step);save();}
  });
  handle.addEventListener('dblclick',e=>{if(!e.target.closest('button')||e.target.closest('button')===handle)reset();});
  window.addEventListener('resize',fit);new ResizeObserver(fit).observe(panel);
  return {restore,reset};
}
function showDrawingEditor(){const o=selectedDrawing?chart.getOverlayById(selectedDrawing):null;$('drawingEditor').hidden=!o;if(!o)return;$('selectedColor').value=o.styles?.line?.color||$('drawColor').value;$('selectedWidth').value=String(Math.round(o.styles?.line?.size||1));$('selectedLock').textContent=o.lock?'Unlock':'Lock';}
function selectCursor() { chart?.cancelDrawing(); document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === 'cursor')); document.querySelectorAll('.tool-group').forEach(g=>g.classList.remove('selected')); }
function editTrade(p) { pause(); editId = p.id; $('editDescription').textContent = `#${p.id} · ${p.side.toUpperCase()} · ${p.lots.toFixed(2)} lots · entry ${price(p.entry)}`; $('editSL').value = p.sl ?? ''; $('editTP').value = p.tp ?? ''; $('editDialog').showModal(); }
function addIndicator(name) {
  if (indicators.some(i => i.name === name)) return;
  const pane = ['MA', 'EMA', 'BOLL'].includes(name) ? { id: 'candle_pane' } : { height: 110, minHeight: 70 };
  const paneId = chart.createIndicator(name, true, pane); indicators.push({ name, paneId }); renderIndicatorTags();
}
function clearIndicators() { for (const i of indicators) chart.removeIndicator(i.paneId, i.name); indicators = []; renderIndicatorTags(); }
function renderIndicatorTags() { $('indicatorTags').replaceChildren(); for (const i of indicators) { const b = document.createElement('button'); b.textContent = i.name + ' ×'; b.onclick = () => { chart.removeIndicator(i.paneId, i.name); indicators = indicators.filter(item => item !== i); renderIndicatorTags(); persist(); }; $('indicatorTags').append(b); } }
function fresh(index, settings = engine.settings) {
  pause(); draftActive=false; engine = new Replay.Engine(engine.bars, settings); engine.index = index; chart.removeOverlay(); drawingIds = []; selectedDrawing = null; refresh(true); chart.scrollToRealTime();
}
async function boot() {
  try {
    const response = await fetch('/candles.csv'); if (!response.ok) throw Error('Candle file could not be loaded');
    const bars = Replay.parseCSV(await response.text());
    dataSignature = `${bars.length}:${bars[0].timestamp}:${bars.at(-1).timestamp}`;
    engine = new Replay.Engine(bars);
    ReplaySessions.migrate();
    sessionId = new URLSearchParams(location.search).get('session');
    let record = sessionId ? ReplaySessions.get(sessionId) : ReplaySessions.list()[0];
    if(sessionId&&(!record||record.deletedAt))throw Error('This session is unavailable. Return to the main menu to restore it or choose another session.');
    if(!record)record=ReplaySessions.create({signature:dataSignature,engine:engine.snapshot(),timeframe:5,drawings:[],indicators:[]},{name:'EURUSD practice'});
    if(record.state.signature!==dataSignature)throw Error('This session uses a different dataset. Its save has been preserved.');
    engine.restore(record.state.engine);loadedSession=record.state;sessionId=record.id;sessionRevision=record.revision;
    history.replaceState(null,'','/replay?session='+encodeURIComponent(sessionId));
    document.title=record.name+' · MeowPips Replay';
    const switcher=$('sessionSwitcher');
    for(const saved of ReplaySessions.list()){const option=document.createElement('option');option.value=saved.id;option.textContent=saved.name;option.selected=saved.id===sessionId;switcher.append(option);}
    switcher.onchange=()=>{try{clearTimeout(saveTimer);saveCurrentSession();location.href='/replay?session='+encodeURIComponent(switcher.value);}catch(error){switcher.value=sessionId;toast(error.message);}};
    if (!window.ReplayChart) throw Error('Chart library is missing. Run npm run build, then refresh.');
    chart = ReplayChart.init('chart');
    applyAppearance();
    chart.setPriceVolumePrecision(5, 0); chart.setBarSpace(9); chart.setOffsetRightDistance(85);
    if (loadedSession) restoreExtras(loadedSession);
    renderChart(true); renderAccount(); chart.scrollToRealTime(); $('loading').hidden = true;
    const datasetLabel = response.headers.get('X-MeowPips-Dataset') === 'demo' ? 'Synthetic demo · ' : '';
    $('dataRange').textContent = `${datasetLabel}${stamp(bars[0].timestamp).slice(0,10)} → ${stamp(bars.at(-1).timestamp).slice(0,10)} · ${bars.length.toLocaleString()} M1 bars`;
    $('jumpDate').min = new Date(bars[0].timestamp).toISOString().slice(0,16); $('jumpDate').max = new Date(bars.at(-1).timestamp).toISOString().slice(0,16);
    $('jumpRange').textContent = `${stamp(bars[0].timestamp)} to ${stamp(bars.at(-1).timestamp)}. Gaps jump to the next available minute.`;
    new ResizeObserver(() => { chart.resize(); requestAnimationFrame(syncLevelHandles); }).observe($('chart'));
    for(const event of ['onZoom','onScroll','onVisibleRangeChange'])chart.subscribeAction(event,()=>requestAnimationFrame(syncLevelHandles));
    $('chart').addEventListener('pointerup',()=>requestAnimationFrame(syncLevelHandles));
    $('chart').addEventListener('wheel',()=>requestAnimationFrame(syncLevelHandles));
    wire(); persist();
  } catch (error) { $('loading').textContent = error.message; $('loading').style.color = '#ff0055'; console.error(error); }
}
function wire() {
  for(const id of ['selectedColor','selectedWidth'])$(id).oninput=()=>{if(!selectedDrawing)return;chart.overrideOverlay({id:selectedDrawing,styles:{line:{color:$('selectedColor').value,size:+$('selectedWidth').value},text:{color:$('selectedColor').value,size:14}}});persist();};
  $('selectedLock').onclick=()=>{const o=chart.getOverlayById(selectedDrawing);if(o){chart.overrideOverlay({id:selectedDrawing,lock:!o.lock});showDrawingEditor();persist();}};
  $('selectedDelete').onclick=()=>{$('deleteDrawing').click();$('drawingEditor').hidden=true;};
  $('closeDrawingEditor').onclick=()=>{$('drawingEditor').hidden=true;selectedDrawing=null;};
  $('stayDrawing').onclick=()=>{stayDrawing=!stayDrawing;$('stayDrawing').classList.toggle('active',stayDrawing);$('stayDrawing').setAttribute('aria-pressed',String(stayDrawing));};
  $('themeToggle').onclick=()=>{theme=theme==='dark'?'light':'dark';applyAppearance();updateTradeLines();updateDraft();};
  $('chartStyle').onchange=()=>{chartPreferences.style=$('chartStyle').value;applyAppearance();};
  $('chartSettingsButton').onclick=()=>{$('chartSettingsDialog').showModal();};
  for(const [id,key]of [['showGrid','grid'],['showCrosshair','crosshair'],['upColor','up'],['downColor','down']])$(id).oninput=()=>{chartPreferences[key]=['grid','crosshair'].includes(key)?$(id).checked:$(id).value;applyAppearance();};
  $('objectsButton').onclick=()=>{renderObjects();$('objectsDialog').showModal();};
  for(const [id,key]of [['magnet','mode'],['lockDrawings','lock'],['hideDrawings','visible']])$(id).onclick=()=>{
    if(key==='mode')magnetMode=!magnetMode;if(key==='lock')drawingsLocked=!drawingsLocked;if(key==='visible')drawingsHidden=!drawingsHidden;
    const active=key==='mode'?magnetMode:key==='lock'?drawingsLocked:drawingsHidden;$(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active));
    for(const drawingId of drawingIds)chart.overrideOverlay({id:drawingId,[key]:key==='mode'?(magnetMode?'strong_magnet':'normal'):key==='lock'?drawingsLocked:!drawingsHidden});persist();
  };
  document.querySelectorAll('.tool-group').forEach(group=>group.addEventListener('toggle',()=>{if(group.open){document.querySelectorAll('.tool-group').forEach(other=>{if(other!==group)other.open=false;});const menu=group.querySelector('.tool-menu'),rect=group.getBoundingClientRect();menu.style.left=(rect.right+4)+'px';menu.style.top=Math.max(8,Math.min(rect.top,innerHeight-menu.offsetHeight-12))+'px';}}));
  const replayWindow=movablePanel($('replayPanel'),$('replayDrag'),'meowpips-replay-position',r=>({left:(innerWidth-r.width)/2,top:innerHeight-r.height-98}));
  const orderWindow=movablePanel($('orderDialog'),$('orderDrag'),'meowpips-order-position',r=>({left:(innerWidth-r.width)/2,top:(innerHeight-r.height)/2}));
  const favoritesWindow=movablePanel($('favoriteTools'),$('favoritesDrag'),'meowpips-favorites-position',r=>({left:(innerWidth-r.width)/2,top:98}));
  favoritesWindow.restore();
  const rail=document.querySelector('.drawing-toolbar');
  new ResizeObserver(()=>{const controls=[...rail.children].filter(e=>getComputedStyle(e).display!=='none'&&e.tagName!=='HR');const available=rail.clientHeight-8-rail.querySelectorAll('hr').length*7;const size=Math.min(34,Math.floor(available/controls.length));rail.style.setProperty('--rail-button',Math.max(10,size)+'px');rail.style.setProperty('--rail-icon',Math.max(10,Math.min(24,size-3))+'px');}).observe(rail);
  replayWindow.restore();$('resetReplayPosition').onclick=()=>replayWindow.reset();
  $('orderDialog').addEventListener('keydown',e=>{if(e.key==='Escape'){$('orderDialog').close();e.stopPropagation();}});
  function openOrder(){pause();$('orderError').textContent='';planTrade(false);$('popupBalance').textContent=money(engine.balance);if(!$('orderDialog').open)$('orderDialog').show();orderWindow.restore();$('orderDrag').focus();}
  $('newOrder').onclick=openOrder;
  $('chartNewOrder').onclick=openOrder;
  for(const direction of ['buy','sell'])$('quick'+(direction==='buy'?'Buy':'Sell')).onclick=()=>{$(direction+'Side').click();openOrder();};
  document.querySelectorAll('.workspace-menu-body button').forEach(b=>b.addEventListener('click',()=>{$('workspaceMenu').open=false;}));
  $('reviewOrder').onclick=openOrder;
  $('closeOrder').onclick=()=>$('orderDialog').close();
  $('cancelDraft').onclick=()=>{draftActive=false;updateDraft();$('planTrade').classList.remove('active');};
  const workspace=document.querySelector('.workspace'), terminal=document.querySelector('.terminal'), divider=$('terminalResize');
  let lastHistoryHeight=180;
  function setHistoryHeight(height,save=true){
    const minimum=Math.ceil(terminal.querySelector('.terminal-head').getBoundingClientRect().height+4);
    const maximum=Math.max(minimum,Math.min(500,workspace.clientHeight-360));
    height=Math.round(Math.max(minimum,Math.min(maximum,height)));
    divider.setAttribute('aria-valuemin',minimum);
    terminal.classList.toggle('collapsed',height<=minimum);
    workspace.style.setProperty('--terminal-height',height+'px');
    divider.setAttribute('aria-valuemax',maximum);divider.setAttribute('aria-valuenow',height);
    $('collapseHistory').textContent=height<=minimum?'⌃':'⌄';
    $('collapseHistory').title=height<=minimum?'Expand trade history':'Collapse trade history';
    $('collapseHistory').setAttribute('aria-label',$('collapseHistory').title);
    if(save)try{localStorage.setItem('meowpips-history-height-v2',height);}catch{}
  }
  try{const saved=Number(localStorage.getItem('meowpips-history-height-v2'));setHistoryHeight(saved||0,false);}catch{setHistoryHeight(0,false);}
  divider.onpointerdown=e=>{
    e.preventDefault();const startY=e.clientY,startHeight=terminal.getBoundingClientRect().height;
    divider.setPointerCapture(e.pointerId);document.body.classList.add('resizing');
    divider.onpointermove=event=>setHistoryHeight(startHeight+startY-event.clientY);
    divider.onpointerup=divider.onpointercancel=()=>{divider.onpointermove=null;document.body.classList.remove('resizing');};
  };
  divider.onkeydown=e=>{if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();setHistoryHeight(e.key==='Home'?0:e.key==='End'?500:terminal.clientHeight+(e.key==='ArrowUp'?20:-20));}};
  divider.ondblclick=()=>setHistoryHeight(180);
  $('collapseHistory').onclick=()=>{const height=terminal.clientHeight,minimum=+divider.getAttribute('aria-valuemin');if(height>minimum){lastHistoryHeight=height;setHistoryHeight(0);}else setHistoryHeight(lastHistoryHeight);};
  window.addEventListener('resize',()=>setHistoryHeight(terminal.clientHeight,false));
  $('play').onclick = play; $('step').onclick = () => { pause(); next(); }; $('minute').onclick = () => { pause(); next(true); };
  $('speed').onchange = () => { if (timer) { pause(); play(); } };
  $('speed').addEventListener('change',()=>{$('replaySpeedSlider').value=String(['1000','500','200','100'].indexOf($('speed').value));});
  $('replaySpeedSlider').oninput=()=>{$('speed').value=['1000','500','200','100'][+$('replaySpeedSlider').value];$('speed').onchange();};
  $('replayStep').onchange=()=>{pause();$('step').title='Next '+$('replayStep').selectedOptions[0].textContent+' (→)';};
  $('timeframes').onchange = () => { timeframe=+$('timeframes').value; renderChart(true); chart.scrollToRealTime(); persist(); };
  $('timeframeQuick').onclick=e=>{const b=e.target.closest('[data-tf]');if(b){$('timeframes').value=b.dataset.tf;$('timeframes').onchange();}};
  $('fit').onclick = () => chart.scrollToRealTime();
  $('fullscreen').onclick = () => safe(() => document.fullscreenElement ? document.exitFullscreen() : document.querySelector('.workspace').requestFullscreen());
  $('indicator').onchange = e => { safe(() => addIndicator(e.target.value)); e.target.value = ''; persist(); };
  $('clearIndicators').onclick = () => { clearIndicators(); persist(); };
  for (const chosen of ['buy', 'sell']) $(chosen + 'Side').onclick = () => { const oldLevels=levels(); const oldSL=oldLevels.sl==null?15:Math.abs(oldLevels.entry-oldLevels.sl)/Replay.PIP; const oldTP=oldLevels.tp==null?30:Math.abs(oldLevels.tp-oldLevels.entry)/Replay.PIP; side = chosen; $('buySide').classList.toggle('active', side === 'buy'); $('sellSide').classList.toggle('active', side === 'sell'); $('placeOrder').textContent = `${side === 'buy' ? 'Buy' : 'Sell'} EURUSD`; $('placeOrder').classList.toggle('sell', side === 'sell'); if(draftActive || $('levelMode').value==='price'){ $('levelMode').value='pips'; $('sl').value=+oldSL.toFixed(2); $('tp').value=+oldTP.toFixed(2); } if(draftActive && $('orderType').value!=='market'){$('entryPrice').value='';planTrade();}riskPreview(); updateDraft(); };
  $('orderType').onchange = () => { $('entryLabel').hidden = $('orderType').value === 'market'; if(draftActive){$('entryPrice').value='';planTrade();} else riskPreview(); };
  $('levelMode').onchange = () => { $('sl').value = $('tp').value = ''; $('sl').placeholder = $('levelMode').value === 'pips' ? 'e.g. 15 pips' : 'e.g. 1.13000'; $('tp').placeholder = $('levelMode').value === 'pips' ? 'e.g. 30 pips' : 'e.g. 1.13500'; if(draftActive)planTrade();else riskPreview(); };
  $('orderForm').oninput = () => { riskPreview(); updateDraft(); };
  $('planTrade').onclick=()=>planTrade();
  $('hidePlan').onclick=()=>{draftActive=false;updateDraft();$('planTrade').classList.remove('active');};
  $('sizeMode').onchange=()=>{const risk=$('sizeMode').value==='risk';$('riskSize').hidden=!risk;$('lotSize').hidden=risk;$('riskPercent').required=risk;$('riskPercent').disabled=!risk;$('lots').disabled=risk; riskPreview();updateDraft();};
  document.querySelectorAll('[data-risk]').forEach(b=>b.onclick=()=>{$('riskPercent').value=b.dataset.risk;document.querySelectorAll('[data-risk]').forEach(x=>x.classList.toggle('active',x===b));riskPreview();updateDraft();});
  document.querySelectorAll('[data-lots]').forEach(b => b.onclick = () => { $('lots').value = b.dataset.lots; riskPreview(); updateDraft(); });
  $('orderForm').onsubmit = e => { e.preventDefault(); pause(); $('orderError').textContent = ''; try { const { entry, sl, tp } = levels(); const lots=$('sizeMode').value==='risk'?Replay.lotsForRisk(engine.balance,+$('riskPercent').value,entry,sl,engine.settings.commission):+$('lots').value; engine.place({ side, type: $('orderType').value, lots, price: entry, sl, tp }); draftActive=false; $('planTrade').classList.remove('active'); refresh(); if ($('orderType').value !== 'market') toast('Pending order placed.'); } catch (error) { $('orderError').textContent = error.message; } };
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; if(terminal.classList.contains('collapsed'))setHistoryHeight(lastHistoryHeight); document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', b === x)); renderTable(); });
  $('closeAll').onclick = () => { pause(); for (const p of [...engine.positions]) engine.close(p.id); refresh(); };
  const excludedTools=new Set([]);
  for(const kind of ReplayChart.tools){if(excludedTools.has(kind))continue;const b=document.createElement('button');b.dataset.tool=kind;b.textContent=kind.replaceAll('-',' ');b.title=b.textContent;$('toolCatalog').append(b);}
  $('toolSearch').oninput=()=>{const q=$('toolSearch').value.toLowerCase();$('toolCatalog').querySelectorAll('button').forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q));};
  function bindDrawingButtons(){document.querySelectorAll('[data-tool]').forEach(b => b.onclick = async () => {
    if (b.dataset.tool === 'cursor') { lastDrawingTool=null; drawingIds.map(id => chart.getOverlayById(id)).filter(o => o && o.currentStep !== -1).forEach(o => chart.removeOverlay({ id: o.id })); selectCursor(); return; }
    pause(); lastDrawingTool=b.dataset.tool; let text;
    let imagePayload,tableCells;
    if(b.dataset.tool==='font-icon'){text=b.dataset.glyph||await drawingTextEditor('Emoji or symbol','★');if(!text)return;}
    if(b.dataset.tool==='table'){const content=await drawingTextEditor('Table · commas separate columns; new lines separate rows','Setup,Status\nEURUSD,Watching');if(content===null)return;tableCells=content.split('\n').slice(0,20).map(row=>row.split(',').slice(0,10));}
    if(b.dataset.tool==='image'){const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif';const file=await new Promise(resolve=>{input.onchange=()=>resolve(input.files[0]);input.oncancel=()=>resolve(null);input.click();});if(!file)return;if(file.size>2*1024*1024){toast('Choose an image smaller than 2 MB to keep your local session small.');return;}try{imagePayload=await chart.prepareImage(file);}catch(error){toast(error.message);return;}}
    document.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x === b));
    const parentGroup=b.closest('.tool-group'),pickedIcon=b.querySelector('svg');
    if(parentGroup&&pickedIcon){const currentIcon=parentGroup.querySelector('summary svg');if(currentIcon)currentIcon.replaceWith(pickedIcon.cloneNode(true));}
    document.querySelectorAll('.tool-group').forEach(group=>{group.open=false;group.classList.toggle('selected',group.contains(b));});
    const color = theme==='light'&&$('drawColor').value==='#39ff14'?'#16a34a':$('drawColor').value;
    const id = chart.createOverlay(drawOptions({ name: b.dataset.tool, groupId: 'drawings',accountSize:engine.balance,leverage:engine.settings.leverage,mode:magnetMode?'strong_magnet':'normal',lock:drawingsLocked,visible:!drawingsHidden, extendData: text, tableCells,...imagePayload, styles: { line: { color, size: 1.5 }, text: { color, size: 12 } } }));
    if (id) drawingIds.push(id); else { toast('This drawing is unavailable.'); selectCursor(); }
  });}
  bindDrawingButtons();document.addEventListener('drawing-picker-updated',bindDrawingButtons);

  let contextDrawing=null;
  function openProfileSettings(id){
    const overlay=chart.getOverlayById(id),d=overlay.native,vp=structuredClone(ReplayChart.profileStyle(d.kind,d.style));
    let dialog=$('volumeProfileSettings');
    if(!dialog){dialog=document.createElement('dialog');dialog.id='volumeProfileSettings';document.body.append(dialog);}
    dialog.replaceChildren();
    const form=document.createElement('form');form.innerHTML='<div class="settings-heading"><h2>Fixed Range Volume Profile</h2><button type="button" aria-label="Close volume profile settings">×</button></div><div class="profile-tabs"></div><div class="profile-body"></div><div class="dialog-actions"><button type="button">Cancel</button><button type="submit" class="primary">Apply</button></div>';
    dialog.append(form);const buttons=form.querySelectorAll('button[type=button]');buttons.forEach(b=>b.onclick=()=>dialog.close());
    const panes={};for(const name of ['Inputs','Style','Coordinates','Visibility']){const tab=document.createElement('button');tab.type='button';tab.textContent=name;tab.setAttribute('role','tab');const pane=document.createElement('section');pane.className='profile-pane';pane.hidden=name!=='Inputs';panes[name]=pane;form.querySelector('.profile-body').append(pane);tab.onclick=()=>{Object.entries(panes).forEach(([key,p])=>p.hidden=key!==name);form.querySelectorAll('[role=tab]').forEach(b=>{b.classList.toggle('active',b===tab);b.setAttribute('aria-selected',String(b===tab));});};tab.classList.toggle('active',name==='Inputs');tab.setAttribute('aria-selected',String(name==='Inputs'));form.querySelector('.profile-tabs').append(tab);}
    const get=(obj,path)=>path.split('.').reduce((v,k)=>v?.[k],obj),set=(obj,path,value)=>{const parts=path.split('.'),key=parts.pop();let target=obj;for(const part of parts)target=target[part]??= {};target[key]=value;};
    function field(pane,key,label,type,value,options,min,max){const row=document.createElement('label');row.className='profile-field';const caption=document.createElement('span');caption.textContent=label;const input=document.createElement(options?'select':'input');if(options){for(const [v,n]of options){const o=document.createElement('option');o.value=v;o.textContent=n;input.append(o);}}else input.type=type;input.dataset.vpKey=key;input.setAttribute('aria-label',label);if(type==='checkbox')input.checked=value;else input.value=value;if(type==='number'){input.step='1';if(min!=null)input.min=min;if(max!=null)input.max=max;input.required=true;}row.append(caption,input);pane.append(row);return {row,input};}
    const input=panes.Inputs;
    field(input,'rowsLayout','Rows Layout','text',vp.rowsLayout,[['rows','Number of Rows'],['ticks','Ticks Per Row']]);field(input,'rows','Row Size','number',vp.rows,null,1,10000);field(input,'volume','Volume','text',vp.volume,[['total','Total'],['upDown','Up/Down'],['delta','Delta']]);field(input,'vaVolume','Value Area Volume','number',vp.vaVolume,null,0,100);field(input,'extendRight','Extend Right','checkbox',vp.extendRight);
    const note=document.createElement('p');note.className='profile-note';note.textContent='Your supplied candle file contains zero volume. Settings work, but a volume histogram requires volume data.';input.append(note);
    function color(pane,key,label,value){let hex='#2962ff',alpha=100;const rgba=/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(value);if(rgba){hex='#'+rgba.slice(1,4).map(v=>(+v).toString(16).padStart(2,'0')).join('');alpha=Math.round(100*(rgba[4]==null?1:+rgba[4]));}else if(/^#[a-f\d]{6}$/i.test(value))hex=value;const {row}=field(pane,key,label,'color',hex);const opacity=document.createElement('input');opacity.type='number';opacity.min=0;opacity.max=100;opacity.value=alpha;opacity.required=true;opacity.dataset.vpOpacity=key;opacity.setAttribute('aria-label',label+' opacity %');row.append(opacity);}
    const style=panes.Style;
    field(style,'visible','Volume Profile','checkbox',vp.visible);field(style,'showValues','Values','checkbox',vp.showValues);color(style,'valuesColor','Values color',vp.valuesColor);field(style,'percentWidth','Width (% of the box)','number',vp.percentWidth,null,1,100);field(style,'placement','Placement','text',vp.placement,[['left','Left'],['right','Right']]);
    for(const [key,label]of [['upColor','Up volume'],['downColor','Down volume'],['vaUpColor','Value area up'],['vaDownColor','Value area down']])color(style,key,label,vp[key]);
    for(const [key,label]of [['vah','VAH'],['val','VAL'],['poc','POC'],['developingPoc','Developing POC'],['developingVah','Developing VAH'],['developingVal','Developing VAL']]){const group=document.createElement('fieldset');group.className='profile-line';const legend=document.createElement('legend');legend.textContent=label;group.append(legend);style.append(group);field(group,key+'.visible','Show '+label,'checkbox',vp[key].visible);color(group,key+'.color',label+' color',vp[key].color);field(group,key+'.width',label+' width','number',vp[key].width,null,1,4);field(group,key+'.style',label+' line style','text',vp[key].style,[['solid','Solid'],['dashed','Dashed'],['dotted','Dotted']]);}
    color(style,'boxColor','Histogram Box',vp.boxColor);
    d.points.forEach((p,i)=>{const row=field(panes.Coordinates,'coordinate:'+i,'#'+(i+1)+' · source time','datetime-local',new Date(Number(p.time)*1000).toISOString().slice(0,19));row.input.step='1';row.input.required=true;delete row.input.dataset.vpKey;row.input.dataset.vpCoordinate=i;});
    const limits={seconds:59,minutes:59,hours:24,days:366,weeks:52,months:12};
    for(const [unit,max]of Object.entries(limits)){const v=d.visibility?.[unit]||{on:true,from:1,to:max};const group=document.createElement('fieldset');group.className='profile-line';panes.Visibility.append(group);const legend=document.createElement('legend');legend.textContent=unit[0].toUpperCase()+unit.slice(1);group.append(legend);field(group,'visibility:'+unit+'.on','Show on '+unit,'checkbox',v.on);field(group,'visibility:'+unit+'.from',unit+' from','number',v.from,null,1,max);field(group,'visibility:'+unit+'.to',unit+' to','number',v.to,null,1,max);}
    form.onsubmit=e=>{e.preventDefault();safe(()=>{const next=structuredClone(vp),visibility={ticks:d.visibility?.ticks??true,ranges:d.visibility?.ranges??true};for(const el of form.querySelectorAll('[data-vp-key]')){const key=el.dataset.vpKey,value=el.type==='checkbox'?el.checked:el.type==='number'?+el.value:el.value;if(key.startsWith('visibility:'))set(visibility,key.slice(11),value);else set(next,key,value);}for(const el of form.querySelectorAll('[data-vp-opacity]')){const key=el.dataset.vpOpacity,hex=get(next,key),n=parseInt(hex.slice(1),16);set(next,key,`rgba(${n>>16}, ${n>>8&255}, ${n&255}, ${+el.value/100})`);}for(const unit of Object.keys(limits))if(visibility[unit].from>visibility[unit].to)throw Error('Visibility start must be before its end.');const points=d.points.map((p,i)=>({...p,time:Date.parse(form.querySelector('[data-vp-coordinate="'+i+'"]').value+'Z')/1000}));if(points.some(p=>!Number.isFinite(p.time))||points[1].time<points[0].time)throw Error('The profile end must follow its start.');chart.editDrawing(id,{style:{vp:next},points,visibility});persist();dialog.close();});};
    dialog.showModal();
  }
  function forecastingSettings(d){
    let section=$('forecastingSettings');if(!section){section=document.createElement('section');section.id='forecastingSettings';section.className='forecasting-options';$('drawingStyleFields').append(section);}section.replaceChildren();
    const kinds=['long-position','short-position','position-forecast','bar-pattern','ghost-feed','sector'];section.hidden=!kinds.includes(d.kind);if(section.hidden)return;
    const help=document.createElement('p');help.className='forecasting-help';help.textContent={
      'long-position':'Drag the entry, target, stop, and right edge. Quantity follows your risk and leverage. This drawing does not place an order.',
      'short-position':'Drag the entry, target, stop, and right edge. The green target is below entry and the red stop is above it. This drawing does not place an order.',
      'position-forecast':'Set a source and a target price/time. Replay evaluates the revealed target-time candle; a missed projection resolves after that candle. Future candles remain unknown.',
      'bar-pattern':'Select a historical range to copy its bars, then drag the copy. Mirror reverses time; flip reflects prices. Only revealed candles are sampled.',
      'ghost-feed':'Click points along a projected path; double-click to finish. These simulated candles illustrate your chosen direction and are not future market data.',
      'sector':'Place an origin, a future horizontal point, then a projected price point. Drag the three handles to reshape the projection.'
    }[d.kind];section.append(help);
    function field(key,label,type='number',fallback='',options){const row=document.createElement('label');row.textContent=label;const input=document.createElement(options?'select':'input');if(options)for(const [v,n]of options){const o=document.createElement('option');o.value=v;o.textContent=n;input.append(o);}else input.type=type;input.dataset.forecastStyle=key;input.setAttribute('aria-label',label);const value=d.style[key]??fallback;if(type==='checkbox')input.checked=!!value;else input.value=value;if(type==='number'){input.step='any';input.min=['transparency','stopTransparency','targetTransparency','variance'].includes(key)?'0':'0.00001';if(['transparency','stopTransparency','targetTransparency','variance'].includes(key))input.max='100';}row.append(input);section.append(row);return input;}
    const s=d.style;
    if(d.kind.endsWith('-position')){
      const direction=d.kind==='long-position'?1:-1,entry=d.points[0].price;
      field('accountSize','Account size','number',engine.balance);field('riskDisplayMode','Risk unit','text','percents',[['percents','% of account'],['money','USD amount']]);field('riskPercent','Risk %','number',1);field('riskAmount','Risk amount · USD','number',(s.accountSize||engine.balance)*(s.riskPercent||1)/100);field('lotSize','Lot size','number',100000);field('leverage','Leverage','number',engine.settings.leverage);field('qtyPrecision','Quantity precision','text','2',[['default','Default'],['0','0'],['1','1'],['2','2'],['3','3'],['4','4']]);
      field('$stopPrice','Stop price','number',entry-direction*(s.stopLevel||.0015));field('$targetPrice','Target price','number',entry+direction*(s.profitLevel||.003));field('stopColor','Stop color','color','#f23645');field('targetColor','Target color','color','#089981');field('stopTransparency','Stop transparency','number',80);field('targetTransparency','Target transparency','number',80);field('textColor','Stats text','color','#ffffff');field('compactStats','Compact stats','checkbox',false);field('showStats','Always show stats','checkbox',false);
      const reverse=document.createElement('button');reverse.type='button';reverse.textContent='Reverse position';reverse.onclick=()=>{chart.editDrawing(selectedDrawing,{kind:d.kind==='long-position'?'short-position':'long-position'});const o=chart.getOverlayById(selectedDrawing);o.name=o.native.kind;persist();openDrawingSettings(selectedDrawing);};section.append(reverse);
    }else if(d.kind==='bar-pattern'){
      field('mirrored','Mirror time','checkbox',false);field('flipped','Flip prices','checkbox',false);field('patternMode','Display mode','text','bars',[['bars','OHLC bars'],['oc','Open / close'],['line','Line · close'],['line-open','Line · open'],['line-high','Line · high'],['line-low','Line · low'],['line-hl2','Line · HL2']]);
    }else if(d.kind==='ghost-feed'){
      field('variance','Variance','number',50);field('transparency','Transparency','number',50);
      for(const [key,label,fallback]of [['upColor','Up candles','#26a69a'],['downColor','Down candles','#ef5350'],['borderUpColor','Up borders','#26a69a'],['borderDownColor','Down borders','#ef5350'],['wickColor','Wicks','#737375']]){const input=field('ghost:'+key,label,'color',s.ghostCandle?.[key]||fallback);}
      field('ghost:drawBorder','Candle borders','checkbox',s.ghostCandle?.drawBorder??true);field('ghost:drawWick','Candle wicks','checkbox',s.ghostCandle?.drawWick??true);
    }else if(d.kind==='position-forecast'){
      for(const [key,label,fallback]of [['sourceTextColor','Source text','#ffffff'],['sourceBackColor','Source background','#2962ff'],['sourceStrokeColor','Source border','#2962ff'],['targetTextColor','Target text','#ffffff'],['targetBackColor','Target background','#2962ff'],['targetStrokeColor','Target border','#2962ff'],['successTextColor','Success text','#ffffff'],['successBackground','Success background','#4caf50'],['failureTextColor','Failure text','#ffffff'],['failureBackground','Failure background','#f23645']])field(key,label,'color',fallback);field('transparency','Transparency','number',10);
    }else if(d.kind==='sector'){
      field('sectorColor1','Gradient start','color','#2962ff');field('sectorColor2','Gradient end','color','#9c27b0');field('transparency','Background transparency','number',80);
    }
  }
  function openDrawingSettings(id){
    const o=chart.getOverlayById(id);if(!o?.native)return;selectedDrawing=id;const d=o.native,s=d.style;
    if(d.kind==='fixed-range-volume-profile'){openProfileSettings(id);return;}
    $('drawingSettingsTitle').textContent=d.kind.replaceAll('-',' ')+' settings';
    $('drawingColor').value=s.color||'#2962ff';$('drawingWidth').value=String(s.width||1);$('drawingLineStyle').value=s.lineStyle||'solid';$('drawingText').value=d.text||s.text||'';$('drawingFontSize').value=s.fontSize||14;$('drawingLevelsLabel').hidden=!s.levels;$('drawingLevels').value=(s.levels||[]).filter(l=>l.visible).map(l=>l.coeff).join(', ');$('drawingFillColor').value=/^#[0-9a-f]{6}$/i.test(s.backgroundColor||'')?s.backgroundColor:s.color||'#2962ff';
    for(const [control,key] of [['drawingExtendLeft','extendLeft'],['drawingExtendRight','extendRight'],['drawingPrices','showPriceLabels'],['drawingFill','fillBackground']])$(control).checked=!!s[key];
    $('positionDrawingFields').hidden=true;$('positionDrawingFields').querySelectorAll('input').forEach(input=>input.disabled=true);
    $('drawingAccount').value=s.accountSize||10000;$('drawingRisk').value=s.riskPercent||1;$('drawingStop').value=s.stopLevel||.0015;$('drawingTarget').value=s.profitLevel||.003;
    forecastingSettings(d);
    $('drawingCoordinates').replaceChildren();d.points.forEach((p,i)=>{const row=document.createElement('div');row.className='coordinate-row';const t=document.createElement('input');t.type='datetime-local';t.step='1';t.value=new Date(Number(p.time)*1000).toISOString().slice(0,19);t.dataset.coordinateTime=i;t.setAttribute('aria-label','Point '+(i+1)+' time');const v=document.createElement('input');v.type='number';v.step='any';v.min='.00001';v.value=p.price;v.dataset.coordinatePrice=i;v.setAttribute('aria-label','Point '+(i+1)+' price');row.append(t,v);$('drawingCoordinates').append(row);});
    document.querySelector('[data-settings-tab="style"]').click();$('drawingSettings').showModal();
  }
  $('selectedSettings').onclick=()=>openDrawingSettings(selectedDrawing);
  document.querySelectorAll('[data-settings-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-settings-tab]').forEach(x=>x.classList.toggle('active',x===b));$('drawingStyleFields').hidden=b.dataset.settingsTab!=='style';$('drawingCoordinates').hidden=b.dataset.settingsTab!=='coordinates';});
  $('drawingSettingsForm').onsubmit=e=>{e.preventDefault();safe(()=>{
    const o=chart.getOverlayById(selectedDrawing);if(!o?.native)return;
    const points=o.native.points.map((p,i)=>({time:Date.parse($('drawingCoordinates').querySelector('[data-coordinate-time="'+i+'"]').value+'Z')/1000,price:+$('drawingCoordinates').querySelector('[data-coordinate-price="'+i+'"]').value}));
    if(points.some(p=>!Number.isFinite(p.time)||!Number.isFinite(p.price)||p.price<=0))throw Error('Enter valid point coordinates.');
    const style={color:$('drawingColor').value,width:+$('drawingWidth').value,lineStyle:$('drawingLineStyle').value,fontSize:+$('drawingFontSize').value,text:$('drawingText').value,extendLeft:$('drawingExtendLeft').checked,extendRight:$('drawingExtendRight').checked,showPriceLabels:$('drawingPrices').checked,fillBackground:$('drawingFill').checked,backgroundColor:$('drawingFillColor').value};
    if(!$('drawingLevelsLabel').hidden){const values=$('drawingLevels').value.split(',').map(v=>Number(v.trim()));if(!values.length||values.some(v=>!Number.isFinite(v))||values.length>30)throw Error('Enter up to 30 comma-separated numeric levels.');style.levels=values.map(coeff=>({coeff,color:style.color,visible:true}));}
    for(const input of $('forecastingSettings').querySelectorAll('[data-forecast-style]')){
      const key=input.dataset.forecastStyle,value=input.type==='checkbox'?input.checked:input.type==='number'?+input.value:input.value;
      if(input.type==='number'&&(!Number.isFinite(value)||!input.checkValidity()))throw Error('Enter a valid '+input.getAttribute('aria-label'));
      if(key.startsWith('ghost:'))style.ghostCandle={...o.native.style.ghostCandle,...style.ghostCandle,[key.slice(6)]:value};else style[key]=value;
    }
    if(['long-position','short-position'].includes(o.native.kind)){const direction=o.native.kind==='long-position'?1:-1;style.stopLevel=direction*(points[0].price-style.$stopPrice);style.profitLevel=direction*(style.$targetPrice-points[0].price);delete style.$stopPrice;delete style.$targetPrice;if(style.stopLevel<=0||style.profitLevel<=0)throw Error('Stop and target must be on the correct sides of entry.');}
    chart.editDrawing(selectedDrawing,{points,text:$('drawingText').value,style});persist();showDrawingEditor();$('drawingSettings').close();
  });};
  for(const id of ['priceScaleMode','invertPriceScale'])$(id).onchange=()=>{chart.setScale($('priceScaleMode').value,$('invertPriceScale').checked);requestAnimationFrame(syncLevelHandles);};
  const context=$('chartContext');
  function closeContext(){context.hidden=true;}
  $('chart').addEventListener('contextmenu',e=>{
    e.preventDefault();pause();const r=$('chart').getBoundingClientRect();contextDrawing=chart.drawingAt(e.clientX-r.left,e.clientY-r.top);context.replaceChildren();
    const heading=document.createElement('span');heading.textContent=contextDrawing?chart.getOverlayById(contextDrawing).name.replaceAll('-',' '):'EURUSD · Chart';context.append(heading);
    function action(label,fn){const b=document.createElement('button');b.type='button';b.role='menuitem';b.textContent=label;b.onclick=()=>{closeContext();safe(fn);};context.append(b);}
    if(contextDrawing){const id=contextDrawing,o=chart.getOverlayById(id);action('Settings…',()=>openDrawingSettings(id));action('Clone',()=>{const next=chart.cloneDrawing(id);if(next)drawingIds.push(next);persist();});action(o.lock?'Unlock':'Lock',()=>{chart.overrideOverlay({id,lock:!o.lock});persist();});action('Bring to front',()=>{chart.orderDrawing(id,true);persist();});action('Send to back',()=>{chart.orderDrawing(id,false);persist();});action('Hide',()=>{chart.overrideOverlay({id,visible:false});persist();});action('Remove',()=>{chart.removeOverlay({id});drawingIds=drawingIds.filter(x=>x!==id);persist();});}
    else{action('Reset chart view',()=>{chart.resetView();syncLevelHandles();});action('New order…',openOrder);action('Chart settings…',()=>$('chartSettingsDialog').showModal());action('Object tree…',()=>{renderObjects();$('objectsDialog').showModal();});action('Toggle grid',()=>{chartPreferences.grid=!chartPreferences.grid;applyAppearance();});action('Auto scale',()=>{chart.api.priceScale('right').applyOptions({autoScale:true});syncLevelHandles();});action('Logarithmic scale',()=>{$('priceScaleMode').value='1';$('priceScaleMode').onchange();});action('Remove drawings',()=>{$('clearDrawings').click();});}
    context.hidden=false;context.style.left=Math.min(innerWidth-context.offsetWidth-8,e.clientX)+'px';context.style.top=Math.min(innerHeight-context.offsetHeight-8,e.clientY)+'px';
  });
  $('chart').addEventListener('dblclick',e=>{const r=$('chart').getBoundingClientRect(),id=chart.drawingAt(e.clientX-r.left,e.clientY-r.top);if(id)openDrawingSettings(id);});
  document.addEventListener('pointerdown',e=>{if(!context.contains(e.target))closeContext();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeContext();});

  $('undoDrawing').onclick = () => { const id = drawingIds.pop(); if (id) chart.removeOverlay({ id }); persist(); };
  $('deleteDrawing').onclick = () => { if (selectedDrawing && !selectedDrawing.startsWith('trade-')) { chart.removeOverlay({ id: selectedDrawing }); drawingIds = drawingIds.filter(id => id !== selectedDrawing); selectedDrawing = null; $('drawingEditor').hidden=true; persist(); } else toast('Click a drawing to select it first.'); };
  $('clearDrawings').onclick = () => { chart.removeOverlay({ groupId: 'drawings' }); drawingIds = []; selectedDrawing = null; selectCursor(); persist(); };
  document.querySelectorAll('[data-dismiss]').forEach(b => b.onclick = () => b.closest('dialog').close());
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }));
  $('helpButton').onclick = () => { pause(); $('helpDialog').showModal(); };
  $('settingsButton').onclick = () => { pause(); $('initialBalance').value = engine.settings.initial; $('spread').value = engine.settings.spread; $('commission').value = engine.settings.commission; $('leverage').value = engine.settings.leverage; $('settingsDialog').showModal(); };
  $('settingsForm').onsubmit = e => { e.preventDefault(); safe(()=>{clearTimeout(saveTimer);saveCurrentSession();const next=new Replay.Engine(engine.bars,{initial:+$('initialBalance').value,spread:+$('spread').value,commission:+$('commission').value,leverage:+$('leverage').value});const record=ReplaySessions.create({signature:dataSignature,engine:next.snapshot(),timeframe,startIndex:next.index,drawings:[],indicators:[]},{name:'EURUSD practice · '+new Date().toLocaleDateString()});location.href='/replay?session='+encodeURIComponent(record.id);}); };
  $('jumpButton').onclick = () => { pause(); $('jumpDate').value = new Date(engine.bar.timestamp).toISOString().slice(0,16); $('jumpDialog').showModal(); };
  $('jumpForm').onsubmit = e => { e.preventDefault(); const t = Date.parse($('jumpDate').value + ':00Z'), index = engine.bars.findIndex(b => b.timestamp >= t); if (index < 0) return toast('Choose a time within the supplied data.'); fresh(index); $('jumpDialog').close(); };
  $('editForm').onsubmit = e => { e.preventDefault(); safe(() => { engine.modify(editId, $('editSL').value === '' ? null : +$('editSL').value, $('editTP').value === '' ? null : +$('editTP').value); $('editDialog').close(); refresh(); }); };
  $('exportSession').onclick = () => { pause(); const blob = new Blob([JSON.stringify(session(), null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = `meowpips-session-${stamp(engine.bar.timestamp).slice(0,10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  $('importSession').onclick = () => { pause(); $('importFile').click(); };
  $('importFile').onchange = async e => { try { const file = e.target.files[0]; if (!file) return; if (file.size > 5000000) throw Error('Session file is too large.'); const s = JSON.parse(await file.text()); if (s.signature !== dataSignature) throw Error('This session uses a different candle dataset.'); const restored = new Replay.Engine(engine.bars); restored.restore(s.engine); engine = restored; restoreExtras(s); refresh(true); chart.scrollToRealTime(); toast('Session restored.'); } catch (error) { toast('Import failed: ' + error.message); } e.target.value = ''; };
  document.addEventListener('keydown', e => { if (['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName) || document.querySelector('dialog[open]')) return; if(e.altKey && ['KeyT','KeyH','KeyV','KeyJ','KeyC','KeyF','KeyR'].includes(e.code)){e.preventDefault();document.querySelector('[data-tool="'+({KeyT:'trend-line',KeyH:'horizontal-line',KeyV:'vertical-line',KeyJ:'horizontal-ray',KeyC:'cross-line',KeyF:'fib-retracement',KeyR:'rectangle'}[e.code])+'"]').click();return;}if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();$('undoDrawing').click();return;} if (e.code === 'Space') { e.preventDefault(); play(); } if (e.code === 'ArrowRight') { e.preventDefault(); pause(); next(); } if (e.code === 'Escape') document.querySelector('[data-tool="cursor"]').click(); if (e.code === 'Delete') $('deleteDrawing').click(); });
  window.addEventListener('pagehide', () => { clearTimeout(saveTimer); try { saveCurrentSession(); } catch {} });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(saveTimer);try{saveCurrentSession();}catch(error){$('saveStatus').textContent=error.message;}}});
}
boot();
