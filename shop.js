'use strict';
const $=selector=>document.querySelector(selector);
const $$=selector=>Array.from(document.querySelectorAll(selector));
const cash=n=>'₹'+n.toLocaleString('en-IN');
const names={polished:'Polished',antique:'Antique'};
const merchant=document.documentElement.dataset.entry==='merchant';
const defaults={6:2500,9:4200};
let prices={...defaults},chosen={finish:'polished',size:6,qty:1},cart=[],order=null;
const each=item=>prices[item.size];
const subtotal=item=>each(item)*item.qty;
const sum=items=>items.reduce((n,row)=>n+subtotal(row),0);
const describe=({finish,size,qty})=>names[finish]+' · '+size+' inch · Qty '+qty;
const icon=(id,cls='')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#'+id+'"/></svg>';
const stage=$('#stage'),canvas=$('#sculpture'),statusBox=$('#status');
let view, pending, controller, viewerLib;
function update(){
  const {finish,size,qty}=chosen;
  $('#unit').textContent=cash(each(chosen));
  $('#total').textContent=cash(subtotal(chosen));
  $('#summary').textContent=describe(chosen);
  $('#qty output').textContent=qty;
  $('#qty [data-step="-1"]').disabled=qty<=1;
  $('#qty [data-step="1"]').disabled=qty>=99;
  $$('[data-finish]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.finish===finish));
  $$('[data-size]').forEach(b=>{
    b.setAttribute('aria-pressed',Number(b.dataset.size)===size);
    b.querySelector('span').textContent=cash(prices[b.dataset.size]);
  });
  const count=cart.reduce((n,item)=>n+item.qty,0);
  $('#count').textContent=count;
  $('#openCart').setAttribute('aria-label','Cart, '+count+(count===1?' item':' items'));
  $('.total').classList.toggle('compact',$('#total').textContent.length>8);
  $('.amount').classList.toggle('compact',$('#unit').textContent.length>8);
}
function getViewer(){
  if(window.Sculpture)return Promise.resolve();
  if(!viewerLib) viewerLib=new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src='assets/viewer.min.js';
    tag.onload=()=>window.Sculpture?resolve():reject(Error('Viewer unavailable'));
    tag.onerror=reject;
    document.head.append(tag);
  }).catch(e=>{viewerLib=null;throw e});
  return viewerLib;
}
function showStatus(message,retry){
  statusBox.hidden=!message;
  $('#status span').textContent=message;
  $('#retry').hidden=!retry;
}
async function switchFinish(finish){
  controller?.abort();
  const request=new AbortController();
  controller=request;
  const valid=()=>request===controller;
  pending=finish;
  const ready=stage.classList.contains('rendered');
  const clear=()=>{
    showStatus('',false);
    stage.dataset.status='ready';
    stage.removeAttribute('aria-busy');
    pending=null;
  };
  if(ready && finish===chosen.finish){clear();return}
  stage.dataset.status='loading';
  stage.setAttribute('aria-busy','true');
  showStatus(ready?'Loading '+names[finish].toLowerCase()+'…':'',false);
  const hint=setTimeout(()=>valid()&&showStatus('Loading 3D…',false),1800);
  let timer;
  try {
    await Promise.race([(async()=>{
      await getViewer();
      if(request.signal.aborted)return;
      view??=new Sculpture(canvas,p=>stage.classList.toggle('zoomed',p.zoom>1.11));
      await view.show(finish,request.signal);
    })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timed out')),24000)})]);
    if(!valid()||request.signal.aborted)return;
    chosen.finish=finish;
    stage.classList.add('rendered');
    clear();update();
  }catch(error){
    if(!valid())return;
    request.abort();
    stage.dataset.status='error';
    stage.removeAttribute('aria-busy');
    showStatus(ready?names[finish]+' unavailable. '+names[chosen.finish]+' selected.':'3D unavailable. Showing the photo.',true);
  }finally{clearTimeout(hint);clearTimeout(timer)}
}
$('#retry').onclick=()=>switchFinish(pending||chosen.finish);
$('#restore').onclick=()=>view?.reset();
$$('[data-finish]').forEach(btn=>btn.onclick=()=>switchFinish(btn.dataset.finish));
$$('[data-size]').forEach(btn=>btn.onclick=()=>{chosen.size=Number(btn.dataset.size);update()});
$('#qty').onclick=e=>{
  const step=e.target.closest('[data-step]');
  if(step){chosen.qty=Math.min(99,Math.max(1,chosen.qty+Number(step.dataset.step)));update()}
};
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();controller?.abort();controller=null;
  $('#poster').src='assets/'+chosen.finish+'.webp';
  $('#poster').alt=names[chosen.finish]+' brass Ganesha';
  stage.classList.remove('rendered','zoomed');stage.dataset.status='error';
  showStatus('3D paused. Showing the photo.',true);
});
canvas.addEventListener('webglcontextrestored',()=>switchFinish(chosen.finish));
function expand(){
  const on=document.body.classList.toggle('expanded');
  $('#full').innerHTML=icon(on?'close':'expand');
  $('#full').title=on?'Close expanded view':'Expand viewer';
  $('#full').setAttribute('aria-label',$('#full').title);
  for(const el of $$('header,#details,#editor,#purchase'))el.inert=on;
  $('#full').focus({preventScroll:true});
  view?.draw();
}
$('#full').onclick=expand;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.body.classList.contains('expanded')&&!$('dialog').open)expand();
});
update();
// The photograph and the purchasing controls work before the 3D bundle arrives.
window.__worldTaste={ready:$('#poster').decode().catch(()=>{}).then(()=>{if(!controller)return switchFinish('polished')})};

