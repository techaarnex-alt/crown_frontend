import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeReportItem} from '../src/utils/reportRows.js';
import {planReportPages,splitReportPage} from '../src/utils/reportPagination.js';
import {withInterpretations, interpretationText} from '../src/utils/interpretations.js';
import {publishedRows} from '../src/utils/reportVisibility.js';

const note = (id, service, value, order = 1) => ({
  reportItemId:id, name:'Note', value, parameterType:'interpretation', inputType:'text',
  showTextRemark:true, bookedServiceId:service, interpretationOrder:order
});

test('false, cleared text and snapshot ID survive refresh',()=>{
  const saved=normalizeReportItem({_id:'1',showTextRemark:false,value:''},note('1','a','Old'));
  assert.equal(saved.value,'');
  assert.equal(saved.showTextRemark,false);
  assert.equal(saved.reportItemId,'1');
});

test('publication filters after ID selection, including stale visibility and review',()=>{
  const tests=[note('a','s',' '),{...note('b','s','secret'),showTextRemark:false},
    note('c','s','Published'),note('d','s','Not selected'),{...note('e','s','Default'),needsReview:true}];
  assert.deepEqual(publishedRows({tests,status:'Final',finalResultIds:['a','b','c','e']}),[tests[2]]);
  assert.equal(interpretationText({value:'same',remark:'same'}),'same');
  assert.equal(interpretationText({value:'',remark:'More'}),'More');
});

test('mixed normal, calculated and note order is scoped by booking even with shared names',()=>{
  const bookedServices=['CBC','LFT','KFT'].map(serviceId=>({serviceId,name:serviceId}));
  const tests=bookedServices.flatMap(({serviceId})=>[note(serviceId+'2',serviceId,'second',2),
    {bookedServiceId:serviceId,reportItemId:serviceId+'0',name:'Note',value:'0',inputType:'text'},
    note(serviceId+'1',serviceId,'first'),{bookedServiceId:serviceId,reportItemId:serviceId+'3',value:'3',
      formulaSnapshot:{},calculation:{status:'CALCULATED'}}]);
  const expected=bookedServices.flatMap(({serviceId})=>[0,3,1,2].map(n=>serviceId+n));
  assert.deepEqual(withInterpretations(tests).map(row=>row.reportItemId),expected);
  assert.deepEqual(planReportPages({status:'Draft',tests,bookedServices}).flatMap(p=>p.rows.map(e=>e.key)),expected);
});

test('multi-page splitting preserves every paragraph and Unicode character once',()=>{
  const value='\u03b1 \u00b5\n\n'+'\ud83d\ude42'.repeat(201);
  const pages=planReportPages({tests:[{...note('n','s',value),remark:'End'}]});
  const next=splitReportPage(splitReportPage(pages,0),1);
  assert.equal(next.map(p=>p.rows[0].fragment).join(''),value+'\nEnd');
  assert.ok(next.slice(1).every(p=>p.rows[0].continuation));
});