// Small synthetic observations for the Season 3 controller. No SDK or network.
const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./controller.js');
const agent = globalThis.controller;
const F = 65536;
const units = agent.draft().map((kind,i) => ({
  kind, id:i+1, x:3*F, y:(8+3*i)*F, alive:true, heading:0,
  turret:0, reload:0, ammo:kind === 'apc' ? -1 : 18
}));
const objectives = [[12,11,4],[6,5,2],[18,17,2]].map(([x,y,weight]) =>
  ({x:x*F, y:y*F, radius:3*F, owner:null, weight}));
const spec = {turnRate:34, turretRate:51, gun:{maxRange:30*F, shellSpeed:3*F}};
const setup = {
  map:{width:26, height:24, terrain:Array(26*24).fill(0), spawns:[[3,11],[21,11]]},
  side:0, rules:{terrainSpeed:[F],units:{mbt:spec,apc:spec},tickHz:20,objectives:{centreOpensAt:500}},
  units, objectives
};
const obs = {tick:200,side:0,units,objectives,contacts:[],incoming:[],canMove:true};
test('draft stays inside twelve points',()=>{
  const cost={mbt:4,apc:3};
  assert.ok(agent.draft().reduce((s,k)=>s+cost[k],0)<=12);
});
test('no startup motion and no orders to dead units',()=>{
  agent.hello(setup);
  const orders=agent.tick({...obs,canMove:false,units:[{...units[0],alive:false},...units.slice(1)]}).units;
  assert.deepEqual(orders.map(u=>u.id),[2,3]);
  for(const u of orders) assert.ok(!('throttle' in u || 'steer' in u));
});
test('orders stay integral, bounded and deterministic across map reloads',()=>{
  agent.hello(setup);
  const a=agent.tick(obs);
  agent.hello(setup);
  assert.deepEqual(agent.tick(obs),a);
  for(const order of a.units) for(const k of ['throttle','steer'])
    assert.ok(Number.isInteger(order[k]) && Math.abs(order[k])<=F);
});
test('a teammate in the lane prevents a shot',()=>{
  const contact={id:22,kind:'mbt',x:15*F,y:8*F,hpFrac:F,speed:0,heading:0,seenBy:[1]};
  const formation={...obs,contacts:[contact]};
  agent.hello(setup);
  assert.equal(agent.tick(formation).units[0].fire,true);
  const blocked={...formation,units:[units[0],{...units[1],x:7*F,y:8*F},units[2]]};
  assert.ok(!agent.tick(blocked).units[0].fire);
});
