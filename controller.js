// Reed Delta | Original battle.training Season 3 controller by OpenAI Codex.
// Simulation coordinates use 16.16 fixed point, angles use 4096 steps per turn.
(() => {
  const F = 65536, RAD = 2 * Math.PI / 4096;
  const bearing = (x,y) => Math.round(Math.atan2(y,x) / RAD);
  const diff = (a,b) => ((a-b+6144)&4095)-2048;
  const norm = (x,y) => Math.sqrt(x*x+y*y);
  const clamp = v => Math.round(F*Math.max(-1,Math.min(1,v)));
  let w, h, pass, fields, rules, timeouts, assignments, facing;

  // A reverse flood gives every unit an escape from a dead end. A single
  // field serves every vehicle bound for that circle, even after a detour.
  function flood(goal) {
    const d = new Int32Array(w*h).fill(1e6);
    const q = new Int32Array(w*h);
    let r=0, end=0;
    const x0=goal.x/F, y0=goal.y/F;
    for (let y=Math.floor(y0)-2;y<=y0+2;y++)
      for (let x=Math.floor(x0)-2;x<=x0+2;x++) {
        const i=y*w+x;
        if (pass[i] && norm(x+.5-x0,y+.5-y0)<1.95) {
          d[i]=0; q[end++]=i;
        }
      }
    const steps=[-w,1,w,-1];
    while (r<end) {
      const i=q[r++], cost=d[i]+1, col=i%w;
      for (let j=0;j<4;j++) {
        if ((j===1 && col===w-1) || (j===3 && col===0)) continue;
        const k=i+steps[j];
        if (pass[k] && d[k]>cost) { d[k]=cost; q[end++]=k; }
      }
    }
    return d;
  }
  function cell(u) { return (u.x>>16)+(u.y>>16)*w; }

  // Compare short open corridors using the flood value at each endpoint.
  // Penalise bends, bottlenecks, and teammates already using the same lane.
  function navigate(u, goal, team, emergency) {
    const d=fields[goal], ox=u.x/F, oy=u.y/F;
    const slow=timeouts[u.id]||0;
    let best=1e7, angle=u.heading, reach=0;
    const horizon = slow>5 ? 2.7 : 5.5;
    for (let b=0;b<4096;b+=256) {
      const dx=Math.cos(b*RAD), dy=Math.sin(b*RAD);
      const turn=Math.abs(diff(b,u.heading))/1024;
      let penalty=turn*(slow > 5 ? .1 : .64);
      for (let t=.45;t<=horizon;t+=.45) {
        const x=ox+t*dx,y=oy+t*dy,i=Math.floor(y)*w+Math.floor(x);
        if(x<0 || y<0 || x>=w || y>=h || !pass[i]) break;
        for(const v of team) {
          if(v===u) continue;
          const ax=v.x/F-x, ay=v.y/F-y;
          if (ax*ax+ay*ay<1.8) penalty+=1.35;
        }
        penalty+=.022/pass[i];
        const cost=d[i]+penalty+.12*t;
        if(cost<best) {best=cost; angle=b; reach=t;}
      }
    }
    if (slow>9 && slow%28<14) {
      return {steer: u.id%2?F:-F, throttle:-Math.round(F*.68)};
    }
    const delta=diff(angle,u.heading);
    const rate=rules.units[u.kind].turnRate;
    let drive=Math.abs(delta)>700 ? 0 : Math.abs(delta)>315 ? .38 : reach<1.6 ? .58 : 1;
    if (emergency) drive=1;
    return {steer:clamp(delta/rate), throttle:clamp(drive)};
  }

  // Track a contact's motion for the duration of a simulated projectile.
  function engage(u, obs, team) {
    const spec=rules.units[u.kind], g=spec.gun;
    let best=-Infinity, chosen;
    for (const c of obs.contacts) {
      const dist=norm(c.x-u.x,c.y-u.y);
      if (dist>g.maxRange*1.03 || (c.kind==='drone'&&!g.antiAir)) continue;
      const travel=c.speed*dist/g.shellSpeed;
      const x=Math.round(c.x+Math.cos(c.heading*RAD)*travel);
      const y=Math.round(c.y+Math.sin(c.heading*RAD)*travel);
      const dx=x-u.x,dy=y-u.y,len2=dx*dx+dy*dy;
      let lane=true;
      for(const v of team) {
        if (v===u) continue;
        const vx=v.x-u.x,vy=v.y-u.y;
        const dot=vx*dx+vy*dy;
        if (dot>0 && dot<len2 && (vx*dy-vy*dx)**2 < (.83*F)**2*len2) lane=false;
      }
      if (!lane) continue;
      const angle=bearing(dx,dy);
      const turn=Math.abs(diff(angle,u.turret));
      const value=(c.seenBy.includes(u.id)?18:0)+(1-c.hpFrac/F)*10
        +(c.kind==='mbt'?4:0)-dist/F*.44-turn/512;
      if(value>best) {best=value;chosen={x,y,angle,turn,dist};}
    }
    return chosen;
  }

  globalThis.controller={
    draft(){return ['mbt','apc','mbt'];},
    hello(init) {
      rules=init.rules; w=init.map.width; h=init.map.height;
      pass=Float32Array.from(init.map.terrain,t=>rules.terrainSpeed[t]/F);
      fields=init.objectives.map(flood);
      timeouts={};assignments={};
      const enemy=init.map.spawns[1-init.side];
      const own=init.map.spawns[init.side];
      facing=bearing(enemy[0]-own[0],enemy[1]-own[1]);
      const indices=fields.map((_,i)=>i);
      const centre=indices.sort((a,b)=>init.objectives[b].weight-init.objectives[a].weight)[0];
      const flank=indices.filter(i=>i!==centre).sort((a,b)=>fields[a][cell(init.units[0])]-fields[b][cell(init.units[0])])[0];
      const wing=init.units.filter(u=>u.kind==='mbt').sort((a,b)=>fields[flank][cell(a)]-fields[flank][cell(b)])[0];
      for(const u of init.units) assignments[u.id]=[u===wing ? flank:centre,centre];
    },
    tick(obs) {
      const team=obs.units.filter(u=>u.alive);
      const orders=[];
      for(const u of team) {
        const [assigned,centre]=assignments[u.id];
        const focus=team.length===1 || (assigned!==centre &&
          obs.objectives[centre].owner===1-obs.side && obs.tick>(rules.objectives.centreOpensAt || 0)+6*rules.tickHz && !team.some(v=>v.kind==='apc'));
        const goal=focus?centre:assigned, site=obs.objectives[goal];
        const dist=norm(site.x-u.x,site.y-u.y);
        const order={id:u.id};
        const spec=rules.units[u.kind];
        const mark=engage(u,obs,team);
        const danger=obs.incoming.some(s=>s.ticks<24&&norm(s.x-u.x,s.y-u.y)<3.6*F);
        const inside=dist<site.radius*.78;
        const ready=mark && u.reload<=1 && u.ammo!==0 && mark.turn<=spec.turretRate;
        timeouts[u.id]=u.blocked ? (timeouts[u.id]||0)+1 : 0;
        if(obs.canMove){
          if(!inside||danger) Object.assign(order,navigate(u,goal,team,danger));
          else {
            const turn=diff(mark?mark.angle:facing,u.heading);
            order.steer=clamp(turn/spec.turnRate);
            order.throttle=0;
          }
          if (ready && !danger) {order.throttle=0;order.steer=0;}
        }
        if(mark){
          order.aimAt=[mark.x,mark.y];
          if(ready && u.reload===0) order.fire=true;
        } else order.turret=facing;
        orders.push(order);
      }
      return {units:orders};
    }
  };
})();
