// Local ZIP handling for ordinary single-volume OOXML workbooks.
const utf8=new TextEncoder()
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0)
 return n
})
function crc32(data){
 let crc=-1
 for(const x of data)crc=(crc>>>8)^crcTable[(crc^x)&255]
 return (crc^-1)>>>0
}
function archive(buffer){
 const bytes=new Uint8Array(buffer), view=new DataView(buffer)
 const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true)
 const files=new Map(),decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b)
 let end=bytes.length-22
 while(end>=0 && end>=bytes.length-65557 && u32(end)!==0x06054b50)end--
 if(end<0||end<bytes.length-65557)throw Error('Use an unencrypted .xlsx file or save the sheet as CSV.')
 let p=u32(end+16),remaining=24000000
 for(let j=0;j<u16(end+10);j++){
   if(u32(p)!==0x02014b50||u16(p+8)&1)throw Error('Invalid or encrypted Excel file.')
   const n=u16(p+28)
   files.set(decode(bytes.subarray(p+46,p+46+n)),p)
   p+=46+n+u16(p+30)+u16(p+32)
 }
 return async function read(name,optional=false){
   const f=files.get(name)
   if(f===undefined){
     if(optional)return null
     throw Error('Missing workbook component. Save the sheet as CSV and retry.')
   }
   const local=u32(f+42),size=u32(f+24),method=u16(f+10)
   if(size>remaining||u32(local)!==0x04034b50)throw Error('Workbook is too large or damaged. Try CSV.')
   remaining-=size
   const start=local+30+u16(local+26)+u16(local+28)
   let raw=bytes.subarray(start,start+u32(f+20))
   if(method===8){
     let inflater
     try{inflater=new DecompressionStream('deflate-raw')}
     catch{throw Error('Update your browser to read compressed Excel files, or use CSV.')}
     const reader=new Blob([raw]).stream().pipeThrough(inflater).getReader()
     const buf=new Uint8Array(size)
     let offset=0
     while(true){
       const {done,value}=await reader.read()
       if(done)break
       if(offset+value.length>size){await reader.cancel();throw Error('Invalid workbook size.')}
       buf.set(value,offset);offset+=value.length
     }
     raw=buf.subarray(0,offset)
   }else if(method!==0)throw Error('Unsupported Excel compression. Try CSV.')
   if(size!==raw.length||crc32(raw)!==u32(f+16))throw Error('Damaged workbook. Try saving a new copy.')
   const xml=decode(raw)
   if(/<!DOCTYPE/i.test(xml))throw Error('Unsupported XML declaration.')
   const doc=new DOMParser().parseFromString(xml,'application/xml')
   if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid Excel XML.')
   return doc
 }
}
const elements=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name))
const rich=node=>elements(node,'t').map(t=>t.textContent).join('')
async function excelTable(buffer){
 const read=archive(buffer)
 const book=await read('xl/workbook.xml')
 const rels=await read('xl/_rels/workbook.xml.rels')
 const sheets=elements(book,'sheet')
 const sheet=sheets.find(s=>!['hidden','veryHidden'].includes(s.getAttribute('state')))
 if(!sheet)throw Error('No visible worksheet.')
 const id=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')
 const rel=elements(rels,'Relationship').find(r=>r.getAttribute('Id')===id)
 const target=rel?.getAttribute('Target')||''
 const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'')
 if(!/^xl\/worksheets\/[^/]+\.xml$/.test(path))throw Error('Choose a workbook with a normal worksheet first.')
 const strings=await read('xl/sharedStrings.xml',true)
 const shared=strings?elements(strings,'si').map(rich):[]
 const data=await read(path),rows=[]
 let width=0
 for(const row of elements(data,'row')){
   const values=[]
   let next=0
   for(const cell of elements(row,'c')){
     const letters=cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
     const index=letters?[...letters].reduce((n,x)=>26*n+x.charCodeAt(0)-64,0)-1:next
     next=index+1
     const kind=cell.getAttribute('t'),v=elements(cell,'v')[0]?.textContent??''
     if(!v&&elements(cell,'f').length)throw Error('A formula has no saved result. Recalculate and save or export a CSV.')
     const text=kind==='inlineStr'?rich(cell):kind==='s'&&v?shared[Number(v)]:kind==='b'&&v?(v==='1'?'TRUE':'FALSE'):v
     if(text===undefined)throw Error('Invalid shared text in Excel file.')
     if(text==='')continue
     if(index>=512)throw Error('Maximum 512 columns.')
     values[index]=text
   }
   if(!values.length)continue
   width=Math.max(width,values.length)
   rows.push(values)
   if(rows.length>50001||width*rows.length>1500000)throw Error('Split the workbook into smaller files.')
 }
 const result=table(rows.map(r=>Array.from({length:width},(_,i)=>r[i]??'')))
 result.sheet=sheet.getAttribute('name')
 return result
}

function zipFiles(files){
 const body=[],directory=[]
 let pos=0,dirSize=0
 function header(size,signature){
   const h=new DataView(new ArrayBuffer(size))
   h.setUint32(0,signature,true)
   return h
 }
 for(const [name,xml] of Object.entries(files)){
   const path=utf8.encode(name),data=utf8.encode(xml)
   const local=header(30,0x04034b50),central=header(46,0x02014b50)
   local.setUint16(4,20,true)
   local.setUint16(12,33,true)
   local.setUint32(14,crc32(data),true)
   local.setUint32(18,data.length,true)
   local.setUint32(22,data.length,true)
   local.setUint16(26,path.length,true)
   central.setUint16(4,20,true)
   new Uint8Array(central.buffer,6,26).set(new Uint8Array(local.buffer,4))
   central.setUint32(42,pos,true)
   body.push(local,path,data)
   directory.push(central,path)
   pos+=30+path.length+data.length
   dirSize+=46+path.length
 }
 const end=header(22,0x06054b50)
 end.setUint16(8,directory.length/2,true)
 end.setUint16(10,directory.length/2,true)
 end.setUint32(12,dirSize,true)
 end.setUint32(16,pos,true)
 return new Blob([...body,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function workbook(rows){
 const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
 const link=(type,path)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+path+'"/></Relationships>'
 function cell(value){
   if(value.length>32767)throw Error('One report cell exceeds the Excel limit. Use CSV export.')
   const safe=value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
   return '<c t="inlineStr"><is><t xml:space="preserve">'+safe+'</t></is></c>'
 }
 const xml=rows.map(row=>'<row>'+row.map(cell).join('')+'</row>').join('')
 return zipFiles({
  '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':link('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Changes" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="3" width="21" customWidth="1"/><col min="4" max="5" width="44" customWidth="1"/></cols><sheetData>'+xml+'</sheetData><autoFilter ref="A1:'+String.fromCharCode(64+rows[0].length)+rows.length+'"/></worksheet>'
 })
}