// This dialog is a local checkout. Neither the cart nor a price edit is persisted.
const panel=$('#panel');
let screen='', opener;
function present(id,title,contents,back='',kicker='Demo store'){
  const fresh=!panel.open;
  if(fresh){
    opener=document.activeElement;
    history.pushState({sheet:true},'', '#'+id);
  }else if(screen!==id) history.replaceState({sheet:true},'','#'+id);
  screen=id; panel.dataset.screen=id;
  panel.innerHTML='<div class="modal-top">'+(back?'<button data-action="'+back+'" aria-label="Back">'+icon('arrow','back')+'</button>':'')+
    '<span class="eyebrow">'+icon('star')+kicker+'</span><button data-action="close" aria-label="Close">'+icon('close')+'</button></div>'+
    '<div class="modal-content"><h2 tabindex="-1" id="panelTitle">'+title+'</h2>'+contents+'</div>';
  if(fresh)panel.showModal();
  panel.scrollTop=0;
  panel.querySelector('h2').focus({preventScroll:true});
}
function closeSheet(navigate=true){
  if(!panel.open)return;
  panel.close();screen='';
  if(navigate&&history.state?.sheet)history.back();
  if(opener?.isConnected)opener.focus({preventScroll:true});
}
window.addEventListener('popstate',()=>{
  if(panel.open)closeSheet(false);
  if(history.state?.sheet)history.replaceState(null,'',location.pathname+location.search);
});
if(history.state?.sheet || ['#cart','#review','#confirmed','#size-guide','#space'].includes(location.hash)){
  history.replaceState(null,'',location.pathname+location.search);
}
panel.addEventListener('cancel',e=>{e.preventDefault();closeSheet()});
panel.addEventListener('click',e=>{
  if(e.target===panel){
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();
  }
});
function rowHtml(item,i,canEdit){
  const {finish,size,qty}=item;
  const editable=canEdit?'<div class="row-actions"><div class="stepper">'+
    '<button data-action="less" aria-label="Decrease cart quantity" '+(qty===1?'disabled':'')+'>'+icon('minus')+'</button><output>'+qty+'</output>'+
    '<button data-action="more" aria-label="Increase cart quantity">'+icon('plus')+'</button></div>'+
    '<button data-action="remove" class="link">Remove</button></div>':'';
  return '<article data-index="'+i+'"><div class="thumb"><img src="assets/'+finish+'.webp" alt=""></div>'+
    '<div class="line-info"><h3>Brass Ganesha</h3><p>'+names[finish]+' · '+size+' inch</p><p>'+cash(each(item))+' × '+qty+'</p></div>'+
    '<strong class="line-price">'+cash(subtotal(item))+'</strong>'+editable+'</article>';
}
function receipt(items,canEdit=false){
  return '<div class="items">'+items.map((item,i)=>rowHtml(item,i,canEdit)).join('')+'</div>'+
    '<div class="sum"><span>Total</span><strong>'+cash(sum(items))+'</strong></div>';
}
const demoText='<p class="notice">'+icon('info')+'Sample prices. Simulated checkout only. No money, personal details or notifications are involved.</p>';
function showCart(){
  const body=cart.length?receipt(cart,true)+'<button class="primary" data-action="checkout">Checkout'+icon('arrow')+'</button>':
    '<p class="empty">Your cart is empty.</p>';
  present('cart','Your cart',body+'<button class="link" data-action="close">Continue shopping</button>'+demoText);
}
function addToCart(){
  const row=cart.find(r=>r.finish===chosen.finish&&r.size===chosen.size);
  if(row)row.qty+=chosen.qty;else cart.push({...chosen});
  chosen.qty=1;update();showCart();
}
function review(source){
  const items=source==='cart'?cart.map(item=>({...item})):[{...chosen}];
  order={source,items};
  present('review','Review order',receipt(items)+
    '<fieldset class="payment"><legend>Payment method</legend><label><input type="radio" name="method" value="upi"><strong>UPI</strong><span>Simulated</span></label></fieldset>'+
    '<button class="primary" data-action="confirm" disabled>Confirm demo order'+icon('arrow')+'</button>'+demoText,source==='cart'?'cart':'','Simulated checkout');
}
function confirmOrder(){
  if(!order||!panel.querySelector('input:checked'))return;
  const {source,items}=order;
  if(source==='cart')cart=[];
  order=null; update();
  present('confirmed','Demo order confirmed',
    '<p class="success"><span>'+icon('tick')+'</span>DEMO · Simulated UPI</p><p>No real order was placed. No payment was taken and no notification was sent.</p>'+
    receipt(items)+'<button class="primary" data-action="close">Back to the idol</button>','','Demo confirmation');
}
panel.addEventListener('change',e=>{
  if(e.target.name==='method'&&e.target.checked)$('[data-action=confirm]').disabled=false;
});
panel.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]');
  if(!button)return;
  const action=button.dataset.action;
  switch(action){
    case 'close':closeSheet();break;
    case 'cart':showCart();break;
    case 'checkout':review('cart');break;
    case 'confirm':confirmOrder();break;
    case 'more':case 'less':case 'remove':{
      const idx=Number(button.closest('article').dataset.index);
      if(action==='remove')cart.splice(idx,1);
      else cart[idx].qty=Math.max(1,cart[idx].qty+(action==='more'?1:-1));
      const scroll=panel.scrollTop;
      showCart();update();
      panel.scrollTop=scroll;
      panel.querySelector('[data-index="'+idx+'"] [data-action="'+action+'"]')?.focus({preventScroll:true});
      break;
    }
  }
});
$('#buy').onclick=()=>review('direct');
$('#add').onclick=addToCart;
$('#openCart').onclick=showCart;
$('#guide').onclick=()=>present('size-guide','Size guide',
  '<p>Height is measured from the base of the lotus pedestal to the top of the sculpture.</p>'+
  '<div class="measure">'+[6,9].map(n=>'<div><img src="assets/polished.webp" alt="" height="'+(n*23)+'"><b>'+n+' inch</b><span>'+(n*2.54).toFixed(2)+' cm</span></div>').join('')+'</div>'+
  '<p>Both finishes are available in both sample sizes.</p>','','Brass Ganesha');
