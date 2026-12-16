// Publish a new pointer only after the alternate slot commits.
(()=>{
const A=App,init=A.init,save=A.save,key='heroes_arena_manager_v2',prefix='HA76:';
let db,queued=Promise.resolve(),writing=0,slot=null;
async function store(index,data){
 if(!db)db=await new Promise((ok,no)=>{
  const r=indexedDB.open('heroes-arena-76',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('slots');
  r.onerror=()=>no(r.error);r.onsuccess=()=>ok(r.result)
 });
 return new Promise((ok,no)=>{
  const tx=db.transaction('slots',data?'readwrite':'readonly'),st=tx.objectStore('slots');
  const op=data?st.put(data,index):st.get(index);
  tx.oncomplete=()=>ok(op.result);tx.onabort=()=>no(tx.error)
 })
}
function commit(raw){
 writing++;
 queued=queued.then(async()=>{
  const target=slot===0?1:0;
  await store(target,raw);
  localStorage.setItem(key,prefix+target);slot=target;
  A.showSaveWarning('');return true
 }).catch(()=>{A.showSaveWarning('대용량 저장 실패 · 기존 저장을 유지했습니다. 파일 백업을 이용하세요.');return false}).finally(()=>writing--);
 A.saved76=queued;
 return queued
}
window.addEventListener('beforeunload',e=>{if(writing){e.preventDefault();e.returnValue=''}});
A.init=async function(){
 try{
  const pointer=localStorage.getItem(key);
  if(pointer?.startsWith(prefix)){
   slot=Number(pointer.slice(prefix.length));
   const data=await store(slot);
   if(!data)throw Error('Missing slot');
   this.import76=data
  }
 }catch(e){this.saveLocked=true;this.showSaveWarning('저장소 접근 실패 · 자동 저장을 잠갔습니다.')}
 try{return init.call(this)}finally{delete this.import76}
};
A.save=function(){
 this.failed76=false;
 if(this.saveLocked){this.failed76=true;return false}
 if(slot===null&&!writing&&save.call(this))return true;
 const raw=JSON.stringify(this.state);
 if(slot===null&&!writing&&raw.length<1800000){this.failed76=true;return false}
 commit(raw);return true
};
A.backup76=function(){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(this.state)],{type:'application/json'}));
 a.href=url;a.download='heroes-S'+this.state.season+'-W'+this.state.week+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
};
A.restore76=async function(file){
 if(!file||!confirm('현재 진행을 백업했나요? 유효한 파일이면 해당 시점으로 복원합니다.'))return;
 const prev={state:this.state,saveLocked:this.saveLocked,auction:this.auction,renewal:this.renewal,draft:this.draft};
 try{
  this.import76=await file.text();this.saveLocked=false;this.renewal=null;this.draft=null;
  if(!this.load())throw Error('Invalid file');
  if(!this.save()||this.saved76&&!await this.saved76)throw Error('Storage error');
  location.reload()
 }catch(e){
  Object.assign(this,prev);this.applyHeroPatches();this.showSaveWarning('복원 실패 · 원본을 유지했습니다. 파일과 공간을 확인하세요.')
 }finally{delete this.import76}
}
})();
