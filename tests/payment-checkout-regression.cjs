const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../miniapp/app.js'),'utf8');
test('Telegram bridge preserves signed launch data without depending on the external SDK',()=>{
 const bridge=fs.readFileSync(path.join(__dirname,'../miniapp/session.js'),'utf8');
 const raw='user=%7B%22id%22%3A1%7D&auth_date=123&hash='+'a'.repeat(64);
 for(const [hash,expected] of [['#tgWebAppData='+encodeURIComponent(raw),raw],['',''],['#tgWebAppData=unsigned','']]){
  const window={};
  vm.runInNewContext(bridge,{window,URLSearchParams,location:{hash}});
  assert.equal(window.wadeTelegram.initData,expected);
  window.Telegram={WebApp:{initData:'late-sdk'}};
  assert.equal(window.wadeTelegram.initData,'late-sdk');
 }
});
function setup({failFirst=false,directUnavailable=false,allUnavailable=false,profileViaGateway=false,serverError=false,plategaUrl='https://payplatega.com/?id=fixture',plan='basic',months=1}={}){
 const lines=source.split(/\r?\n/).filter(l=>/^\s*(?:async )?function (validSelection|openPaymentSheet|paymentUrl|requestId|paymentStatus|resetPaymentSheet|setPaymentState|reserveCheckoutWindow|openCheckout|createCheckout)\(/.test(l)||/^\s*\$\('#(?:continue-plan|payment-cancel|payment-sheet)'\)(?:\.onclick|\.addEventListener)|^\s*\$\$\('\[data-payment-provider\]'\)\.forEach\(button=>button.onclick/.test(l));
 const seen={opens:0,web:[],telegram:[],bodies:[],errors:[],probes:[],urls:[]};
 const node=()=>({classList:{toggle(){},remove(){}},firstChild:{},removeAttribute(k){delete this[k];}});
 const main=node(),cancel=node(),link=node(),status=node(),events={};
 const sheet={open:false,showModal(){this.open=true;},close(){this.open=false;events.close?.();},addEventListener(name,fn){events[name]=fn;}};
 const nodes={'#continue-plan':main,'#payment-cancel':cancel,'#payment-open':link,'#payment-status':status,'#payment-sheet':sheet};
 const buttons=['platega','crypto_pay'].map(provider=>({...node(),dataset:{paymentProvider:provider}}));
 const context={window:{crypto:undefined,wadeProfileViaGateway:profileViaGateway},tg:{initData:'test-session',openLink:u=>seen.web.push(u),openTelegramLink:u=>seen.telegram.push(u)},state:{plan,months},paymentBusy:false,checkoutRequests:{},cfg:{apiUrl:'https://test.invalid'},URL,AbortController,setTimeout,clearTimeout,Date,Math,
  $:id=>nodes[id],$$:()=>buttons,planConfig:{unlimit:{lifetime:true}},purchasableMonths:[1,3,12],FM_QUOTE:()=>({total:2990}),
  displayQuote:()=>({total:plan==='unlimit'?2990:390}),
  open(){seen.opens++;return null;},toast(m){seen.errors.push(m);},sessionStorage:{setItem(){throw Error('Storage denied');}},
  fetch:async(u,o)=>{
   if(u.endsWith('/health')){
    assert.equal(o.body,undefined);assert.equal(o.headers,undefined);
    seen.probes.push(u);
    if(allUnavailable||(directUnavailable&&u.startsWith('https://test.invalid')))throw TypeError('network');
    return{ok:true,json:async()=>({ok:true})};
   }
   assert.equal(o.headers['x-telegram-init-data'],'test-session');
   assert.equal(o.redirect,'error');
   seen.urls.push(u);
   const body=JSON.parse(o.body);seen.bodies.push(body);
   if(failFirst&&seen.bodies.length===1)throw TypeError('network');
   if(serverError)return {ok:false,status:409,json:async()=>({message:'Заказ требует сверки'})};
   return{ok:true,json:async()=>({payment_url:body.provider==='platega'?plategaUrl:'https://t.me/CryptoBot?start=fixture',order_id:1})};
  }};
 const transport=source.slice(source.indexOf('  const paymentBackup='),source.indexOf('  async function refreshSale(){'));
 assert.ok(transport.includes('async function paymentFetch'));
 vm.createContext(context);vm.runInContext(transport+'\n'+lines.join('\n'),context);return{context,seen,main,cancel,link,sheet,buttons};
}
test('Telegram mobile never opens a blank window before obtaining a payment link',async()=>{
 const h=setup();await h.context.createCheckout('platega');assert.equal(h.seen.opens,0);
});
test('Blocked browser storage cannot prevent opening a successfully created payment',async()=>{
 const h=setup();await h.context.createCheckout('platega');assert.deepEqual(h.seen.web,['https://payplatega.com/?id=fixture']);
});
test('Network retry reuses the same checkout intent and never requires randomUUID support',async()=>{
 const h=setup({failFirst:true});await h.context.createCheckout('platega');
 assert.equal(h.seen.bodies.length,1);assert.doesNotMatch(h.seen.errors[0],/Failed to fetch|network/);
 await h.context.createCheckout('platega');
 assert.equal(h.seen.bodies.length,2);assert.equal(h.seen.bodies[0].request_id,h.seen.bodies[1].request_id);
 assert.notEqual(h.seen.urls[0],h.seen.urls[1]);
});
test('Unreachable primary: both providers create once through the Worker gateway',async()=>{
 for(const provider of ['platega','crypto_pay']){
  const h=setup({directUnavailable:true});
  await h.context.createCheckout(provider);
  assert.deepEqual(h.seen.probes,['https://test.invalid/health','https://193-124-114-219.sslip.io/miniapp/health']);
  assert.deepEqual(h.seen.urls,['https://193-124-114-219.sslip.io/miniapp/v1/payments/create']);
  assert.equal(h.seen.bodies[0].provider,provider);
 }
});
test('When profile used the gateway, checkout does not send anything to the blocked primary',async()=>{
 const h=setup({directUnavailable:true,profileViaGateway:true});await h.context.createCheckout('platega');
 assert.deepEqual(h.seen.probes,['https://193-124-114-219.sslip.io/miniapp/health']);
 assert.equal(h.seen.bodies.length,1);
});
test('All routes unavailable: no invoice or auth material sent after health checks',async()=>{
 const h=setup({allUnavailable:true});await h.context.createCheckout('platega');
 assert.equal(h.seen.urls.length,0);
 assert.match(h.seen.errors[0],/Не удалось связаться/);
});
test('A definitive checkout conflict remains visible and is never rerouted',async()=>{
 const h=setup({serverError:true});await h.context.createCheckout('platega');
 assert.equal(h.seen.urls.length,1);
 assert.equal(h.seen.errors[0],'Заказ требует сверки');
});

test('Mini App opens Platega, offers the manual link, and reopens for Crypto Bot',async()=>{
 const h=setup({plan:'unlimit',months:0});
 h.main.onclick();assert.equal(h.sheet.open,true);
 await h.buttons[0].onclick();
 assert.deepEqual(h.seen.web,['https://payplatega.com/?id=fixture']);
 assert.equal(h.link.href,h.seen.web[0]);assert.equal(h.link.hidden,false);
 assert.equal(h.seen.bodies[0].plan,'unlimit');assert.equal(h.seen.bodies[0].period,0);
 assert.equal(h.seen.bodies[0].quoted_total,2990);
 h.cancel.onclick();assert.equal(h.sheet.open,false);assert.equal(h.main.disabled,false);
 h.main.onclick();assert.equal(h.sheet.open,true);assert.equal(h.link.hidden,true);
 await h.buttons[1].onclick();
 assert.deepEqual(h.seen.telegram,['https://t.me/CryptoBot?start=fixture']);
});

test('Only known HTTPS checkout hosts open for Platega',()=>{
 const {paymentUrl}=setup().context;
 for(const host of ['payment.platega.com','payplatega.com','payment.platega.io','pay.platega.io','app.platega.io','pay.platega.net']){
  const url=`https://${host}/?id=fixture`;assert.equal(paymentUrl(url,'platega'),url);
 }
 for(const url of ['https://payment.platega.com.invalid/','http://payment.platega.com/','https://payment.platega.com:8080/','https://user@payment.platega.com/','https://t.me/CryptoBot','http://pay.platega.net/','https://pay.platega.net.invalid/','https://pay.platega.net:8443/','https://pay.platega.net@evil.test/']){
  assert.equal(paymentUrl(url,'platega'),'');
 }
 assert.equal(paymentUrl('https://payplatega.com/','crypto_pay'),'');
});
test('Ambiguous gateway errors preserve the checkout identity',async()=>{
 for(const status of [500,502,504]){
  const h=setup();let calls=0;const health=h.context.fetch;
  h.context.fetch=async(u,o)=>{if(u.endsWith('/health'))return health(u,o);h.seen.bodies.push(JSON.parse(o.body));return ++calls===1?{ok:false,status,json:async()=>({message:'temporary'})}:{ok:true,json:async()=>({payment_url:'https://pay.platega.io/pay/test',order_id:1})};};
  await h.context.createCheckout('platega');await h.context.createCheckout('platega');
  assert.equal(h.seen.bodies[0].request_id,h.seen.bodies[1].request_id);
 }
});
test('A changed price updates the offer but requires a new click',async()=>{
 const h=setup();let calls=0;
 h.context.applySale=d=>{assert.equal(d.sale.prices.basic[1],273);h.context.displayQuote=()=>({total:273});};
 const health=h.context.fetch;
 h.context.fetch=async(u,o)=>{if(u.endsWith('/health'))return health(u,o);h.seen.bodies.push(JSON.parse(o.body));return ++calls===1
  ?{ok:false,status:409,json:async()=>({code:'PRICE_CHANGED',message:'Цена обновилась',sale:{prices:{basic:{1:273}}}})}
  :{ok:true,json:async()=>({payment_url:'https://pay.platega.io/pay/test',order_id:1})};};
 await h.context.createCheckout('platega');
 assert.equal(calls,1);assert.equal(h.seen.web.length,0);
 await h.context.createCheckout('platega');
 assert.deepEqual(h.seen.bodies.map(b=>b.quoted_total),[390,273]);
 assert.equal(h.seen.bodies[0].request_id,h.seen.bodies[1].request_id);
});
