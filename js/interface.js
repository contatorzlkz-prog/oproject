(() => {
'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const titleScreen=$('#ronin-title-screen');
const previewScreen=$('#game-preview-screen');
const hudRoot=$('#ronin-hud-root');
const pauseLayer=$('#hud-pause');
const mainPauseMenu=$('#pause-main-menu');
const pauseSettingsMenu=$('#pause-settings-menu');
const toast=$('#ronin-toast');
const menuButtons=$$('.menu-item');
const settingRows=$$('.setting-row');
const rainOptions=['BAIXA','NORMAL','FORTE'];
const state={overlay:null,pauseView:'main',menuIndex:0,pauseIndex:0,settingsIndex:0,masterVolume:75,rainVolume:80,rainIntensity:'NORMAL',sound:true,shake:true};

function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
function showToast(message){
 toast.textContent=message;toast.classList.add('is-visible');
 clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.remove('is-visible'),2300);
}
function setModal(id){
 $$('.modal-backdrop').forEach(el=>el.classList.remove('is-open'));
 state.overlay=id||null;
 if(id){const panel=$('#'+id);panel.classList.add('is-open');}
}
function saveSettings(){
 try{localStorage.setItem('ronin_interface_settings',JSON.stringify({masterVolume:state.masterVolume,rainVolume:state.rainVolume,rainIntensity:state.rainIntensity}))}catch(_){}
}
function loadSettings(){
 try{
  const saved=JSON.parse(localStorage.getItem('ronin_interface_settings')||'null');
  if(!saved)return;
  if(Number.isFinite(saved.masterVolume))state.masterVolume=clamp(saved.masterVolume,0,100);
  if(Number.isFinite(saved.rainVolume))state.rainVolume=clamp(saved.rainVolume,0,100);
  if(rainOptions.includes(saved.rainIntensity))state.rainIntensity=saved.rainIntensity;
 }catch(_){}
}
function renderVolume(key){
 const value=state[key],bar=$('#bar-'+key),label=$('#val-'+key);
 if(!bar||!label)return;
 bar.replaceChildren();
 for(let i=1;i<=10;i++){
  const segment=document.createElement('button');
  segment.type='button';
  segment.className='pixel-bar-seg'+(i<=Math.round(value/10)?' is-filled':'');
  segment.setAttribute('aria-label',String(i*10)+'%');
  segment.addEventListener('click',()=>{state[key]=i*10;renderVolume(key);saveSettings()});
  bar.appendChild(segment);
 }
 bar.setAttribute('role','group');
 label.textContent=value+'%';
}
function renderSettings(){
 renderVolume('masterVolume');renderVolume('rainVolume');
 $('#btn-rainIntensity').textContent=state.rainIntensity;
 $('#btn-fullscreen').textContent=document.fullscreenElement?'ATIVADO':'DESATIVADO';
 settingRows.forEach((row,i)=>row.classList.toggle('is-focused',i===state.settingsIndex));
}
function moveSetting(direction){
 state.settingsIndex=(state.settingsIndex+direction+settingRows.length)%settingRows.length;renderSettings();
}
function adjustSetting(direction){
 const key=settingRows[state.settingsIndex]?.dataset.settingKey;
 if(key==='masterVolume'||key==='rainVolume'){state[key]=clamp(state[key]+direction*10,0,100);renderVolume(key);saveSettings()}
 else if(key==='rainIntensity'){
  const i=rainOptions.indexOf(state.rainIntensity);
  state.rainIntensity=rainOptions[(i+direction+rainOptions.length)%rainOptions.length];
  renderSettings();saveSettings();
 }else if(key==='fullscreen')toggleFullscreen();
}
async function toggleFullscreen(){
 try{
  if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
  else await document.exitFullscreen();
 }catch(_){showToast('Tela cheia indisponível neste navegador.')}
 renderSettings();
}
function openSettings(){renderSettings();setModal('settings-modal')}
function closeModal(){setModal(null)}
function startInterfacePreview(){
 closeModal();titleScreen.classList.remove('is-visible');titleScreen.classList.add('is-hidden');
 previewScreen.hidden=false;hudRoot.hidden=false;
 $('#hud-location-name').textContent='BOSQUE DE KIRI';
 $('#hud-location').classList.add('is-visible');
 $('#hud-prompt-key').textContent='E';$('#hud-prompt-text').textContent='Examinar o altar';
 $('#hud-prompt').classList.add('is-visible');
 $('#hud-weapon-name').textContent='KATANA';
 $('#hud-weapon-icon').innerHTML='<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M13 1 5 9 3 11 1 15l4-2 2-2 8-8z" fill="#cbb892"/><path d="m3 11 2 2 2-2-2-2z" fill="#39495c"/></svg>';
 const vitality=$('#hud-vitality-segments');vitality.replaceChildren();
 for(let i=0;i<5;i++){const segment=document.createElement('span');segment.className='vitality-segment is-active';vitality.appendChild(segment)}
 vitality.setAttribute('aria-valuenow','5');vitality.setAttribute('aria-label','5 de 5 pontos de vitalidade');
}
function closePause(){pauseLayer.classList.remove('is-visible');pauseLayer.setAttribute('aria-hidden','true')}
function returnToTitle(){
 closePause();hudRoot.hidden=true;previewScreen.hidden=true;
 titleScreen.classList.remove('is-hidden');titleScreen.classList.add('is-visible');
 menuButtons[0]?.focus({preventScroll:true});
}
function openPause(){
 if(previewScreen.hidden)return;
 state.pauseView='main';state.pauseIndex=0;
 mainPauseMenu.classList.remove('is-hidden');pauseSettingsMenu.classList.add('is-hidden');
 updatePauseSelection();pauseLayer.classList.add('is-visible');pauseLayer.setAttribute('aria-hidden','false');
 currentPauseButtons()[0]?.focus({preventScroll:true});
}
function openPauseSettings(){
 state.pauseView='settings';state.pauseIndex=0;
 mainPauseMenu.classList.add('is-hidden');pauseSettingsMenu.classList.remove('is-hidden');
 updatePauseSelection();currentPauseButtons()[0]?.focus({preventScroll:true});
}
function backFromPauseSettings(){
 state.pauseView='main';state.pauseIndex=1;
 pauseSettingsMenu.classList.add('is-hidden');mainPauseMenu.classList.remove('is-hidden');
 updatePauseSelection();currentPauseButtons()[1]?.focus({preventScroll:true});
}
function currentPauseButtons(){
 const menu=state.pauseView==='settings'?pauseSettingsMenu:mainPauseMenu;
 return $$('.pause-item-btn',menu).filter(button=>!button.disabled);
}
function updatePauseSelection(){
 currentPauseButtons().forEach((button,i)=>button.classList.toggle('is-selected',i===state.pauseIndex));
}
function activatePauseButton(button){
 const action=button.dataset.action;
 if(action==='resume')closePause();
 else if(action==='settings')openPauseSettings();
 else if(action==='exit')returnToTitle();
 else if(action==='back')backFromPauseSettings();
 const setting=button.dataset.setting;
 if(setting==='sound'){state.sound=!state.sound;$('#setting-sound-val').textContent=state.sound?'ON':'OFF'}
 if(setting==='shake'){state.shake=!state.shake;$('#setting-shake-val').textContent=state.shake?'ON':'OFF'}
}
function moveMenu(direction){
 const available=menuButtons.filter(button=>!button.classList.contains('is-disabled'));
 const current=available.indexOf(menuButtons[state.menuIndex]);
 const next=(current+direction+available.length)%available.length;
 state.menuIndex=menuButtons.indexOf(available[next]);
 menuButtons.forEach((button,i)=>button.classList.toggle('is-selected',i===state.menuIndex));
}

menuButtons.forEach((button,index)=>{
 button.addEventListener('mouseenter',()=>{
  if(state.overlay)return;
  state.menuIndex=index;
  menuButtons.forEach((item,i)=>item.classList.toggle('is-selected',i===index));
 });
 button.addEventListener('click',()=>{
  if(button.classList.contains('is-disabled')){showToast('Ainda não existe um arquivo de progresso.');return}
  const action=button.dataset.action;
  if(action==='new-game')startInterfacePreview();
  else if(action==='settings')openSettings();
  else if(action==='credits')setModal('credits-modal');
 });
});
$$('.panel-close-btn').forEach(button=>{if(button.id!=='preview-pause-button')button.addEventListener('click',closeModal)});
$('#btn-rainIntensity').addEventListener('click',()=>{
 const i=rainOptions.indexOf(state.rainIntensity);
 state.rainIntensity=rainOptions[(i+1)%rainOptions.length];renderSettings();saveSettings();
});
$('#btn-fullscreen').addEventListener('click',toggleFullscreen);
document.addEventListener('fullscreenchange',renderSettings);
$$('.pause-item-btn').forEach(button=>button.addEventListener('click',()=>activatePauseButton(button)));
$('#preview-pause-button').addEventListener('click',openPause);

document.addEventListener('keydown',event=>{
 const key=event.key.toLowerCase();
 if(event.key==='escape'){
  if(state.overlay){closeModal();event.preventDefault()}
  else if(!previewScreen.hidden&&pauseLayer.classList.contains('is-visible')){
   if(state.pauseView==='settings')backFromPauseSettings();else closePause();
   event.preventDefault();
  }else if(!previewScreen.hidden){openPause();event.preventDefault()}
  return;
 }
 if(state.overlay==='settings'){
  if(event.key==='ArrowUp'||key==='w'){moveSetting(-1);event.preventDefault()}
  else if(event.key==='ArrowDown'||key==='s'){moveSetting(1);event.preventDefault()}
  else if(event.key==='ArrowLeft'||key==='a'){adjustSetting(-1);event.preventDefault()}
  else if(event.key==='ArrowRight'||key==='d'||event.key==='Enter'){adjustSetting(1);event.preventDefault()}
  return;
 }
 if(state.overlay==='credits'){if(event.key==='Enter'||event.key===' ')closeModal();return}
 if(!previewScreen.hidden&&pauseLayer.classList.contains('is-visible')){
  const buttons=currentPauseButtons();
  if(event.key==='ArrowUp'||key==='w'){state.pauseIndex=(state.pauseIndex-1+buttons.length)%buttons.length;updatePauseSelection();buttons[state.pauseIndex]?.focus({preventScroll:true});event.preventDefault()}
  else if(event.key==='ArrowDown'||key==='s'){state.pauseIndex=(state.pauseIndex+1)%buttons.length;updatePauseSelection();buttons[state.pauseIndex]?.focus({preventScroll:true});event.preventDefault()}
  else if(event.key==='Enter'){buttons[state.pauseIndex]?.click();event.preventDefault()}
  return;
 }
 if(!previewScreen.hidden)return;
 if(event.key==='ArrowUp'||key==='w'){moveMenu(-1);event.preventDefault()}
 else if(event.key==='ArrowDown'||key==='s'){moveMenu(1);event.preventDefault()}
 else if(event.key==='Enter'||event.key===' '){menuButtons[state.menuIndex]?.click();event.preventDefault()}
});

loadSettings();renderSettings();
$('#setting-sound-val').textContent='ON';$('#setting-shake-val').textContent='ON';
})();