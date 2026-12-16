// Combat-only worker. No save state or DOM access.
'use strict';
self.window=self;
self.Image=class {};
self.document={createElement:()=>({})}; // Sprite initialization only, no canvas rendering.
importScripts('heroes.js?v=762f','traits.js?v=762f','powers.js?v=762f','battle.js?v=762f','club.js?v=762f');
self.onmessage=({data:{cfg,key,draws,stats}})=>{
 for(const [id,hp,atk,aspd] of stats)Object.assign(GAME_DATA.HERO_MAP[id],{hp,atk,aspd});
 const rnd=Club.rng(key);
 Math.random=()=>rnd(0,4294967295)/4294967296;
 for(let i=0;i<draws;i++)Math.random();
 postMessage(BattleEngine.simulateInstantMatch(cfg));
};
