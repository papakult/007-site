'use strict';
const endpoint=document.getElementById('form').dataset.api;
const el=id=>document.getElementById(id);
const form=el('form'),button=el('create'),reader=el('reader'),warning=el('warning');
function element(tag,text){
  const item=document.createElement(tag);
  item.textContent=text;
  return item
}
function show(doc,count){
  const url=new URL(doc.url);
  if(!['https:','http:'].includes(url.protocol)||url.href!==new URL(el('url').value.trim()).href)throw Error();
  const link=element('a','Посмотреть предложение на '+url.hostname);
  link.href=url.href;link.target='_blank';link.rel='noopener noreferrer nofollow ugc';
  const p=element('p','');p.append(link);
  const slots=Array.from({length:3},()=>document.createElement('div'));
  const status=element('div',count?'Статья готова. Создаем иллюстрации…':'Иллюстрации отключены.');
  status.className='progress';status.setAttribute('role','status');
  reader.replaceChildren(element('h2',doc.title),status,slots[0],element('p',doc.intro),element('h3',doc.heading1),
    slots[1],element('p',doc.body1),p,element('h3',doc.heading2),slots[2],element('p',doc.body2));
  reader.focus({preventScroll:true});
  if(matchMedia('(max-width: 820px)').matches)reader.scrollIntoView({block:'start'});
  else window.scrollTo(0,0);
  return {slots,status,count,shown:0,done:false,labels:[doc.title,doc.heading1,doc.heading2]}
}
async function photo(state,item){
  const i=item.position;
  if(!Number.isInteger(i)||i<0||i>=state.count||typeof item.image!=='string'||item.image.length>5600000)return;
  const image=new Image();
  image.alt='Иллюстрация. '+state.labels[i];
  image.src='data:image/jpeg;base64,'+item.image;
  try{await image.decode()}catch{return}
  if(image.naturalWidth<512||image.naturalHeight<512||image.naturalWidth>2048||image.naturalHeight>2048)return;
  state.slots[i].replaceChildren(image);state.shown++;
  state.status.textContent='Готово иллюстраций '+state.shown+' из '+state.count+'.'
}
let busy=false;
button.disabled=!endpoint;
if(!endpoint)warning.textContent='Сервис еще не подключен.';
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!endpoint)return;
  if(location.protocol!=='https:'){warning.textContent='Для создания статьи нужен подключенный HTTPS-сервер.';return}
  const topic=el('topic').value.trim(),url=el('url').value.trim();
  if(!topic||!url){warning.textContent='Заполните оба поля.';return}
  busy=true;button.disabled=true;el('topic').readOnly=el('url').readOnly=true;
  reader.replaceChildren(element('p','Готовим текст по вашей теме…'));warning.textContent='';button.textContent='Готовим статью…';
  let state;
  const started=Date.now();
  const clock=setInterval(()=>{
    if(!state)button.textContent='Готовим статью… '+Math.round((Date.now()-started)/1000)+' с';
  },1000);
  try{
    const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Trial':'007'},
      body:JSON.stringify({topic,url}),redirect:'error',credentials:'omit',signal:AbortSignal.timeout(560000)});
    if(!res.ok){warning.textContent=(await res.json()).error||'Сервис временно недоступен.';return}
    if(!res.headers.get('content-type')?.includes('application/x-ndjson'))throw Error();
    const stream=res.body.getReader(),decoder=new TextDecoder();
    let buf='';
    while(true){
      const {done,value}=await stream.read();
      if(done)break;
      buf+=decoder.decode(value,{stream:true});
      let pos;
      while((pos=buf.indexOf('\n'))>=0){
        const item=JSON.parse(buf.slice(0,pos));buf=buf.slice(pos+1);
        if(item.type==='error'){warning.textContent=item.error;return}
        if(item.type==='article'&&!state){
          state=show(item.doc,item.count);
          button.textContent=item.count?'Готовим иллюстрации…':'Статья готова'
        }else if(item.type==='image')await photo(state,item);
        else if(item.type==='done')state.done=true
      }
      if(buf.length>5650000)throw Error()
    }
    if(!state?.done)throw Error();
    if(state.count){
      if(state.shown===state.count)state.status.remove();
      else state.status.textContent='Текст готов. Не все иллюстрации удалось получить.'
    }
  }catch{
    if(state)state.status.textContent='Загрузка иллюстраций прервалась. Текст и ссылка доступны.';
    else warning.textContent='Не удалось получить статью. Автоматического повтора не будет.'
  }finally{clearInterval(clock);if(!state)reader.replaceChildren(element('p','Здесь появится ваша статья'));busy=false;button.disabled=false;button.textContent='Создать статью';el('topic').readOnly=el('url').readOnly=false}
});
