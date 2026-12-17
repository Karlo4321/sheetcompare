const $=id=>document.getElementById(id)
const files=[null,null],inputs=[$('a'),$('b')]
let version=0,report,filter,shown,sample=false
function clearResults(){
 $('results').hidden=true
 $('msg').textContent=''
 $('body').replaceChildren()
 report=null
}
function refresh(){
 clearResults()
 $('reset').hidden=!files.some(Boolean)
 $('go').disabled=$('key').disabled=true
 $('key').replaceChildren(new Option('Auto-detect an ID column',''))
 $('hint').textContent='Your files stay on this device.'
 files.forEach((f,i)=>{
   const el=inputs[i].parentNode
   el.classList.toggle('ready',!!f)
   el.querySelector('.file').textContent=f?'✓':'↑'
   const title=el.querySelector('strong')
   title.textContent=f?f.name:'Choose file or drop here'
   el.querySelector('small').textContent=f?f.rows.length+' rows · '+f.h.length+' columns'+(f.sheet?' · '+f.sheet:'')+' · Replace':'CSV or XLSX · 5 MB max'
 })
 if(!files.every(Boolean))return
 try{
   const key=suggestKey(...files)
   $('key').replaceChildren(...files[0].h.map(h=>new Option(h,h)))
   $('key').value=key
   $('key').disabled=$('go').disabled=false
   $('hint').textContent='Suggested key — '+key+'. Check that it identifies the same records in both files.'
 }catch(err){$('msg').textContent=err.message}
}
const requests=[0,0]
function clearAll(){
 version++;sample=false
 files.fill(null)
 inputs.forEach(input=>input.value='')
 refresh()
}
async function choose(i,file){
 if(!file)return
 if(sample)clearAll()
 const id=++requests[i],current=version
 files[i]=null
 refresh()
 inputs[i].parentNode.querySelector('strong').textContent='Reading…'
 try{
   if(file.size>5000000||!/[.](csv|xlsx)$/i.test(file.name))throw Error('Choose a CSV or XLSX file up to 5 MB.')
   const data=/[.]csv$/i.test(file.name)?parse(await file.text()):await excelTable(await file.arrayBuffer())
   if(current!==version||requests[i]!==id)return
   files[i]={...data,name:file.name}
   refresh()
 }catch(err){
   if(current!==version||requests[i]!==id)return
   refresh()
   $('msg').textContent=file.name+' — '+err.message
 }
}
inputs.forEach((input,i)=>{
 input.onchange=()=>{choose(i,input.files[0]);input.value=''}
 const drop=input.parentNode
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
 drop.ondragleave=()=>drop.classList.remove('over')
 drop.ondrop=e=>{
   e.preventDefault();drop.classList.remove('over')
   const list=e.dataTransfer.files
   if(list.length===2){clearAll();choose(0,list[0]);choose(1,list[1])}
   else if(list.length===1)choose(i,list[0])
   else $('msg').textContent='Drop one or two files.'
 }
})
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('drop',e=>e.preventDefault())
function render(){
 const lines=filter==='All'?report.out:report.out.filter(r=>r[0]===filter)
 $('body').replaceChildren()
 for(const row of lines.slice(0,shown)){
   const tr=$('body').insertRow()
   row.forEach((value,i)=>{
     const td=tr.insertCell()
     td.textContent=value
     if(!i)td.className=value
   })
 }
 for(const button of $('filters').children)button.setAttribute('aria-pressed',String(filter===button.dataset.filter))
 $('more').hidden=lines.length<=shown
 $('summary').textContent=!report.out.length?'No differences found.':Math.min(lines.length,shown)+' of '+lines.length+' report lines · One line per edited field. Downloads include all changes.'
}
function show(){
 clearResults()
 try{
   const key=$('key').value
   report=compare(...files,key)
   $('id').textContent=key
   $('heading').textContent=sample?'Sample results':'Comparison results'
   $('filters').replaceChildren()
   const all=Object.values(report.counts).reduce((a,b)=>a+b,0)
   for(const [name,count] of Object.entries({All:all,...report.counts})){
     const button=document.createElement('button')
     button.dataset.filter=button.className=name
     button.textContent=name+' · '+count
     button.onclick=()=>{filter=name;shown=100;render()}
     $('filters').append(button)
   }
   $('csv').disabled=$('xlsx').disabled=!all
   filter='All';shown=100
   render()
   $('results').hidden=false
   $('results').focus({preventScroll:true})
   $('results').scrollIntoView({block:'start'})
 }catch(err){$('msg').textContent=err.message}
}
function save(ext){
 try{
   const rows=[['Status','ID ('+$('key').value+')','Field','Earlier','Latest'],...report.out]
   const file=ext==='xlsx'?workbook(rows):new Blob(['\uFEFF',rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
   const link=document.createElement('a')
   link.download='changes.'+ext
   link.href=URL.createObjectURL(file)
   document.body.append(link);link.click();link.remove()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }catch(err){$('msg').textContent=err.message;$('msg').scrollIntoView()}
}
$('key').onchange=()=>{
 clearResults()
 $('hint').textContent='Make sure each ID is unique in both files.'
}
$('go').onclick=show
$('reset').onclick=clearAll
$('more').onclick=()=>{shown+=100;render()}
$('csv').onclick=()=>save('csv')
$('xlsx').onclick=()=>save('xlsx')
$('sample').onclick=()=>{
 clearAll()
 sample=true
 const earlier='Product,SKU,Price EUR,Stock\nCable,S-101,9,12\nStand,S-102,18,8\nCharger,S-103,24,16\nHub,S-108,42,10'
 const latest='SKU,Product,Price EUR,Stock\nS-102,Stand,18,8\nS-103,Charger,27,13\nS-108,Hub,37,10\nS-112,Monitor,190,7'
 files[0]={name:'January.csv',...parse(earlier)}
 files[1]={name:'February.csv',...parse(latest)}
 refresh();show()
}
if(location.hash==='#demo')$('sample').click()
