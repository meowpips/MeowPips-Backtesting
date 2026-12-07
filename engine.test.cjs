const assert = require('node:assert/strict');
const demoCandles = require('./demo-candles.cjs');
const { Engine, aggregate, parseCSV, lotsForRisk } = require('./engine.js');
const bar = (i, o, h, l, c) => ({ timestamp: Date.UTC(2026,9,1,0,i), open:o, high:h, low:l, close:c, volume:0 });
const bars = [bar(0,1.1,1.101,1.099,1.1),bar(1,1.1,1.103,1.097,1.102),bar(2,1.102,1.104,1.101,1.103)];
function setup(settings = {}) { const e = new Engine(bars, { spread: 0, ...settings }); e.index = 0; return e; }
let e = setup(); e.place({side:'buy',lots:.1,sl:1.099,tp:1.102}); e.step(); assert.equal(e.closed[0].reason, 'SL (both touched)'); assert.ok(Math.abs(e.balance - 9990)<1e-8);
e = setup({spread:1,commission:7}); e.place({side:'buy',lots:1}); assert.ok(Math.abs(e.floating+10)<1e-8); e.close(1); assert.ok(Math.abs(e.balance-9983)<1e-8);
e = setup(); e.place({side:'sell',lots:.1,tp:1.098}); e.step(); assert.equal(e.closed[0].reason,'Take profit'); assert.ok(Math.abs(e.balance-10020)<1e-8);
e = setup(); e.place({side:'buy',type:'stop',lots:.1,price:1.102,sl:1.099}); e.step(); assert.equal(e.orders.length,0); assert.equal(e.closed.length,1);
e = setup({initial:1}); assert.throws(()=>e.place({side:'buy',lots:1}), /margin/);
e = setup(); assert.throws(()=>e.place({side:'buy',lots:.1,sl:1.2})); assert.throws(()=>e.place({side:'buy',type:'limit',lots:.1,price:1.2}));
e = setup(); e.place({side:'sell',lots:.2}); const s=JSON.parse(JSON.stringify(e.snapshot())); const copy=setup(); copy.restore(s); assert.deepEqual(copy.snapshot(),s);
assert.equal(aggregate(bars,0,5)[0].high,1.101); assert.equal(aggregate(bars,1,5)[0].high,1.103); assert.equal(aggregate(bars,1,5).length,1);
// Gap stop uses opening price, not the stale stop level.
e = new Engine([bars[0],bar(1,1.09,1.095,1.085,1.092)],{spread:0}); e.index=0; e.place({side:'buy',lots:.1,sl:1.099}); e.step(); assert.equal(e.closed[0].exit,1.09);
// Sell exits use ask OHLC, including spread.
e=setup({spread:2}); e.place({side:'sell',lots:.1,sl:1.1031}); e.step(); assert.equal(e.closed[0].reason,'Stop loss');
// Pending gaps can improve limits and worsen stops.
e=new Engine([bars[0],bar(1,1.105,1.106,1.104,1.105)],{spread:0});e.index=0;e.place({side:'buy',type:'stop',price:1.102,lots:.1});e.step();assert.equal(e.positions[0].entry,1.105);
e=setup({initial:100,leverage:100});e.place({side:'buy',lots:.05});e.step(); // price rises, position stays open
assert.equal(e.positions.length,1);
const data=parseCSV(demoCandles()); assert.equal(data.length,14400); assert.ok(data.every(b=>b.low<=b.high));
// Weekly candles begin on Monday and use only the revealed history.
const weeks=aggregate(data,data.length-1,10080);
assert.equal(weeks.length,2);assert.ok(weeks.every(b=>new Date(b.timestamp).getUTCDay()===1));
assert.equal(aggregate(data,0,10080)[0].close,data[0].close);
assert.throws(()=>parseCSV('garbage')); assert.throws(()=>parseCSV('2026.10.01,00:00,1,0,2,1,0'));
const merged=parseCSV('2026.10.01,00:01,1.1,1.2,1.0,1.15,0\n2026.10.01,00:00,1.1,1.2,1.0,1.1,0\n2026.10.01,00:01,1.15,1.3,1.1,1.2,0');
assert.equal(merged.length,2);assert.equal(merged[1].open,1.1);assert.equal(merged[1].high,1.3);assert.equal(merged[1].close,1.2);
for(const side of ['buy','sell']) for(const type of ['limit','stop']){
  e=setup(); const entry= side==='buy'?(type==='limit'?1.099:1.101):(type==='limit'?1.101:1.099);
  e.place({side,type,lots:.1,price:entry});e.step();assert.equal(e.orders.length,0);assert.equal(e.positions[0].entry,entry);
}
e=new Engine([bars[0],bar(1,1.1,1.101,1.08,1.08)],{spread:0,initial:100});e.index=0;e.place({side:'buy',lots:.05});e.step();assert.equal(e.closed[0].reason,'Margin stop-out');
e=setup();e.index=bars.length-1;assert.equal(e.step(),false);assert.equal(e.index,bars.length-1);
assert.equal(lotsForRisk(10000,1,1.1,1.099),1);
assert.equal(lotsForRisk(10000,1,1.1,1.098),.5);
assert.equal(lotsForRisk(10000,1,1.1,1.101),1);
assert.equal(lotsForRisk(10000,1,1.1,1.099,7),.93);
assert.equal(lotsForRisk(10000,.5,1.1,1.097),.16);
assert.throws(()=>lotsForRisk(10,.01,1.1,1.099),/minimum/);
assert.throws(()=>lotsForRisk(10000,1,1.1,null));
assert.throws(()=>lotsForRisk(10000,0,1.1,1.099));
for(const pct of [.25,.5,1,2])for(const stop of [1.099,1.098,1.101,1.103]){const lots=lotsForRisk(10000,pct,1.1,stop,7);assert.ok(lots*(Math.abs(1.1-stop)*100000+7)<=10000*pct/100+1e-8);}
console.log(`Engine checks passed · ${data.length} demo candles · ${new Date(data[0].timestamp).toISOString()} → ${new Date(data.at(-1).timestamp).toISOString()}`);
