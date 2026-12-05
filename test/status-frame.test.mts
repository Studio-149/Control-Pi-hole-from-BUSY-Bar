import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearedPixels,frameIndex,FRAME_STEPS,PERIMETER} from '../src/status-frame.ts';

test('clockwise frame starts at 12 and traverses all four edges once',()=>{
 const indices:number[]=[];
 for(let y=0;y<16;y++)for(let x=0;x<72;x++)if(y===0||y===15||x===0||x===71)indices.push(frameIndex(x,y));
 assert.deepEqual(indices.sort((a,b)=>a-b),Array.from({length:PERIMETER},(_,i)=>i));
 assert.deepEqual([[36,0],[71,0],[71,15],[0,15],[0,0],[35,0]].map(([x,y])=>frameIndex(x,y)),[0,35,50,121,136,171]);
 assert.deepEqual([0,FRAME_STEPS/2,FRAME_STEPS].map(clearedPixels),[172,86,1]);
});
