// Deterministic EUR/USD replay. Source timestamps are kept in source-clock time.
(function(root) {
  const PIP = 0.0001;
  function lotsForRisk(balance, percent, entry, sl, commission = 0) {
    if (![balance, percent, entry, sl, commission].every(Number.isFinite) || balance <= 0 || percent <= 0 || percent > 100 || entry <= 0 || sl <= 0 || entry === sl || commission < 0) throw Error('Set a valid stop loss and risk percentage first.');
    const perLot = Math.abs(entry - sl) * 100000 + commission;
    const lots = Math.min(100, Math.floor((balance * percent / 100 / perLot + 1e-10) * 100) / 100);
    if (lots < 0.01) throw Error('This stop exceeds your risk budget at the minimum 0.01 lot. Reduce the stop distance or increase the risk.');
    return lots;
  }
  function parseCSV(text) {
    const bars = [];
    for (const [i, line] of text.trim().split(/\r?\n/).entries()) {
      const [date, time, ...values] = line.split(',');
      const [open, high, low, close, volume] = values.map(Number);
      const timestamp = Date.parse(date.replaceAll('.', '-') + 'T' + time + ':00Z');
      if (!Number.isFinite(timestamp) || values.length < 5 || ![open, high, low, close, volume].every(Number.isFinite) || low <= 0 || high < Math.max(open, close) || low > Math.min(open, close)) throw Error(`Invalid candle at row ${i + 1}`);
      bars.push({ timestamp, open, high, low, close, volume });
    }
    if (!bars.length) throw Error('No candles found');
    // The supplied file has duplicate and out-of-order minutes. Stable sorting
    // and merging retains all extrema and first-open/last-close in source order.
    bars.sort((a, b) => a.timestamp - b.timestamp);
    const normalized = [];
    for (const b of bars) {
      const previous = normalized.at(-1);
      if (previous?.timestamp === b.timestamp) { previous.high = Math.max(previous.high, b.high); previous.low = Math.min(previous.low, b.low); previous.close = b.close; previous.volume += b.volume; }
      else normalized.push({ ...b });
    }
    return normalized;
  }
  function bucketTime(timestamp, minutes) {
    const period=minutes*60000, offset=minutes===10080?3*86400000:0;
    return Math.floor((timestamp+offset)/period)*period-offset;
  }
  function aggregate(bars, end, minutes) {
    const result = [];
    for (let i = 0; i <= end; i++) {
      const b = bars[i], timestamp = bucketTime(b.timestamp, minutes), last = result.at(-1);
      if (last?.timestamp === timestamp) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume; }
      else result.push({ ...b, timestamp });
    }
    return result;
  }
  class Engine {
    constructor(bars, settings = {}) {
      this.bars = bars;
      this.settings = { initial: 10000, spread: 1, commission: 0, leverage: 100, ...settings };
      this.index = Math.min(720, bars.length - 1);
      this.balance = this.settings.initial;
      this.positions = []; this.orders = []; this.closed = []; this.nextId = 1; this.events = [];
    }
    get bar() { return this.bars[this.index]; }
    get bid() { return this.bar.close; }
    get ask() { return this.bid + this.settings.spread * PIP; }
    pnl(p, price = p.side === 'buy' ? this.bid : this.ask) { return (price - p.entry) * (p.side === 'buy' ? 1 : -1) * p.lots * 100000; }
    get floating() { return this.positions.reduce((s, p) => s + this.pnl(p), 0); }
    get equity() { return this.balance + this.floating; }
    get margin() { return this.positions.reduce((s, p) => s + p.entry * p.lots * 100000 / this.settings.leverage, 0); }
    get freeMargin() { return this.equity - this.margin; }
    levels(side, entry, sl, tp) {
      if (sl != null && (!Number.isFinite(sl) || sl <= 0 || (side === 'buy' ? sl >= entry : sl <= entry))) throw Error('Stop loss must be on the loss side of the entry price.');
      if (tp != null && (!Number.isFinite(tp) || tp <= 0 || (side === 'buy' ? tp <= entry : tp >= entry))) throw Error('Take profit must be on the profit side of the entry price.');
    }
    place({ side, type = 'market', lots, price, sl = null, tp = null }) {
      if (!['buy', 'sell'].includes(side) || !['market', 'limit', 'stop'].includes(type)) throw Error('Invalid order');
      if (!Number.isFinite(lots) || lots < 0.01 || lots > 100 || Math.abs(lots * 100 - Math.round(lots * 100)) > 1e-7) throw Error('Use 0.01–100 lots, in steps of 0.01.');
      const quote = side === 'buy' ? this.ask : this.bid;
      const entry = type === 'market' ? quote : price;
      if (!Number.isFinite(entry) || entry <= 0) throw Error('Enter a valid entry price.');
      if (type !== 'market' && (side === 'buy' ? (type === 'limit' ? entry >= quote : entry <= quote) : (type === 'limit' ? entry <= quote : entry >= quote))) throw Error('Pending entry is on the wrong side of the current price.');
      this.levels(side, entry, sl, tp);
      const order = { id: this.nextId++, side, type, lots, entry, sl, tp, created: this.bar.timestamp };
      if (type === 'market') this.open(order, entry);
      else this.orders.push(order);
      return order;
    }
    open(order, entry) {
      const fee = order.lots * this.settings.commission / 2;
      if (entry * order.lots * 100000 / this.settings.leverage + fee > this.freeMargin) throw Error('Not enough free margin for this position.');
      this.balance -= fee;
      this.positions.push({ ...order, entry, opened: this.bar.timestamp, openFee: fee });
      this.events.push(`#${order.id} ${order.side.toUpperCase()} filled at ${entry.toFixed(5)}`);
    }
    close(id, price, reason = 'Manual') {
      const p = this.positions.find(p => p.id === id);
      if (!p) throw Error('Position no longer exists');
      price ??= p.side === 'buy' ? this.bid : this.ask;
      const closeFee = p.lots * this.settings.commission / 2, gross = this.pnl(p, price);
      this.balance += gross - closeFee;
      this.closed.push({ ...p, exit: price, ended: this.bar.timestamp, reason, pnl: gross - closeFee - p.openFee });
      this.positions = this.positions.filter(p => p.id !== id);
      this.events.push(`#${id} closed · ${reason}`);
    }
    modify(id, sl, tp) {
      const p = [...this.positions, ...this.orders].find(p => p.id === id);
      if (!p) throw Error('Order no longer exists');
      const reference = this.positions.includes(p) ? (p.side === 'buy' ? this.bid : this.ask) : p.entry;
      this.levels(p.side, reference, sl, tp); p.sl = sl; p.tp = tp;
    }
    step() {
      if (this.index >= this.bars.length - 1) return false;
      this.index++;
      const b = this.bar, spread = this.settings.spread * PIP;
      for (const o of [...this.orders]) {
        const shift = o.side === 'buy' ? spread : 0;
        const low = b.low + shift, high = b.high + shift, open = b.open + shift;
        const hit = o.side === 'buy' ? (o.type === 'limit' ? low <= o.entry : high >= o.entry) : (o.type === 'limit' ? high >= o.entry : low <= o.entry);
        if (hit) {
          const entry = o.side === 'buy' ? (o.type === 'limit' ? Math.min(open, o.entry) : Math.max(open, o.entry)) : (o.type === 'limit' ? Math.max(open, o.entry) : Math.min(open, o.entry));
          this.orders = this.orders.filter(p => p.id !== o.id);
          try { this.open(o, entry); } catch (e) { this.events.push(`#${o.id} rejected: ${e.message}`); }
        }
      }
      for (const p of [...this.positions]) {
        const shift = p.side === 'sell' ? spread : 0;
        const low = b.low + shift, high = b.high + shift, open = b.open + shift;
        const stop = p.sl != null && (p.side === 'buy' ? low <= p.sl : high >= p.sl);
        const target = p.tp != null && (p.side === 'buy' ? high >= p.tp : low <= p.tp);
        // M1 OHLC has no intrabar path. Stop wins ties; pending fills use the
        // entire fill candle conservatively. Gaps fill at the opening quote.
        if (stop) this.close(p.id, p.side === 'buy' ? Math.min(open, p.sl) : Math.max(open, p.sl), target ? 'SL (both touched)' : 'Stop loss');
        else if (target) this.close(p.id, p.side === 'buy' ? Math.max(open, p.tp) : Math.min(open, p.tp), 'Take profit');
      }
      if (this.positions.length && this.equity <= this.margin * 0.5) {
        for (const p of [...this.positions]) this.close(p.id, undefined, 'Margin stop-out');
      }
      return true;
    }
    snapshot() { return { version: 1, settings: this.settings, index: this.index, balance: this.balance, positions: this.positions, orders: this.orders, closed: this.closed, nextId: this.nextId }; }
    restore(s) {
      if (s.version !== 1 || !Number.isInteger(s.index) || s.index < 0 || s.index >= this.bars.length || !Number.isFinite(s.balance) || ![s.positions, s.orders, s.closed].every(Array.isArray) || !Number.isFinite(s.settings?.initial) || !Number.isFinite(s.settings?.spread) || s.settings.spread < 0 || !Number.isFinite(s.settings?.leverage) || s.settings.leverage <= 0 || !Number.isFinite(s.settings?.commission) || s.settings.commission < 0) throw Error('Invalid saved session');
      for (const p of [...s.positions, ...s.orders, ...s.closed]) if (!Number.isInteger(p.id) || !['buy', 'sell'].includes(p.side) || !Number.isFinite(p.entry) || !Number.isFinite(p.lots) || p.lots <= 0 || ![p.sl, p.tp].every(v => v == null || Number.isFinite(v))) throw Error('Invalid saved order');
      if (!Number.isInteger(s.nextId) || s.nextId <= Math.max(0, ...s.positions.map(p=>p.id), ...s.orders.map(p=>p.id), ...s.closed.map(p=>p.id))) throw Error('Invalid order sequence');
      for (const key of ['settings', 'index', 'balance', 'positions', 'orders', 'closed', 'nextId']) this[key] = s[key];
      this.events = [];
    }
  }
  const api = { Engine, parseCSV, aggregate, bucketTime, lotsForRisk, PIP };
  if (typeof module !== 'undefined') module.exports = api; else root.Replay = api;
})(typeof window !== 'undefined' ? window : globalThis);
