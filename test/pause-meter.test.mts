import {test} from 'node:test';
import assert from 'node:assert/strict';
import {remainingDots,syncPause} from '../src/pause-meter.ts';

test('confirmed 30 second pause loses one dot per 2.5 seconds',()=>{
 const meter=syncPause(undefined,29.9,100,30);
 assert.deepEqual([100,2499,2500,10000,29999,30000].map(t=>remainingDots(meter,t)),[12,12,11,8,1,0]);
});

test('existing timers start from observed time; routine polls do not restart dots',()=>{
 const meter=syncPause(undefined,60,1000);
 assert.equal(remainingDots(meter,1000),12);
 assert.equal(remainingDots(meter,31000),6);
 assert.equal(syncPause(meter,30.1,31000),meter);
 assert.notEqual(syncPause(meter,50,31000),meter);
 assert.equal(syncPause(meter,null,31000),undefined);
});
