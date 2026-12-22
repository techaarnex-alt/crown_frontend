import React from 'react';
import {safeHtml} from '../../utils/interpretationHtml';
import './InterpretationEditor.css';

export default function InterpretationContent({value, contentFormat}) {
  if (contentFormat !== 'html') return <div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{value}</div>;
  return <div className="interpretation-content" dangerouslySetInnerHTML={{__html:safeHtml(value)}} />;
}
