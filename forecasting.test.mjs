import assert from 'node:assert/strict';
import { sceneOf, defaultStyleFor } from 'lightweight-charts-drawing';
// Layout-only canvas measurement; outcome logic still uses the actual renderer.
globalThis.document={createElement:()=>({getContext:()=>null})};
let bars=[];
const coords={bars:()=>bars,pipSize:()=>.00001,timeInfo:()=>({timeZone:'Etc/UTC',intraday:true}),priceToY:p=>500-(p-1.1)*10000,timeToBarIndex:t=>t/60,barIndexToX:i=>i*20,timeToX:t=>t/3};
const forecast={id:'forecast-test',kind:'position-forecast',points:[{time:0,price:1.1},{time:120,price:1.102}],style:defaultStyleFor('position-forecast')};
const draw=()=>JSON.stringify(sceneOf(forecast,[{x:100,y:300},{x:300,y:250}],{w:1000,h:600,coords,selected:true}));
const bar=(time,high=1.101)=>({time,open:1.1,high,low:1.099,close:1.1});
bars=[bar(0),bar(60)];
assert(!draw().includes('SUCCESS')&&!draw().includes('FAILURE'),'Forecast cannot know an unrevealed target candle');
bars.push(bar(120,1.103));
assert(draw().includes('SUCCESS'),'Revealed target candle should resolve a reached projection');
bars=[bar(0),bar(60),bar(120),bar(180)];
assert(draw().includes('FAILURE'),'Missed projection should fail after its deadline candle');
console.log('Forecast checks passed: pending, success, failure, no unrevealed candle access');
