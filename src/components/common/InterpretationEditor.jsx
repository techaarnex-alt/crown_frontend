import React, {useEffect, useId, useRef, useState} from 'react';
import {EditorContent, useEditor} from '@tiptap/react';
import {Extension} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {TableKit} from '@tiptap/extension-table';
import {TextStyleKit} from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {plainHtml, safeHtml} from '../../utils/interpretationHtml';
import './InterpretationEditor.css';

function styleAttribute(property) {
  return {default:null,parseHTML:node=>node.style.getPropertyValue(property) || null,
    renderHTML:attrs=>attrs[property] ? {style:property+':'+attrs[property]} : {}};
}
const Layout = Extension.create({
  name:'interpretationLayout',
  addGlobalAttributes() {
    return [
      {types:['paragraph','heading'],attributes:{'margin-left':styleAttribute('margin-left'),'line-height':styleAttribute('line-height')}},
      {types:['tableCell','tableHeader'],attributes:{border:styleAttribute('border'),'background-color':styleAttribute('background-color')}},
    ];
  }
});
const extensions = [StarterKit.configure({link:{openOnClick:false,autolink:false,linkOnPaste:false,
  HTMLAttributes:{target:null,rel:null}},codeBlock:false,code:false}),
  TextStyleKit, TextAlign.configure({types:['heading','paragraph','tableCell','tableHeader']}),
  Superscript,Subscript,Layout,TableKit.configure({table:{resizable:true,allowTableNodeSelection:true}})];
