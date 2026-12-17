
function parse(s){
 s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 const head=s.split('\n')[0].replace(/"(?:[^"]|"")*"/g,''), sep=head.split(';').length>head.split(',').length?';':','
 let rows=[],r=[],v='',q=false,closed=false
 for(let i=0;i<=s.length;i++){
  const ch=s[i]??'\n'
  if(q){if(ch!=='"')v+=ch;else if(s[i+1]==='"'){v+='"';i++}else{q=false;closed=true}}
  else if(ch===sep||ch==='\n'){
   if(r.length>=512)throw Error('Maximum 512 columns.');r.push(v);v='';closed=false
   if(ch==='\n'){if(r.length>1||r[0]!=='')rows.push(r);if(rows.length>50001)throw Error('Maximum 50,000 rows.');r=[]}
  }else if(ch==='"'&&!v&&!closed)q=true
  else if(closed||ch==='"')throw Error('Check the quotation marks in your CSV.')
  else v+=ch
 }
 if(q)throw Error('An opening quote has no closing quote.')
 return table(rows)
}
function table(rows){
 const h=(rows.shift()||[]).map(x=>x.trim())
 if(!h.length||h.length>512||h.includes('')||new Set(h).size!==h.length)throw Error('Use up to 512 columns with unique, nonempty headers.')
 if(rows.some(x=>x.length!==h.length))throw Error('Some rows have a different column count from the header.')
 return {h,rows}
}
function compare(left,right,key){
 function index(f){
  const m=new Map(),k=f.h.indexOf(key)
  for(const r of f.rows){const id=r[k].trim();if(!id||m.has(id))throw Error('Missing or repeated ID. Choose another column.');m.set(id,r)}
  return m
 }
 if(!left.h.includes(key)||!right.h.includes(key))throw Error('Choose a shared key.')
 const a=index(left),b=index(right),out=[],counts={Added:0,Removed:0,Changed:0}
 const order=left.h.map(x=>right.h.indexOf(x))
 const describe=row=>left.h.length===1?'ID only':left.h.map((x,i)=>x===key?null:x+' = '+row[i]).filter(Boolean).join(' · ')
 const fields=left.h.map((x,i)=>[x,i,order[i]]).filter(x=>x[0]!==key)
 for(const id of new Set([...a.keys(),...b.keys()])){
  if(out.length>50000)throw Error('Over 50,000 differences. Split the files into smaller batches.')
  const l=a.get(id),r=b.get(id),status=!l?'Added':!r?'Removed':'Changed'
  if(!l||!r){counts[status]++;out.push([status,id,'Entire row',l?describe(l):'',r?describe(order.map(j=>r[j])):'']);continue}
  let changed=false
  for(const [name,i,j] of fields)if(l[i]!==r[j]){changed=true;out.push([status,id,name,l[i],r[j]])}
  if(changed)counts.Changed++
 }
 if(out.length>50000)throw Error('Over 50,000 differences. Split the files into smaller batches.')
 return {counts,out}
}
function quote(x){return '"'+(/^[\s]*[=+@-]/.test(x)?"'":'')+x.replaceAll('"','""')+'"'}

function suggestKey(left,right){
 const norm=s=>s.toLowerCase().replace(/[ _-]/g,'')
 const missing=h=>h.filter(name=>!right.h.includes(name))
 if(left.h.length!==right.h.length||missing(left.h).length)
   throw Error('Headers must match. Only in earlier file — '+(missing(left.h).join(', ')||'none')+'. Only in latest — '+(right.h.filter(x=>!left.h.includes(x)).join(', ')||'none')+'.')
 function ids(file,name){
   const i=file.h.indexOf(name), set=new Set()
   for(const row of file.rows){
     const id=row[i].trim()
     if(!id||set.has(id))return null
     set.add(id)
   }
   return set
 }
 let best='',score=-1
 for(const name of left.h){
   const a=ids(left,name)
   if(!a)continue
   const b=ids(right,name)
   if(!b)continue
   const priority=/^(sku|id|isbn|ean|upc|email|code|barcode|.*id|productcode|ordernumber)$/.test(norm(name))
   let overlap=0
   for(const value of a)if(b.has(value))overlap++
   const rank=(priority?2:0)+overlap/Math.max(1,a.size,b.size)
   if(rank>score){best=name;score=rank}
 }
 if(!best)throw Error('No unique column found. Include a shared ID with no duplicates or blanks.')
 return best
}