if(merchant){
  const form=$('#priceForm');
  const inputs=[$('#p6'),$('#p9')];
  let last=6;
  function validate(input){
    const value=input.value.trim();
    input.setCustomValidity(/^[0-9]{1,7}$/.test(value)&&Number(value)>0?'':'Enter a whole number from 1 to 99,99,999.');
  }
  inputs.forEach(input=>input.oninput=()=>{validate(input);last=Number(input.id.slice(1))});
  form.reset();
  form.onreset=()=>{inputs.forEach(input=>input.setCustomValidity(''));last=6};
  form.onsubmit=e=>{
    e.preventDefault();
    inputs.forEach(validate);
    if(!form.reportValidity())return;
    const next={6:Number(inputs[0].value),9:Number(inputs[1].value)};
    const changed=[6,9].filter(n=>next[n]!==prices[n]);
    prices=next; cart=[];order=null;
    chosen={finish:chosen.finish,size:changed.length===1?changed[0]:last,qty:1};
    $('#shop').classList.remove('editing');
    $('#editAgain').hidden=false;
    document.title='Buyer preview · Namma Gifts';
    update();window.scrollTo(0,0);view?.reset();
  };
  $('#editAgain').onclick=()=>{
    $('#shop').classList.add('editing');
    $('#editAgain').hidden=true;
    document.title='Merchant preview · Namma Gifts';
    window.scrollTo(0,0);
  };
}