const asHtml = (value,format) => format === 'html' ? safeHtml(value) : plainHtml(value);
export default function InterpretationEditor({value='',contentFormat='plain',onChange,label='Interpretation Text',disabled=false,error}) {
  const id = useId();
  const [full,setFull] = useState(false);
  const [source,setSource] = useState('');
  const dialog = useRef(null);
  const last = useRef({value,contentFormat});
  const [initial] = useState(()=>asHtml(value,contentFormat));
  const handle = useRef(onChange);
  handle.current = onChange;
  const editor = useEditor({
    extensions, editable:!disabled, content:initial,
    editorProps:{attributes:{role:'textbox','aria-label':label,'aria-multiline':'true',id},
      transformPastedHTML:html=>safeHtml(html)},
    shouldRerenderOnTransaction:true,
    onUpdate:({editor})=>{
      const html = editor.getHTML();
      last.current = {value:html,contentFormat:'html'};
      handle.current(html,'html');
    }
  },[]);
  useEffect(()=>{
    if (!editor) return;
    editor.setEditable(!disabled,false);
    if (value !== last.current.value || contentFormat !== last.current.contentFormat) {
      last.current = {value,contentFormat};
      editor.commands.setContent(asHtml(value,contentFormat),{emitUpdate:false});
    }
  },[editor,disabled,value,contentFormat]);
  if (!editor) return null;
  const run = (cmd,...args) => editor.chain().focus()[cmd](...args).run();
  const button = (title,caption,action,active=false) => <button key={title} type="button" title={title}
    aria-label={title} aria-pressed={active} onMouseDown={e=>e.preventDefault()}
    onClick={()=>typeof action==='function'?action():run(action)}>{caption}</button>;
  const menu = (title,items,fn) => <select aria-label={title} title={title} value="" onChange={e=>fn(e.target.value)}>
    <option disabled value="">{title}</option>{items.map(v=><option key={v}>{v}</option>)}</select>;
  const paragraph = editor.isActive('heading')?'heading':'paragraph';
  const indent = delta=>{
    if (editor.isActive('listItem')) return run(delta>0?'sinkListItem':'liftListItem','listItem');
    const n = parseInt(editor.getAttributes(paragraph)['margin-left']) || 0;
    run('updateAttributes',paragraph,{'margin-left':Math.max(0,Math.min(6,n+delta))+'em'});
  };
  const link = ()=>{
    const href = window.prompt('Enter https://, http:// or mailto: link. Clear to remove.',editor.getAttributes('link').href || '');
    if (href === null) return;
    if (!href) return run('unsetLink');
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(href)) return window.alert('Enter a valid web or email link.');
    if (editor.state.selection.empty && !editor.isActive('link'))
      return run('insertContent',{type:'text',text:href,marks:[{type:'link',attrs:{href}}]});
    editor.chain().focus().extendMarkRange('link').setLink({href}).run();
  };
  const table = ()=>{
    const size = window.prompt('Rows x columns (including header)','3 x 3');
    if (size === null) return;
    const [,rows,cols] = size.match(/^\s*(\d+)\s*[xX×]\s*(\d+)\s*$/) || [];
    if (!(rows>0 && rows<=500 && cols>0 && cols<=32)) return window.alert('Use 1–500 rows and 1–32 columns.');
    run('insertTable',{rows:+rows,cols:+cols,withHeaderRow:true});
  };
  const text = editor.getText().trim();
  return <div className={'lis-editor'+(full?' lis-full':'')} onKeyDown={e=>{
    if (e.key==='Escape' && full) {e.stopPropagation();setFull(false);}
  }}>
    {!disabled && <div className="lis-tools" role="group" aria-label="Formatting">
      {button('Undo','↶','undo')}{button('Redo','↷','redo')}
      {menu('Block',['Paragraph','Heading 1','Heading 2','Heading 3','Heading 4','Heading 5','Heading 6'],v=>
        v==='Paragraph'?run('setParagraph'):run('setHeading',{level:Number(v.slice(-1))}))}
      {menu('Font family',['Arial','Verdana','Georgia','Tahoma','Times New Roman','Courier New','Calibri','Helvetica'],v=>run('setFontFamily',v))}
      {menu('Font size',[8,9,10,11,12,13,14,16,18,20,22,24,28,32,36,48],v=>run('setFontSize',v+'pt'))}
      {['Bold','Italic','Underline','Strike','Subscript','Superscript'].map((cmd,i)=>
        button(i===3?'Strikethrough':cmd,['𝐁','𝐼','U̲','S̶','x₂','x²'][i],'toggle'+cmd,editor.isActive(cmd.toLowerCase())))}
      {['Text color','Highlight'].map((name,i)=><label key={name} title={name}>{i?'Fill':'A'}
        <input type="color" aria-label={name} defaultValue={i?'#ffff00':'#000000'}
          onChange={e=>run(i?'setBackgroundColor':'setColor',e.target.value)}/></label>)}
      {['left','center','right','justify'].map(v=>button('Align '+v,v,()=>run('setTextAlign',v),editor.isActive({textAlign:v})))}
      {button('Bullet list','• List','toggleBulletList')}{button('Numbered list','1. List','toggleOrderedList')}
      {button('Outdent','⇤',()=>indent(-1))}{button('Indent','⇥',()=>indent(1))}
      {menu('Line height',['1','1.15','1.25','1.5','1.75','2'],v=>run('updateAttributes',paragraph,{'line-height':v}))}
      {button('Insert link','Link',link)}
      {button('Add Paragraph','+ Paragraph',()=>editor.isActive('table')?
        editor.chain().focus().insertContentAt(editor.state.selection.$from.after(
          Array.from({length:editor.state.selection.$from.depth},(_,i)=>i+1).find(i=>editor.state.selection.$from.node(i).type.name==='table')
        ),{type:'paragraph'}).run():run('splitBlock'))}
      {button('Add Table','+ Table',table)}
      {button('Horizontal line','―','setHorizontalRule')}
      {button('Clear formatting','Clear',()=>editor.chain().focus().unsetAllMarks().clearNodes().resetAttributes('paragraph',['textAlign','margin-left','line-height']).run())}
      {button('HTML source','</>',()=>{setSource(editor.getHTML());dialog.current.showModal();})}
      {button('Fullscreen',full?'Exit fullscreen':'⛶',()=>setFull(!full),full)}
      {editor.isActive('table') && <div className="lis-cell-tools">
        {Object.entries({'Row before':'addRowBefore','Row after':'addRowAfter','Delete row':'deleteRow',
          'Column before':'addColumnBefore','Column after':'addColumnAfter','Delete column':'deleteColumn',
          'Merge cells':'mergeCells','Split cell':'splitCell','Header row':'toggleHeaderRow','Header column':'toggleHeaderColumn',
          'Delete table':'deleteTable'}).map(([name,cmd])=>button(name,name,cmd))}
        {menu('Cell border',['0px','1px','2px','3px','4px'],n=>run('setCellAttribute','border',n+' solid #334155'))}
      </div>}
    </div>}
    <EditorContent editor={editor} className="interpretation-content"/>
    <small>{text?text.split(/\s+/).length:0} words</small>
    {error && <p role="alert">{error}</p>}
    <dialog ref={dialog} aria-label="HTML source">
      <textarea aria-label="Edit HTML" value={source} rows={14} onChange={e=>setSource(e.target.value)}/>
      <button type="button" onClick={()=>dialog.current.close()}>Cancel</button>
      <button type="button" onClick={()=>{editor.commands.setContent(safeHtml(source));dialog.current.close();}}>Apply HTML</button>
    </dialog>
  </div>;
}
