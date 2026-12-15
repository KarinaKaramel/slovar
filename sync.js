// Google Drive sync for the Slovar PWA. Token is held in memory only.
const SLOVAR_GOOGLE_CLIENT_ID='461161432318-p58q8crdr5iomt8sbm035r9rhrdumm48.apps.googleusercontent.com';
const SLOVAR_STORAGE_KEY='slovar-progress-v1';
let slovarAccessToken=null;
function slovarRead(){try{return JSON.parse(localStorage.getItem(SLOVAR_STORAGE_KEY)||'{"known":[],"review":[],"tests":[]}')}catch{return {known:[],review:[],tests:[]}}}
function slovarWrite(x){localStorage.setItem(SLOVAR_STORAGE_KEY,JSON.stringify(x))}
function slovarStatus(t){const el=document.querySelector('#sync');if(el)el.textContent=t}
async function slovarGoogleLogin(){
  if(!window.google?.accounts?.oauth2){slovarStatus('Google Sign-In загружается. Обновите страницу через несколько секунд.');return}
  const client=google.accounts.oauth2.initTokenClient({client_id:SLOVAR_GOOGLE_CLIENT_ID,scope:'openid email profile https://www.googleapis.com/auth/drive.appdata',callback:async r=>{
    if(r.error){slovarStatus('Ошибка входа Google: '+r.error);return}
    slovarAccessToken=r.access_token;localStorage.setItem('slovar-google-connected','yes');
    try{await slovarSync()}catch(e){slovarStatus('Ошибка синхронизации: '+e.message)}
  }});
  client.requestAccessToken();
}
async function slovarSync(){
  if(!slovarAccessToken){slovarGoogleLogin();return}
  slovarStatus('Синхронизация с Google Drive…');
  const headers={Authorization:'Bearer '+slovarAccessToken};
  const q=encodeURIComponent("name='slovar-progress-v1.json' and 'appDataFolder' in parents and trashed=false");
  const list=await fetch('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q='+q+'&fields=files(id,name,modifiedTime)',{headers}).then(r=>{if(!r.ok)throw Error('Drive API '+r.status);return r.json()});
  const id=list.files?.[0]?.id;let remote=null;
  if(id)remote=await fetch('https://www.googleapis.com/drive/v3/files/'+id+'?alt=media',{headers}).then(r=>{if(!r.ok)throw Error('Не удалось прочитать резервную копию');return r.json()});
  let local=slovarRead();
  if(remote){
    const newer=(a,b)=>((a?.updatedAt||0)>=(b?.updatedAt||0)?a:b);
    local.known=[...new Set([...(remote.known||[]),...(local.known||[])])];
    local.review=[...new Set([...(remote.review||[]),...(local.review||[])])];
    local.tests=[...(remote.tests||[]),...(local.tests||[])].filter((x,i,a)=>a.findIndex(y=>JSON.stringify(y)===JSON.stringify(x))===i);
  }
  const boundary='slovar_sync_boundary';
  const metadata={name:'slovar-progress-v1.json',...(id?{}:{parents:['appDataFolder']})};
  const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(local)+'\r\n--'+boundary+'--';
  const url=id?'https://www.googleapis.com/upload/drive/v3/files/'+id+'?uploadType=multipart':'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  const saved=await fetch(url,{method:id?'PATCH':'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},body});
  if(!saved.ok)throw Error('Не удалось сохранить данные в Google Drive ('+saved.status+')');
  slovarWrite(local);slovarStatus('Синхронизировано с Google Drive. Можно открыть сайт на другом устройстве и повторить синхронизацию.');
}
document.addEventListener('DOMContentLoaded',()=>{
  const b=document.querySelector('#login');
  if(b){b.textContent='Войти через Google';b.onclick=slovarGoogleLogin;}
  if(localStorage.getItem('slovar-google-connected')==='yes')slovarStatus('Google Drive подключён. Нажмите «Войти через Google» для синхронизации на этом устройстве.');
});
