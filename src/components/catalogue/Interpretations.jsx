import React from 'react';
import InterpretationEditor from '../common/InterpretationEditor';

export default function Interpretations({ templates, only, onChange, hasParameters }) {
  const update = (id, fields) => onChange(templates.map(item => item.id === id ? { ...item, ...fields } : item));
  const add = () => {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
    onChange([...templates, { id, name: '', contentFormat:'html', defaultResult: '', showTextRemark: true }]);
  };
  return <section className="catalogue-parameters-panel mt-6">
    <h3>Report Interpretations / Remarks</h3>
    <p>Add interpretation text that appears below test parameters when Show on report is enabled.</p>
    <button className="cat-btn-secondary" type="button" onClick={add}>+ Add Interpretation</button>
    {templates.length > 0 && !hasParameters && <label style={{display:'block', marginTop:12}}>
      <input type="checkbox" style={{width:'auto'}} checked={only}
        onChange={event => onChange(templates, event.target.checked)} /> Interpretations only (no regular result)
    </label>}
    {templates.map(item => <div className="catalogue-parameters-panel mt-4" key={item.id}>
      <label>Interpretation Name / Heading
        <input required maxLength={200} value={item.name} onChange={event => update(item.id, {name:event.target.value})} />
      </label>
      <label style={{display:'block',marginBlock:10}}>
        <input type="checkbox" style={{width:'auto'}} checked={item.showTextRemark}
          onChange={event => update(item.id, {showTextRemark:event.target.checked})} /> Show on report
      </label>
      <div>Interpretation Text</div>
      <InterpretationEditor value={item.defaultResult} contentFormat={item.contentFormat}
        onChange={(defaultResult,contentFormat)=>update(item.id,{defaultResult,contentFormat})}/>
      <button type="button" className="cat-btn-secondary"
        onClick={() => onChange(templates.filter(other => other.id !== item.id))}>Remove interpretation</button>
    </div>)}
  </section>;
}
