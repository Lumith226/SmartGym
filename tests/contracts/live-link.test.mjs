import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { setImmediate as turn } from 'node:timers/promises';
import test from 'node:test';

// Isolate browser I/O, keeping the production queue, framing, timeouts and finish logic.
const ts = await readFile(new URL('../../frontend/components/pose-live-link.ts', import.meta.url), 'utf8');
const source = stripTypeScriptTypes(ts.replace(/^import .*pose-client';/, 'const pose = async () => ({consentVersion:"test",streamPath:"/live"});'));
const {openPoseLink} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

function frame(index, generation = 1) {
  const meta = new TextEncoder().encode(JSON.stringify({generation, frame_id:index, timestamp:index / 10}));
  const size = new ArrayBuffer(4);
  new DataView(size).setUint32(0, meta.length, true);
  return new Blob([size, meta, new Uint8Array([index])]);
}

async function fixture(t) {
  const sockets = [], events = [];
  const original = globalThis.WebSocket;
  globalThis.window = {location:{origin:'https://localhost'}};
  globalThis.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    packets = [];
    finishes = 0;
    constructor() {
      sockets.push(this);
      queueMicrotask(() => this.reply({type:'ready'}));
    }
    reply(data) { this.onmessage({data:JSON.stringify(data)}); }
    send(data) {
      if (typeof data === 'string') {
        assert.equal(JSON.parse(data).type,'finish');
        this.finishes++;
        this.reply({type:'finished',resultId:'confirmed'});
      } else {
        const view = new DataView(data);
        this.packets.push([view.getUint32(0), Number(view.getBigUint64(4)), view.getUint8(12)]);
        this.reply({type:'ack',frameSeq:view.getUint32(0)});
      }
    }
    close() { this.readyState=3; this.onclose(); }
    complete(count=0) { this.reply({type:'frame',frame_id:this.packets.length,rep_count:count}); }
  };
  const link = openPoseLink({squat:'squat'});
  t.after(() => { link.close(); globalThis.WebSocket=original; delete globalThis.window; });
  link.onmessage = ({data}) => events.push(JSON.parse(data));
  const configure = generation => link.send(JSON.stringify({type:'configure',source:'video',exercise:'squat',generation}));
  configure(1);
  link.send(frame(1));
  await turn();
  return {link,sockets,events,configure};
}

test('ACK does not release a second frame; finish waits for ordered media and one confirmation', async t=>{
  const {link,sockets:[ws]}=await fixture(t);
  link.send(frame(2)); link.send(frame(3));
  const result=link.endSession(true);
  assert.equal(link.endSession(true),result);
  await turn();
  assert.equal(ws.packets.length,1);
  for(let i=1;i<=3;i++) {
    assert.deepEqual(ws.packets.at(-1),[i,i*100,i]);
    ws.complete(); await turn();
  }
  assert.equal(ws.finishes,0);
  assert.deepEqual(ws.packets.at(-1),[4,450,3]);
  ws.complete(1);
  assert.equal(await result,'confirmed');
  assert.equal(ws.packets.length,4);
  assert.equal(ws.finishes,1);
});

test('tail is limited to five frames even without a new rep',async t=>{
  const {link,sockets:[ws]}=await fixture(t);
  const result=link.endSession(true);
  for(let i=0;i<6;i++){ws.complete(1);await turn();}
  assert.equal(await result,'confirmed');
  assert.equal(ws.packets.length,6);
});

test('reset discards superseded frames without saving the old segment',async t=>{
  const {link,sockets,configure}=await fixture(t);
  link.send(frame(2));configure(2);link.send(frame(3,2));
  await turn();
  assert.equal(sockets[0].finishes,0);
  assert.equal(sockets[0].readyState,3);
  assert.deepEqual(sockets[1].packets,[[1,300,3]]);
});

test('a disconnect during drain cannot invent a result',async t=>{
  const {link,sockets:[ws]}=await fixture(t);
  const result=link.endSession(true);
  ws.close();
  assert.equal(await result,null);
  assert.equal(ws.finishes,0);
});

test('overflow stops the segment and informs the studio',async t=>{
  const {link,events,sockets:[ws]}=await fixture(t);
  const next=frame(2);
  for(let i=0;i<900;i++) link.send(next);
  assert.ok(events.some(x=>x.type==='error' && x.message.includes('đầy')));
  assert.equal(await link.endSession(true),null);
  assert.equal(ws.finishes,0);
});
