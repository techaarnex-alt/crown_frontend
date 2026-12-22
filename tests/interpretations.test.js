import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeReportItem} from '../src/utils/reportRows.js';
import {planReportPages} from '../src/utils/reportPagination.js';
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

test('HTML format and explicit blanks survive normalization and publication',()=>{
  const saved=normalizeReportItem({_id:'1',contentFormat:'html',value:'<p><br>&nbsp;</p>'},note('1','a','Old'));
  assert.equal(saved.contentFormat,'html');
  assert.equal(publishedRows({tests:[saved]}).length,0);
  const table={...saved,value:'<table><tr><td>One</td></tr></table>'};
  assert.deepEqual(publishedRows({tests:[table]}),[table]);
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

test('measurement starts with the complete Unicode interpretation and remark',()=>{
  const value='\u03b1 \u00b5\n\n'+'\ud83d\ude42'.repeat(201);
  const pages=planReportPages({tests:[{...note('n','s',value),remark:'End'}]});
  assert.equal(interpretationText(pages[0].rows[0].row),value+'\nEnd');
});

test('mixed parameters and HTML interpretation keep parameters before full-width interpretation',()=>{
  const bookedServices=[{serviceId:'crcl',name:'24 Hour Urine Creatinine Clearance (CrCl)',categoryName:'Clinical Biochemistry',
    parameterDefIds:['p1','p2','i1']}];
  const tests=[
    {reportItemId:'i1',bookedServiceId:'crcl',parameterDefId:'i1',name:'Interpretation',parameterType:'interpretation',
      contentFormat:'html',showTextRemark:true,interpretationOrder:1,value:'<p>Desc</p><table><tr><th>Range</th><th>Meaning</th></tr><tr><td>60-89</td><td>Mildly reduced</td></tr></table>'},
    {reportItemId:'p1',bookedServiceId:'crcl',parameterDefId:'p1',name:'Urine Volume (24 Hours)',value:'900',unit:'mL',range:'800 - 2000'},
    {reportItemId:'p2',bookedServiceId:'crcl',parameterDefId:'p2',name:'Creatinine Clearance',value:'15.63',unit:'mL/min',range:'97 - 137'},
  ];
  const pages=planReportPages({status:'Final',bookedServices,tests});
  assert.equal(pages.length,1);
  assert.deepEqual(pages[0].rows.map(r=>r.row.reportItemId),['p1','p2','i1']);
});
