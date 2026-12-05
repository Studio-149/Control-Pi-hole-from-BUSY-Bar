import {test} from 'node:test';
import assert from 'node:assert/strict';
import {remainingSteps,syncPause} from '../src/pause-meter.ts';

test('confirmed 30 second pause advances in 32 steps',()=>{
 const meter=syncPause(undefined,29.9,100,30);
 assert.deepEqual([100,2499,2500,10000,29999,30000].map(t=>remainingSteps(meter,t)),[32,30,30,22,1,0]);
});

test('existing timers start from observed time; routine polls do not reset progress',()=>{
 const meter=syncPause(undefined,60,1000);
 assert.equal(remainingSteps(meter,1000),32);
 assert.equal(remainingSteps(meter,31000),16);
 assert.equal(syncPause(meter,30.1,31000),meter);
 assert.notEqual(syncPause(meter,50,31000),meter);
 assert.equal(syncPause(meter,null,31000),undefined);
});
