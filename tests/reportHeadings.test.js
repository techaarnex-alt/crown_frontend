import test from 'node:test';
import assert from 'node:assert/strict';
import { planReportPages, splitReportPage } from '../src/utils/reportPagination.js';
import { headingsAt } from '../src/utils/reportHeadings.js';

const cbc = 'COMPLETE BLOOD COUNT';
const full = '8f871e81ae73c7e84ceac393';
const legacy = '6afea8b3a66c8e089c37e27b';
const dlc = 'DIFFERENTIAL LEUCOCYTE COUNT';
const ids = ['6afea8aea66c8e089c37e23d','6afea8aea66c8e089c37e23e','6afea8aea66c8e089c37e240',
  '6afea8aea66c8e089c37e23f','6afea8aea66c8e089c37e241'];
const service = (bookableTestId, serviceId='cbc') => ({ bookableTestId, serviceId, name:bookableTestId===full||bookableTestId===legacy?'Complete Blood Count':bookableTestId });
const row = (testId, i) => ({ reportItemId:String(i), testId, name:'Shared label', value:String(i),
  unit:'%', range:'0-100', bookedServiceId:'cbc' });
const report = (tests, parent=full) => ({ status:'Final', bookedServices:[service(parent)], tests });
const labels = pages => pages.flatMap(p=>p.rows.flatMap((_,i)=>headingsAt(p.rows,i)).filter(Boolean));
const results = pages => pages.flatMap(p=>p.rows.map(e=>e.row));

for (const [parent,count] of [[full,47],[legacy,15]]) {
  test(count+' rows preserve identities, ordering, values, ranges and units',()=>{
    const tests = Array.from({length:count},(_,i)=>row(ids[i-2],i));
    const original = structuredClone(tests);
    const pages = planReportPages(report(tests,parent));
    assert.deepEqual(labels(pages),[cbc,dlc]);
    assert.deepEqual(results(pages),original);
    assert.deepEqual(pages.map(p=>p.rows.length), count===47?[15,15,15,2]:[15]);
  });
}

test('only published DLC members trigger headings, including zero',()=>{
  const r = {...report([...ids.map(row),row(null,5)]), isPartial:true};
  for(const selected of [['0','3'],['0'],['5'],[]]){
    const pages=planReportPages({...r,finalResultIds:selected});
    assert.deepEqual(labels(pages),selected.includes('0')?[cbc,dlc]:selected.length?[cbc]:[]);
    assert.deepEqual(results(pages),r.tests.filter(t=>selected.includes(t.reportItemId)));
  }
});

test('draft visibility resolves before grouping, preserving calculated observations',()=>{
  const tests=ids.map(row);
  tests[0].value=' ';
  tests[1].formulaSnapshot={};
  tests[1].calculation={status:'PENDING_INPUTS'};
  tests[2].formulaSnapshot={};
  tests[2].calculation={status:'CALCULATED'};
  const pages=planReportPages({...report(tests),status:'Draft'});
  assert.deepEqual(results(pages),tests.slice(2));
  assert.deepEqual(labels(pages),[cbc,dlc]);
});

test('local IDs are scoped to full CBC and legacy master parameter IDs to legacy CBC',()=>{
  const tests=['6bc07b9d493866b5c347dc09','54400b8210ce7b4c2a4e8ed3','6b23b22b9e0694de8955b371',
    '8baf3b3e622934848949bed3','6b23b22b9e0694de8955b389'].map((parameterDefId,i)=>({...row(null,i),parameterDefId}));
  assert.deepEqual(labels(planReportPages(report(tests))),['COMPLETE BLOOD COUNT',dlc,
    'ABSOLUTE DIFFERENTIAL COUNT','RBC INDICES','PLATELET INDICES']);
  assert.deepEqual(labels(planReportPages(report(tests,legacy))),[cbc]);
  assert.deepEqual(labels(planReportPages(report(ids.map((parameterDefId,i)=>({...row(null,i),parameterDefId})),legacy))),[cbc,dlc]);
});

test('isolates repeated bookings, standalone DLC, KFT and LFT',()=>{
  const bookedServices=[full,legacy,'a7ee57cff6e668c2fb0c2738','kft','lft'].map((p,i)=>({...service(p,'svc'+i),...(i===2?{name:dlc}:{})}));
  const tests=bookedServices.map(({serviceId},i)=>({...row(ids[i],i),bookedServiceId:serviceId}));
  const pages=planReportPages({tests,bookedServices});
  assert.deepEqual(pages.map(p=>labels([p])),[[cbc,dlc],[cbc,dlc],[dlc],['KFT'],['LFT']]);
  assert.deepEqual(results(pages),tests);
});

