(function(root) {
  'use strict';
  const PREFIX='meowpips-session-v2:', MIGRATED='meowpips-sessions-migrated-v2';
  function createStore(storage) {
    const clone=value=>JSON.parse(JSON.stringify(value));
    function get(id){const raw=storage.getItem(PREFIX+id);if(!raw)return null;return JSON.parse(raw);}
    function list(includeTrash=false){const rows=[];for(let i=0;i<storage.length;i++){const key=storage.key(i);if(!key?.startsWith(PREFIX))continue;try{const row=JSON.parse(storage.getItem(key));if(row.id&&row.state?.engine&&(includeTrash||!row.deletedAt))rows.push(row);}catch{}}return rows.sort((a,b)=>b.updatedAt-a.updatedAt);}
    function put(row){storage.setItem(PREFIX+row.id,JSON.stringify(row));return clone(row);}
    function create(state,meta={}){if(!state?.engine||typeof state.signature!=='string')throw Error('Invalid session.');const now=Date.now();return put({id:root.crypto?.randomUUID?.()||'s-'+now+'-'+Math.random().toString(36).slice(2),name:String(meta.name||'Untitled session').trim().slice(0,80),strategy:String(meta.strategy||'').slice(0,80),status:meta.status==='completed'?'completed':'in-progress',favorite:!!meta.favorite,createdAt:meta.createdAt||now,updatedAt:now,revision:0,state:clone(state)});}
    function patch(id,changes){const row=get(id);if(!row)throw Error('Session not found.');for(const key of ['name','strategy','status','favorite','deletedAt'])if(key in changes)row[key]=changes[key];row.name=String(row.name).trim().slice(0,80);if(!row.name)throw Error('Enter a session name.');return put(row);}
    function update(id,state,revision){const row=get(id);if(!row||row.deletedAt)throw Error('Session is in trash. Export your work or restore it from the dashboard.');if(row.revision!==revision)throw Error('This session changed in another tab. Export your work before reloading.');return put({...row,state:clone(state),updatedAt:Date.now(),revision:row.revision+1});}
    function duplicate(id){const row=get(id);if(!row)throw Error('Session not found.');return create(row.state,{name:row.name+' · Copy',strategy:row.strategy});}
    function migrate(){if(storage.getItem(MIGRATED))return;let current,meta,archive;try{current=JSON.parse(storage.getItem('meowpips-replay-v1'));meta=JSON.parse(storage.getItem('meowpips-session-meta'))||{};archive=JSON.parse(storage.getItem('meowpips-session-archive'))||[];}catch{throw Error('Old saves could not be read. Export your browser data before resetting it.');}const old=[...(current?[{id:'legacy-current',state:current,meta}]:[]),...(Array.isArray(archive)?archive:[]).map(row=>({id:'legacy-'+row.id,state:row.session,meta:row.meta||{}}))];for(const item of old){if(!item.state?.engine||!item.state.signature||get(item.id))continue;const now=Date.now();put({id:item.id,name:String(item.meta.name||'EURUSD practice').slice(0,80),strategy:String(item.meta.strategy||''),status:'in-progress',favorite:false,createdAt:item.meta.createdAt||now,updatedAt:now,revision:0,state:item.state});}storage.setItem(MIGRATED,'1');}
    return {get,list,create,patch,update,duplicate,migrate};
  }
  const api={createStore};
  if(typeof module!=='undefined')module.exports=api;
  else root.ReplaySessions=createStore(root.localStorage);
})(typeof window!=='undefined'?window:globalThis);
