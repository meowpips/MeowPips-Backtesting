import { createChart, CandlestickSeries, BarSeries, AreaSeries, LineSeries } from 'lightweight-charts';
import { DrawingManager, defaultStyleFor, OVERLAY_SPECS, hitTestKind, makeCoords, cacheImage, decodeImage, volumeProfileStyle } from 'lightweight-charts-drawing';
import { SMA, EMA, BollingerBands, RSI, MACD, Stochastic, ATR } from 'technicalindicators';

// Keep replay/trading independent of the chart vendor. Drawing gestures are
// supplied by the installed drawing library, not implemented in this adapter.
const kinds={segment:'trend-line',rayLine:'ray',straightLine:'extended-line',horizontalStraightLine:'horizontal-line',horizontalRayLine:'horizontal-ray',verticalStraightLine:'vertical-line',priceChannelLine:'parallel-channel',fibonacciLine:'fib-retracement',rectangle:'rectangle',brush:'brush',simpleAnnotation:'text',simpleTag:'price-label',measure:'date-and-price-range'};
const toPoint=p=>({time:p.timestamp/1000,price:p.value});
window.ReplayChart={tools:Object.keys(OVERLAY_SPECS),profileStyle:volumeProfileStyle,init(id){
  const host=document.getElementById(id);
  const api=createChart(host,{autoSize:true,layout:{background:{color:'#0b0c0f'},textColor:'#aab4c4',fontSize:13,attributionLogo:true},timeScale:{timeVisible:true,secondsVisible:false,rightOffset:10,barSpacing:9},rightPriceScale:{borderVisible:false,scaleMargins:{top:.12,bottom:.12}},localization:{locale:'en-US',timeFormatter:t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ')}});
  let series,manager,data=[],style='candle_solid',armed=null,counter=0,requestDraw,interval='5';
  const overlays=new Map(),studies=new Map();
  const candles=()=>data.map(b=>({time:b.timestamp/1000,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume??0}));
  const seriesData=()=>style==='area'?data.map(b=>({time:b.timestamp/1000,value:b.close})):candles();
  function snapshot(o){
    const d=o.nativeId&&manager.get(o.nativeId);
    if(d){o.native=JSON.parse(JSON.stringify(d));o.points=d.points.map(p=>({timestamp:Number(p.time)*1000,value:p.price}));o.lock=!!d.locked;o.visible=!d.hidden;o.styles={line:{color:d.style.color,size:d.style.width},text:{color:d.style.color}};}
    return o;
  }
  function bindManager(){
    manager=new DrawingManager(api,series,{bars:()=>candles(),interval,timeInfo:()=>({timeZone:'Etc/UTC',intraday:true})});
    manager.on('add',d=>{
      if(!armed)return;
      const o=armed;armed=null;o.nativeId=d.id;o.currentStep=-1;
      const forecasting=['long-position','short-position','position-forecast','bar-pattern','ghost-feed','sector'].includes(d.kind);
      manager.update({...d,style:{...d.style,...(!forecasting?{color:o.styles?.line?.color||d.style.color,width:Math.round(o.styles?.line?.size||2)}:{}),...(d.kind==='table'&&o.tableCells?{tableCells:o.tableCells}:{}),...(['long-position','short-position'].includes(d.kind)?{accountSize:o.accountSize||10000,riskPercent:1,lotSize:100000,leverage:o.leverage||100,qtyPrecision:'2'}:{})},text:o.extendData,glyph:d.kind==='font-icon'?o.extendData:d.glyph,locked:!!o.lock,hidden:o.visible===false});
      o.onDrawEnd?.({overlay:snapshot(o)});
    });
    manager.on('selection',ids=>{const o=[...overlays.values()].find(o=>ids.includes(o.nativeId));if(o)o.onSelected?.({overlay:snapshot(o)});});
    manager.on('gestureEnd',()=>{for(const o of overlays.values())if(o.nativeId)o.onPressedMoveEnd?.({overlay:snapshot(o)});});
    manager.on('remove',d=>{const o=[...overlays.values()].find(o=>o.nativeId===d.id);if(o){overlays.delete(o.id);o.onRemoved?.({overlay:o});}});
    manager.on('textEdit',async d=>{const text=await window.ReplayChart.editText('Drawing text',d.text||'');if(text!==null&&manager.get(d.id)){manager.update({...manager.get(d.id),text});for(const o of overlays.values())if(o.nativeId===d.id)o.onPressedMoveEnd?.({overlay:snapshot(o)});}});
    manager.on('tableEdit',async(d,cell)=>{const text=await window.ReplayChart.editText('Edit table cell',d.style.tableCells?.[cell[0]]?.[cell[1]]||'');if(text!==null&&manager.get(d.id)){manager.setTableCellText(d.id,cell,text);for(const o of overlays.values())if(o.nativeId===d.id)o.onPressedMoveEnd?.({overlay:snapshot(o)});}manager.endTableEdit();});
  }
  function makeSeries(){
    series=api.addSeries(style==='area'?AreaSeries:style==='ohlc'?BarSeries:CandlestickSeries,{priceFormat:{type:'price',precision:5,minMove:.00001},priceLineVisible:true,lastValueVisible:true});
    series.setData(seriesData());bindManager();
    // Order preview shading is a trading UI primitive, separate from drawings.
    series.attachPrimitive({attached(p){requestDraw=p.requestUpdate;},paneViews:()=>[{zOrder:()=> 'bottom',renderer:()=>({draw(target){target.useMediaCoordinateSpace(({context,mediaSize})=>{for(const o of overlays.values())if(o.name==='tradeZones'&&o.points.length===3){const y=o.points.map(p=>series.priceToCoordinate(p.value));if(y.some(v=>v==null))continue;for(let i=1;i<=2;i++){context.fillStyle=i===1?'#ff00551c':'#39ff1417';context.fillRect(Math.max(0,mediaSize.width-240),Math.min(y[0],y[i]),220,Math.abs(y[0]-y[i]));}}});}})}]});
  }
  makeSeries();
  function drawLevel(o){if(o.line)series.removePriceLine(o.line);o.line=series.createPriceLine({price:o.points[0].value,color:o.styles?.line?.color||'#39ff14',lineWidth:1,lineStyle:2,axisLabelVisible:true,title:''});}
  function addNative(o){
    const kind=kinds[o.name]||o.name;
    const native=o.native?{...o.native,id:o.id}:{id:o.id,kind,points:o.points.map(toPoint),style:{...defaultStyleFor(kind),color:o.styles?.line?.color||'#2962ff',width:Math.round(o.styles?.line?.size||2)},text:o.extendData,locked:!!o.lock,hidden:o.visible===false};
    o.nativeId=manager.add(native);o.currentStep=-1;
    if(o.imageData)decodeImage(o.imageData).then(img=>{cacheImage(native.image.name,img);manager.redraw();}).catch(()=>{});
  }
  function recalc(study){
    const values=data.map(b=>b.close),high=data.map(b=>b.high),low=data.map(b=>b.low),close=values;
    let output;
    if(study.name==='MA')output=SMA.calculate({period:20,values});
    if(study.name==='EMA')output=EMA.calculate({period:20,values});
    if(study.name==='BOLL')output=BollingerBands.calculate({period:20,stdDev:2,values});
    if(study.name==='RSI')output=RSI.calculate({period:14,values});
    if(study.name==='MACD')output=MACD.calculate({values,fastPeriod:12,slowPeriod:26,signalPeriod:9,SimpleMAOscillator:false,SimpleMASignal:false});
    if(study.name==='KDJ')output=Stochastic.calculate({high,low,close,period:14,signalPeriod:3}).map(v=>({...v,j:3*v.k-2*v.d}));
    if(study.name==='ATR')output=ATR.calculate({high,low,close,period:14});
    const offset=data.length-output.length;
    study.lines.forEach((line,i)=>line.setData(output.flatMap((v,j)=>{const value=study.keys[i]?v[study.keys[i]]:v;return Number.isFinite(value)?[{time:data[offset+j].timestamp/1000,value}]:[];})));
  }
  function setData(){series.setData(seriesData());for(const s of studies.values())recalc(s);manager.redraw();}
  const bridge={
    vendor:'TradingView Lightweight Charts',api,
    setInterval(value){interval=value;manager.setInterval(value);},
    async prepareImage(file){const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Could not read image'));r.readAsDataURL(file);});const img=await decodeImage(dataUrl);const name='image-'+Date.now();cacheImage(name,img);return {imageData:dataUrl,image:{name,width:img.width,height:img.height}};},
    drawingAt(x,y){
      const coords=makeCoords(api,series,candles);
      const list=[...overlays.values()].reverse();
      for(const o of list){const d=o.nativeId&&manager.get(o.nativeId);if(!d||d.hidden)continue;const pts=d.points.map(p=>({x:coords.timeToX(p.time),y:coords.priceToY(p.price)}));if(pts.some(p=>p.x==null||p.y==null))continue;if(hitTestKind(d,pts,{x,y},api.timeScale().width(),api.panes()[0].getHeight(),coords)){manager.select([d.id]);return o.id;}}
      return null;
    },
    editDrawing(id,changes){const o=overlays.get(id),d=o?.nativeId&&manager.get(o.nativeId);if(d){manager.update({...d,...changes,style:{...d.style,...changes.style}});snapshot(o);}},
    cloneDrawing(id){const o=overlays.get(id);if(!o)return null;const d=snapshot(o);return bridge.createOverlay({...d,id:undefined,native:{...d.native,id:undefined,points:d.native.points.map(p=>({...p,price:p.price+.0003}))},points:d.points.map(p=>({...p,value:p.value+.0003}))});},
    orderDrawing(id,front){const o=overlays.get(id);if(o?.nativeId)front?manager.bringToFront(o.nativeId):manager.sendToBack(o.nativeId);},
    resetView(){api.priceScale('right').applyOptions({autoScale:true});api.timeScale().applyOptions({barSpacing:9});bridge.scrollToRealTime();},
    setScale(mode,invert){api.priceScale('right').applyOptions({mode:+mode,invertScale:!!invert,autoScale:true});},
    setStyles(s){
      const next=s.candle.type;
      if(next!==style){
        const saved=[...overlays.values()].map(snapshot);const range=api.timeScale().getVisibleLogicalRange();
        const previous=series;manager.destroy();style=next;makeSeries();api.removeSeries(previous);
        for(const o of saved){o.line=null;o.nativeId=null;if(o.name==='tradeLevel')drawLevel(o);else if(o.name!=='tradeZones'&&o.currentStep===-1)addNative(o);}
        if(range)api.timeScale().setVisibleLogicalRange(range);
      }
      const light=document.documentElement.dataset.theme==='light';
      api.applyOptions({layout:{background:{color:light?'#ffffff':'#0b0c0f'},textColor:s.xAxis.tickText.color},grid:{vertLines:{visible:s.grid.show,color:s.grid.vertical.color},horzLines:{visible:s.grid.show,color:s.grid.horizontal.color}},crosshair:{mode:0,vertLine:{visible:s.crosshair.show,labelVisible:s.crosshair.show,color:s.crosshair.vertical.line.color},horzLine:{visible:s.crosshair.show,labelVisible:s.crosshair.show,color:s.crosshair.horizontal.line.color}}});
      const b=s.candle.bar;
      series.applyOptions(style==='area'?{lineColor:b.upColor,topColor:light?'#16a34a33':'#39ff1433',bottomColor:'transparent'}:style==='ohlc'?{upColor:b.upColor,downColor:b.downColor}:{upColor:style==='candle_stroke'?'transparent':b.upColor,downColor:style==='candle_stroke'?'transparent':b.downColor,borderUpColor:b.upColor,borderDownColor:b.downColor,wickUpColor:b.upColor,wickDownColor:b.downColor});
      manager.redraw();
    },
    getDataList:()=>data,
    applyNewData(d){data=d.slice();setData();},
    updateData(b){const last=data.at(-1);if(last&&last.timestamp===b.timestamp)data[data.length-1]=b;else data.push(b);series.update(style==='area'?{time:b.timestamp/1000,value:b.close}:{time:b.timestamp/1000,open:b.open,high:b.high,low:b.low,close:b.close});for(const s of studies.values())recalc(s);manager.redraw();},
    createOverlay(o){
      o={visible:true,lock:false,points:[],...o,id:o.id||'drawing-'+(++counter)+'-'+Date.now()};overlays.set(o.id,o);
      if(o.name==='tradeLevel'){o.currentStep=-1;drawLevel(o);}
      else if(o.name==='tradeZones'){o.currentStep=-1;requestDraw?.();}
      else if(o.points.length)addNative(o);
      else{if(armed){overlays.delete(armed.id);}armed=o;o.currentStep=0;manager.setMagnet(o.mode==='strong_magnet'?'strong':'off');if(o.name==='image'&&o.image){manager.addImage(o.image);}else manager.setTool(kinds[o.name]||o.name);}
      return o.id;
    },
    getOverlayById(id){const o=overlays.get(id);return o?snapshot(o):null;},
    overrideOverlay(p){const o=overlays.get(p.id);if(!o)return;Object.assign(o,p);if(o.name==='tradeLevel')drawLevel(o);else if(o.nativeId){const d=manager.get(o.nativeId);if(d)manager.update({...d,points:p.points?p.points.map(toPoint):d.points,locked:o.lock,hidden:o.visible===false,style:{...d.style,color:p.styles?.line?.color||d.style.color,width:Math.round(p.styles?.line?.size||d.style.width)}});}if(p.mode)manager.setMagnet(p.mode==='strong_magnet'?'strong':'off');requestDraw?.();},
    removeOverlay(filter){for(const o of [...overlays.values()])if(!filter||filter.id===o.id||filter.groupId&&filter.groupId===o.groupId){if(armed===o){armed=null;manager.setTool(null);}if(o.line)series.removePriceLine(o.line);if(o.nativeId)manager.remove(o.nativeId);overlays.delete(o.id);}requestDraw?.();},
    convertToPixel(p){return {x:p.timestamp?api.timeScale().timeToCoordinate(p.timestamp/1000):0,y:series.priceToCoordinate(p.value)};},
    convertFromPixel(p){return {value:series.coordinateToPrice(p.y),timestamp:Number(api.timeScale().coordinateToTime(p.x||0))*1000};},
    createIndicator(name,_,pane){
      const overlay=pane.id==='candle_pane',index=overlay?0:api.panes().length;
      const keys=name==='BOLL'?['upper','middle','lower']:name==='MACD'?['MACD','signal','histogram']:name==='KDJ'?['k','d','j']:[null];
      const lines=keys.map((key,i)=>api.addSeries(LineSeries,{color:['#e7a23b','#9877e7','#40b9ca'][i],lineWidth:1,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'price',precision:overlay?5:3,minMove:overlay?.00001:.001}},index));
      if(!overlay)api.panes()[index].setHeight(110);
      const s={name,keys,lines};studies.set(name,s);recalc(s);return name;
    },
    removeIndicator(_,name){const s=studies.get(name);if(s){s.lines.forEach(l=>api.removeSeries(l));studies.delete(name);}},
    scrollToRealTime(){api.timeScale().scrollToPosition(10,false);},
    scrollToTimestamp(t){if(!Number.isFinite(t))return;const index=data.findIndex(b=>b.timestamp>=t);if(index>=0)api.timeScale().setVisibleLogicalRange({from:index-50,to:index+50});},
    resize(){api.resize(host.clientWidth,host.clientHeight);},
    subscribeAction(_,fn){api.timeScale().subscribeVisibleLogicalRangeChange(fn);},
    setPriceVolumePrecision(){},setBarSpace(n){api.timeScale().applyOptions({barSpacing:n});},setOffsetRightDistance(n){api.timeScale().applyOptions({rightOffset:n/9});},
    cancelDrawing(){manager.setTool(null);armed=null;},
  };
  return bridge;
}};