test('unknown, conflicting and unresolved booking metadata leaves results intact',()=>{
  const tests=[row(null,0),{...row(ids[0],1),groupPath:['Unknown']},{...row(ids[0],2),bookableTestId:'other'},
    {...row(ids[0],3),bookedServiceId:'missing'}];
  const pages=planReportPages(report(tests));
  assert.deepEqual(labels(pages),[cbc,'UNKNOWN']);
  assert.deepEqual(results(pages),tests);
  assert.deepEqual(labels(planReportPages(report([{...row(null,1),groupPath:['RBC Indices']}]))),[cbc,'RBC INDICES']);
});

test('measured reflow moves heading with first member and recalculates boundaries',()=>{
  const tests=Array.from({length:19},(_,i)=>row(ids[i-14],i));
  const pages=planReportPages(report(tests));
  assert.deepEqual(labels(pages),[cbc,dlc,dlc]);
  const next=splitReportPage(pages,0);
  assert.deepEqual(labels(next),[cbc,dlc]);
  assert.deepEqual(headingsAt(next[1].rows,0),[dlc]);
  assert.deepEqual(results(next),tests);
  const narrative=splitReportPage(planReportPages(report([{...row(ids[0],0),remark:'Long remark'}])),0);
  assert.deepEqual(labels(narrative),[cbc,dlc]);
});

test('separated primary rows keep one CBC title per booking in custom order',()=>{
  const tests=['6afea8ada66c8e089c37e234',ids[2],'6afea8aea66c8e089c37e23c'].map((key,i)=>({
    ...row(key,i),displayOrder:2-i,
  }));
  const pages=planReportPages({...report(tests),hasCustomItemOrder:true});
  assert.deepEqual(labels(pages),['COMPLETE BLOOD COUNT',dlc]);
  assert.deepEqual(results(pages),[...tests].reverse());
});

test('independent bookings across departments use snapshot paths and preserve result data',()=>{
  const names=['Differential Leucocyte Count','Liver Function Test','Kidney Function Test',
    'Lipid Profile','Thyroid','Iron Profile','Urine Routine','Stool Routine','Future panel','Future panel'];
  const departments=['Haematology','Biochemistry','Serology & Immunology','Clinical Pathology','Cytology',
    'Microbiology','Endocrinology','Histopathology','Others','Miscellaneous'];
  const bookedServices=names.map((name,i)=>({serviceId:'s'+i,name,bookableTestId:name,categoryName:departments[i]}));
  const tests=bookedServices.flatMap(({serviceId,name},i)=>['A','A','B'].map((key,j)=>({
    ...row(ids[j],3*i+j), bookedServiceId:serviceId,groupPath:i===2?[]:[name,'Nested',key]
  })));
  const pages=planReportPages({status:'Final',bookedServices,tests});
  assert.equal(pages.length,10);
  pages.forEach((page,i)=>{
    assert.equal(page.department,departments[i]);
    assert.deepEqual(labels([page]),[names[i].toUpperCase(),...(i===2?[]:['NESTED','A','B'])]);
  });
  assert.deepEqual(results(pages),tests);
});

test('legacy titles, single tests, and ambiguous catalogue links',()=>{
  const sample={...row('shared',0),name:'Glucose'};
  assert.deepEqual(labels(planReportPages({tests:[{...sample,parentPanelName:'Blood Sugar'}]})),['BLOOD SUGAR']);
  const bookedServices=[{serviceId:'cbc',bookableTestId:'one',name:'Glucose'}];
  const groups=[{catalogTests:[{_id:'one',parameters:['A','B'].map(name=>({name,children:[{id:name,testId:'shared'}]}))}]}];
  const resolve=fields=>labels(planReportPages({bookedServices,tests:[{...sample,...fields}]},groups));
  assert.deepEqual(resolve({}),[]);
  assert.deepEqual(resolve({parameterDefId:'B'}),['B']);
  assert.deepEqual(resolve({parameterDefId:'A',groupPath:['Saved']}),['SAVED']);
  assert.deepEqual(resolve({parameterDefId:'B',testId:'unrelated'}),[]);
});
