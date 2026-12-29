import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareStop } from '../src/features/trips/stopRegistration.ts';
const base = {mode:'manual',inProgress:true,name:'Portoviejo - PRUEBA',odometer:'12050',note:'Registro ficticio',sample:null,now:100000};
test('manual stop without GPS keeps its place and mileage without inventing coordinates',()=>{
 const result=prepareStop(base); assert.equal(result.ok,true);
 assert.deepEqual(result.data,{location:base.name,odometer_km:12050,notes:base.note});
});
test('manual stop requires a place and an odometer',()=>{
 assert.equal(prepareStop({...base,name:'  '}).field,'guide-stop-name');
 assert.equal(prepareStop({...base,odometer:'  '}).field,'guide-odometer');
});
test('GPS shortcut rejects missing, stale, future and invalid coordinates',()=>{
 for(const sample of [null,{lat:-0.95,lng:-80.7,capturedAt:0},{lat:-0.95,lng:-80.7,capturedAt:100001},{lat:91,lng:0,capturedAt:100000},{lat:0,lng:181,capturedAt:100000},{lat:NaN,lng:0,capturedAt:100000}]) {
  assert.equal(prepareStop({...base,mode:'gps',sample}).ok,false);
 }
});
test('fresh GPS shortcut has coordinates and a descriptive fallback name',()=>{
 const result=prepareStop({...base,mode:'gps',name:'',odometer:'',sample:{lat:-0.95,lng:-80.7,capturedAt:99999}});
 assert.equal(result.ok,true); assert.equal(result.data.latitude,-0.95); assert.match(result.data.location,/^Parada GPS/);
 assert.equal('odometer_km' in result.data,false);
});
test('manual stop discards stale GPS and validates mileage',()=>{
 const result=prepareStop({...base,sample:{lat:-0.95,lng:-80.7,capturedAt:0}});
 assert.equal(result.ok,true); assert.equal('latitude' in result.data,false);
 for(const odometer of ['-1','2.5','NaN','Infinity','9007199254740992']) assert.equal(prepareStop({...base,odometer}).ok,false);
});
test('stops are rejected when the trip is not in progress',()=>{
 assert.equal(prepareStop({...base,inProgress:false}).ok,false);
});