// Both AR formats use the selected height in metres. Quick Look uses the
// antique asset even if polished is being inspected in the WebGL viewer.
function arTarget({size,finish},ios){
  const glb='assets/ar/'+(ios?'antique':finish)+'-'+size+'.glb';
  const usdz=size===6?'assets/ganesha-antique.usdz':'assets/ar/ganesha-antique-9.usdz';
  const absolute=path=>new URL(path,document.baseURI).href;
  const fallback=new URL(location.href);fallback.hash='ar-unavailable';
  const intent='intent://arvr.google.com/scene-viewer/1.0?file='+encodeURIComponent(absolute(glb))+
    '&mode=ar_preferred&resizable=false&title=Brass%20Ganesha#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;S.browser_fallback_url='+
    encodeURIComponent(fallback.href)+';end;';
  return {glb: absolute(glb),usdz:absolute(usdz),href:ios?absolute(usdz)+'#allowsContentScaling=0':intent};
}
function arHelp(){
  present('space','View in Your Space',
    '<p>Open this page over HTTPS on an AR-capable phone. Use Chrome on Android or Safari on iPhone or iPad.</p>'+
    '<div class="ar-note">'+icon('cube')+'<p>On iOS, the preview shows the antique finish at your selected height. You can explore both finishes in 3D here.</p></div>'+
    '<button class="primary" data-action="close">Back to 3D</button>','','Augmented reality');
}
$('#ar').onclick=()=>{
  const apple=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const ios=apple&&document.createElement('a').relList.supports?.('ar');
  const android=/Android/i.test(navigator.userAgent);
  if(location.protocol!=='https:'||(!android&&!ios))return arHelp();
  const target=arTarget(chosen,ios);
  present('space','View in Your Space',
    '<p>'+(ios?'Quick Look uses antique brass for both finishes. Your purchase selection stays the same.':'Aim your camera at a well-lit, flat surface to place the idol.')+'</p>'+
    '<div class="ar-note">'+icon('cube')+'<b>'+names[ios?'antique':chosen.finish]+' · '+chosen.size+' inch</b></div>'+
    '<model-viewer id="arModel" aria-hidden="true" ar ar-scale="fixed" loading="lazy" reveal="manual" alt="Brass Ganesha"><span slot="ar-button"></span></model-viewer>'+
    '<a class="primary" id="launchAR"><img alt="" src="assets/lotus.svg">Open in AR</a>'+
    '<p class="notice" id="arMessage">The sample opens in your device’s AR viewer.</p>','','Augmented reality');
  const link=$('#launchAR'),model=$('#arModel');
  if(ios)link.setAttribute('rel','ar');
  link.href=target.href;
  model.setAttribute('ar-modes',ios?'quick-look':'scene-viewer');
  model.setAttribute('ios-src',target.usdz);
  model.setAttribute('src',target.glb);
  // Only a deliberate HTTPS mobile AR request can load the optional module.
  // A real native link remains usable while it loads or if the CDN is blocked.
  if(!customElements.get('model-viewer')&&!$('#arModule')){
    const module=document.createElement('script');
    module.id='arModule';module.type='module';module.referrerPolicy='no-referrer';
    module.src='https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js';
    module.onerror=()=>module.remove();
    document.head.append(module);
  }
  function nativeRetry(){
    if(!link.isConnected)return;
    link.onclick=null;
    $('#arMessage').textContent='AR did not start. Tap again to try the device viewer, or return to 3D.';
  }
  model.addEventListener('ar-status',e=>{if(e.detail.status==='failed')nativeRetry()});
  link.onclick=e=>{
    if(!model.canActivateAR||typeof model.activateAR!=='function')return;
    e.preventDefault();
    try{Promise.resolve(model.activateAR()).catch(nativeRetry)}catch{nativeRetry()}
  };
};
function arFallback(){
  if(location.hash==='#ar-unavailable')arHelp();
}
window.addEventListener('hashchange',arFallback);
arFallback();
