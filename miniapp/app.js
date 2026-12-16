(() => {
  const cfg = window.FM_CONFIG || {};
  const tg = window.wadeTelegram || window.Telegram?.WebApp;
  const state = { months: 1, plan: 'basic', tool: 'tools', data: null, lang: (tg?.initDataUnsafe?.user?.language_code || navigator.language || 'ru').toLowerCase().startsWith('ru') ? 'ru' : 'en' };
  const prices=globalThis.FM_PRICES||{};
  const planConfig=globalThis.FM_PLANS;
  const purchasableMonths=globalThis.FM_PURCHASABLE_MONTHS||[1,3,12];
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const dict = {
    en:{workspace:'YOUR WORKSPACE',hello:'Hello',heroText:'WADEONIX, subscription and activity in one account.',actionsCycle:'actions this cycle',launches:'Launches',last7:'last 7 days',version:'Version',licenseKey:'License key',choosePlan:'Choose a plan',appTitle:'Application',appText:'Fast editing tools for After Effects and Premiere Pro.',download:'Download',soon:'Soon',whatInside:"What's inside",silence:'Remove silence',subs:'Subtitles',beats:'Beat markers',plans:'PLANS',chooseYour:'Choose your plan',oneAction:'One completed plugin operation = 1 action.',manualPay:'Pay with Platega or Crypto Bot. The key is issued after payment confirmation.',connected:'Connected',referrals:'Referrals',invite:'Copy invite link',news:'News',support:'Support',privacy:'Privacy Policy',terms:'Terms of Use'},
    ru:{workspace:'ТВОЁ ПРОСТРАНСТВО',hello:'Привет',heroText:'WADEONIX, подписка и активность — в одном кабинете.',actionsCycle:'действий в цикле',launches:'Запуски',last7:'за 7 дней',version:'Версия',licenseKey:'Ключ лицензии',choosePlan:'Выбрать тариф',appTitle:'Приложение',appText:'Инструменты для быстрого монтажа в After Effects и Premiere Pro.',download:'Скачать',soon:'Скоро',whatInside:'Что внутри',silence:'Удаление пауз',subs:'Субтитры',beats:'Маркеры по битам',plans:'ТАРИФЫ',chooseYour:'Выбери свой тариф',oneAction:'Одна завершённая операция в плагине = 1 действие.',manualPay:'Оплата через Platega или Crypto Bot. После подтверждения ключ выдаётся автоматически.',connected:'Подключён',referrals:'Рефералы',invite:'Скопировать приглашение',news:'Новости',support:'Поддержка',privacy:'Политика конфиденциальности',terms:'Пользовательское соглашение'}
  };
  const tr = k => dict[state.lang][k] || k;
  function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1800)}
  function nav(name){$$('.screen').forEach(x=>x.classList.toggle('active',x.id===`screen-${name}`));$$('[data-nav]').forEach(x=>x.classList.toggle('active',x.dataset.nav===name));window.scrollTo({top:0,behavior:'smooth'});tg?.HapticFeedback?.selectionChanged()}
  function renderTelegramAvatar(){const image=$('#telegram-avatar');const photoUrl=String(tg?.initDataUnsafe?.user?.photo_url||'').trim();if(!image||!photoUrl.startsWith('https://'))return;image.onload=()=>{image.hidden=false};image.onerror=()=>{image.hidden=true;image.removeAttribute('src')};image.src=photoUrl}
  function money(n){return new Intl.NumberFormat(state.lang==='ru'?'ru-RU':'en-US').format(n)+' ₽'}
  let sale=null,saleTimer=null,saleValidUntil=0,saleVersion=-Infinity,refreshingSale=false;
  function displayQuote(){
    const normal=globalThis.FM_QUOTE(state.plan,state.months);
    const total=performance.now()<saleValidUntil?sale?.prices?.[state.plan]?.[state.months]:undefined;
    return (state.plan==='basic'||state.plan==='pro')&&Number.isSafeInteger(total)&&total>0&&total<normal?.total
      ? {...normal,total,monthly:Math.round(total/state.months),regularTotal:normal.total}
      : normal;
  }
  function applySale(data){
    if(!Number.isFinite(data.now)||data.now<saleVersion)return;
    saleVersion=data.now;
    sale=data.sale?.percent===30?data.sale:null;
    const remaining=sale?Math.max(0,(Number(sale.ends_at)-data.now)*1000):0;
    clearTimeout(saleTimer);
    saleValidUntil=performance.now()+remaining;
    if(remaining>0&&remaining<345600000)saleTimer=setTimeout(renderPlans,remaining+5);
    renderPlans();
  }
  const paymentBackup='https://193-124-114-219.sslip.io/miniapp';
  let paymentHint='';
  async function probePaymentRoute(base, signal){
    if(signal?.aborted)return false;
    const ctl=new AbortController(),cancel=()=>ctl.abort();
    const timer=setTimeout(cancel,2400);
    signal?.addEventListener('abort',cancel,{once:true});
    try{
      const response=await fetch(base+'/health',{method:'POST',credentials:'omit',
        cache:'no-store',redirect:'error',signal:ctl.signal});
      return !ctl.signal.aborted&&response.ok&&(await response.json())?.ok===true;
    }catch{return false}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);cancel()}
  }
  async function paymentFetch(operation, payload, signal){
    if(operation!=='create'&&operation!=='status')throw new Error('Недоступная операция оплаты.');
    const initData=tg?.initData;
    if(!initData)throw new Error('Откройте Mini App заново из Telegram.');
    const primary=cfg.apiUrl.replace(/\/$/,'');
    const first=paymentHint||(window.wadeProfileViaGateway?paymentBackup:primary);
    const second=first===primary?paymentBackup:primary;
    let base='';
    for(const candidate of [first,second]){
      if(await probePaymentRoute(candidate,signal)){base=candidate;break}
    }
    if(!base||signal?.aborted)throw new Error('Не удалось связаться с оплатой. Попробуйте ещё раз.');
    paymentHint=base;
    try{
      return await fetch(base+'/v1/payments/'+operation,{method:'POST',
        credentials:'omit',cache:'no-store',redirect:'error',
        headers:{'content-type':'application/json','x-telegram-init-data':initData},
        body:JSON.stringify(payload),signal});
    }catch{
      // The service may already have the request. Do not send it again automatically.
      paymentHint=base===primary?paymentBackup:primary;
      throw new Error('Связь прервалась. Нажмите тот же способ оплаты ещё раз — проверим предыдущий запрос.');
    }
  }
  async function refreshSale(){
    if(!tg?.initData||refreshingSale)return;
    refreshingSale=true;
    try{
      const response=await paymentFetch('create',{quote_only:true},AbortSignal.timeout(8000));
      if(response.ok)applySale(await response.json());
    }catch{}finally{refreshingSale=false}
  }
  function demo(){return {user:{first_name:'Wade',username:'4fan777',referrals:0,referral_link:'https://t.me/'+(cfg.botUsername||'bot')+'?start=ref_demo'},subscription:null,usage:{used:0,limit:0,percent:0,cycle_ends_at:null},activity:{launches_7d:0},app:{version:cfg.appVersion||'5.0.2',windows_url:cfg.windowsDownloadUrl||''},trial_available:true,plans:[{code:'basic',name:'Core',monthly_price:490,token_limit:350,devices:1,features:['Все функции WADEONIX','350 действий в неделю','1 устройство']},{code:'pro',name:'Pro',monthly_price:780,token_limit:350,devices:1,features:['Всё из Core','Premium Projects','Приоритетная поддержка']},{code:'unlimit',name:'Ultimate',monthly_price:1750,token_limit:-1,devices:2,features:['Всё из Pro','Безлимит действий','2 устройства','WADEONIX Essentials Pack']}],news:[{title:'WADEONIX Mini App',body:'Личный кабинет готовится к запуску.',published_at:new Date().toISOString()}]}}
  let profileLoad,retryTimer=0,autoRetry=true,profileLicense='';
  function bootstrap(selection){
    clearTimeout(retryTimer);
    if(typeof selection==='string'){
      if(profileLoad)return profileLoad.then(()=>bootstrap(selection));
      profileLicense=selection;
    }
    if(!profileLoad)profileLoad=loadProfile(profileLicense).finally(()=>{profileLoad=null});
    return profileLoad;
  }
  $('#profile-retry').onclick=bootstrap;
  window.addEventListener('online',()=>{if(!state.data)bootstrap()});
  async function loadProfile(selection){
    for(let i=0;i<20&&!tg?.initData;i++)await new Promise(resolve=>setTimeout(resolve,100));
    const initData=tg?.initData||'';
    const notice=$('#profile-notice'),label=$('#profile-message'),retry=$('#profile-retry');
    let reopen=!initData;
    const diagnostics=[];
    let stage='SESSION';
    async function profileRequest(base){
      const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
      const route=base.includes('sslip.io')?'B':'A';
      try{
        const r=await fetch(base+'/v1/bootstrap',{method:'POST',headers:{'content-type':'application/json','x-telegram-init-data':initData},body:JSON.stringify(selection?{subscription_id:selection}:{}),cache:'no-store',redirect:'error',signal:ctl.signal});
        let d;try{d=await r.json()}catch{diagnostics.push(route+'-'+r.status+'-FORMAT');return null}
        diagnostics.push(route+'-'+r.status);
        const authMessages=['Invalid Telegram session','Invalid Telegram signature','Telegram session expired','Invalid Telegram user'];
        if(!r.ok&&authMessages.includes(d?.message)){reopen=true;stage='AUTH';throw Error('auth')}
        if(!r.ok||!d?.user||!Object.prototype.hasOwnProperty.call(d,'subscription'))return null;
        return d;
      }catch(e){if(stage==='AUTH')throw e;diagnostics.push(route+'-'+(ctl.signal.aborted?'TIMEOUT':'NETWORK'));return null}
      finally{clearTimeout(timer)}
    }
    retry.disabled=true;notice.hidden=false;label.textContent='Загружаем профиль…';
    try{
      if(reopen)throw Error('session');
      stage='ROUTES';
      let d=await profileRequest(cfg.apiUrl.replace(/\/$/,''));
      if(!d)d=await profileRequest('https://193-124-114-219.sslip.io/miniapp');
      if(!d)throw Error('profile');
      window.wadeProfileViaGateway=diagnostics.at(-1)==='B-200';
      stage='DISPLAY';
      state.data=d;render();renderAccountComputers(d);$('#connection').textContent='ONLINE';notice.hidden=true;document.body.classList.remove('profile-pending');
      return true;
    }catch{
      state.data=null;document.body.classList.add('profile-pending');$('#connection').textContent='—';
      label.textContent=reopen?'Откройте «Тариф» заново в @WadeOnix_Bot, чтобы подтвердить вход.':'Не удалось загрузить профиль. Статус подписки пока неизвестен.';
      if(stage==='SESSION')label.textContent='Telegram не передал данные входа. Закройте окно, откройте @WadeOnix_Bot и нажмите «Тариф» внутри Telegram, не в браузере.';
      label.textContent+=' Код: P5-'+stage+(diagnostics.length?' / '+diagnostics.join(', '):'');
      retry.hidden=false;
      if(!reopen&&autoRetry){autoRetry=false;retryTimer=setTimeout(bootstrap,1800)}
      return false;
    }finally{retry.disabled=false}
  }
  const accountChoice=$('#account-license-choice');
  let accountChoiceBusy=false;
  function renderAccountComputers(profile){
    const box=$('#account-computers'),summary=profile.computers;
    if(!summary||!Array.isArray(profile.licenses)||!profile.licenses.length){box.hidden=true;return;}
    box.hidden=false;
    $('#account-computer-count').textContent=`Подключено компьютеров: ${summary.connected} из ${summary.limit}`;
    accountChoice.replaceChildren();
    for(const license of profile.licenses){
      const option=document.createElement('option');option.value=license.id;
      option.textContent=`${license.plan_name}${license.access_kind==='lifetime'?' навсегда':''}${license.suffix?' · …'+license.suffix:''} · ${license.connected?'подключён':'не подключён'}`;
      accountChoice.append(option);
    }
    accountChoice.value=profile.subscription?.id||'';
    accountChoice.disabled=accountChoiceBusy||profile.licenses.length<2;
    $('#account-licenses-more').hidden=!profile.licenses_truncated;
  }
  accountChoice.onchange=async()=>{
    const id=accountChoice.value;
    if(accountChoiceBusy||!state.data?.licenses?.some(license=>license.id===id))return;
    accountChoiceBusy=true;accountChoice.disabled=true;
    try{
      if(await bootstrap(id)&&state.data.subscription?.id!==id)toast('Этот ключ больше не активен.');
    }finally{accountChoiceBusy=false;if(state.data)renderAccountComputers(state.data);}
  };
  async function selectLicense(key){
    const initData=tg?.initData||'';
    if(!initData)throw new Error('Откройте кабинет через Telegram');
    const primary=cfg.apiUrl.replace(/\/$/,'');
    const backup='https://193-124-114-219.sslip.io/miniapp';
    const routes=window.wadeProfileViaGateway?[backup,primary]:[primary,backup];
    const body=JSON.stringify({license_key:key});
    for(const base of routes){
      const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
      try{
        const response=await fetch(base+'/v1/select-license',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'content-type':'application/json','x-telegram-init-data':initData},body,signal:ctl.signal});
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.message||'Не удалось подключить ключ');
        return data;
      }catch(error){
        // A server rejection (including a key owned by another account) is final.
        // Repeating the same selection after a network failure is safe and idempotent.
        if(error.name==='Error')throw error;
      }finally{clearTimeout(timer)}
    }
    throw new Error('Не удалось связаться с сервером. Повторите попытку через минуту.');
  }
  function render(){const d=state.data,u=d.user||{},s=d.subscription,usage=d.usage||{};$('#first-name').textContent=u.first_name||'монтажёр';$('#profile-name').textContent=[u.first_name,u.last_name].filter(Boolean).join(' ')||'Wade';$('#profile-username').textContent=u.username?'@'+u.username:'Telegram';$('#avatar').textContent=(u.first_name||'WX').slice(0,2).toUpperCase();$('#plan-badge').textContent=s?.plan_name||'FREE';$('#expiry').textContent=s?.access_kind==='lifetime'?(state.lang==='ru'?'Бессрочно':'Lifetime'):s?.expires_at?new Date(s.expires_at).toLocaleDateString(state.lang==='ru'?'ru-RU':'en-US'):(state.lang==='ru'?'Без подписки':'No subscription');let lim=usage.limit===-1?'∞':(usage.limit||0);$('#usage-value').textContent=`${usage.used||0} / ${lim}`;let p=Math.min(100,usage.percent||0);$('#usage-percent').textContent=usage.limit===-1?'∞':p+'%';$('#usage-bar').style.width=p+'%';$('#usage-ring').style.background=`conic-gradient(var(--accent) ${p}%,var(--track) 0)`;$('#cycle-label').textContent=usage.cycle_ends_at?((state.lang==='ru'?'Обновится ':'Resets ')+new Date(usage.cycle_ends_at).toLocaleDateString()):(state.lang==='ru'?'Обновится после активации':'Starts after activation');$('#launches').textContent=d.activity?.launches_7d||0;const appVersion=d.app?.version||cfg.appVersion||'5.0.2';$('#version').textContent=appVersion;$('#download-meta').textContent=`v${appVersion} · Windows`;$('#license-key').textContent=s?.license_key||((state.lang==='ru')?'Нет активного ключа':'No active key');$('#referrals').textContent=(u.referrals||0)+' / 10';const trial=$('#trial-button');const available=d.trial_available!==false;trial.disabled=!available;trial.classList.toggle('trial-used',!available);trial.title=available?'Пробный период на 3 дня':'Пробный период уже использован';renderPlans();renderNews();}
  function renderPlans(){
    const lifetime=planConfig[state.plan].lifetime===true;
    if(lifetime)state.months=0;
    else if(!purchasableMonths.includes(state.months))state.months=1;
    const plan=planConfig[state.plan],quote=displayQuote();
    $('#screen-subs').dataset.plan=state.plan;
    $('#plan-name').textContent=plan.name;
    $('#plan-description').textContent=state.lang==='ru'?plan.description:plan.descriptionEn;
    $('#plan-counter').textContent=(Object.keys(planConfig).indexOf(state.plan)+1)+' / 3';
    $('#card-monthly').textContent=money(lifetime?quote.total:quote.monthly);
    $('.plan-monthly span').textContent=lifetime?'навсегда':'в месяц';
    $('.quote-monthly').hidden=lifetime;
    $('#periods').style.display=lifetime?'none':'';
    $('#quote-monthly').textContent=lifetime?'':money(quote.monthly);
    $('#plan-total').textContent=money(quote.total);
    $('#black-friday').hidden=!quote.regularTotal;
    $('#regular-total').hidden=!quote.regularTotal;
    $('#regular-total').textContent=quote.regularTotal?money(quote.regularTotal):'';
    $('#payment-quote-total').textContent='К оплате: '+money(quote.total);
    $('#total-label').textContent=(lifetime?'Один платёж · Навсегда':state.months===12?'Год':state.months===3?'3 месяца':'1 месяц')+' · Итого';
    const saving=$('#plan-saving');saving.textContent=quote.saving?'Экономия '+money(quote.saving):'';saving.hidden=!quote.saving;
    const planKeys=Object.keys(planConfig),planTabs=$('#plan-tabs');planTabs.style.setProperty('--plan-index',String(planKeys.indexOf(state.plan)));
    $$('#plan-tabs button').forEach(b=>{const active=b.dataset.plan===state.plan;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1});
    $$('#periods button').forEach(b=>{const active=+b.dataset.months===state.months;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
    const features=$('#plan-features');features.replaceChildren();
    const featureList=lifetime?['Все функции плагина','Безлимит действий навсегда','Все обновления включены','1 компьютер с переносом через бота']:(state.data?.plans?.find(p=>p.code===state.plan)?.features||[]);
    for(const text of featureList){const li=document.createElement('li');li.textContent=text;features.append(li)}
    for(const element of [$('#plan-card'),$('.quote')]){element.classList.remove('switching');void element.offsetWidth;element.classList.add('switching')}
  }
  function renderNews(){const b=$('#news-list');b.innerHTML='';for(const n of state.data.news||[]){const a=document.createElement('article');a.className='news-item';a.innerHTML=`<time>${new Date(n.published_at).toLocaleDateString()}</time><h4></h4><p></p>`;a.querySelector('h4').textContent=n.title;a.querySelector('p').textContent=n.body;b.appendChild(a)}if(!b.children.length)b.innerHTML='<article class="news-item"><p>Пока без новостей.</p></article>'}
  let paymentBusy=false,paymentReturnChecked=false;const checkoutRequests={};
  function validSelection(code){return (planConfig[code]?.lifetime===true?state.months===0:purchasableMonths.includes(state.months))&&Boolean(globalThis.FM_QUOTE(code,state.months))}
  function openPaymentSheet(){if(!validSelection(state.plan)){toast('Этот период недоступен');return}if(!tg?.initData){toast('Откройте Mini App через Telegram');return}resetPaymentSheet();$('#payment-sheet').showModal();tg?.HapticFeedback?.selectionChanged()}
  function paymentUrl(value,provider){try{const u=new URL(value),platega=provider==='platega',allowed=platega?['payment.platega.io','pay.platega.io','app.platega.io','payplatega.com','payment.platega.com','pay.platega.net']:['t.me','telegram.me','pay.crypt.bot','testnet-pay.crypt.bot'];return u.protocol==='https:'&&allowed.includes(u.hostname)&&!u.username&&!u.password&&(!platega||!u.port)?u.toString():''}catch{return''}}
  function requestId(){return window.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`}
  function paymentStatus(text,error=false){const status=$('#payment-status');status.textContent=text||'';status.hidden=!text;status.classList.toggle('error',error)}
  function resetPaymentSheet(){paymentBusy=false;paymentStatus('');const link=$('#payment-open');link.hidden=true;link.removeAttribute('href');const main=$('#continue-plan');main.disabled=false;main.firstChild.textContent='Продолжить ';$$('[data-payment-provider]').forEach(button=>{button.disabled=false;button.classList.remove('loading')});$('#payment-cancel').disabled=false}
  function setPaymentState(text,busy,provider=''){paymentBusy=busy;const main=$('#continue-plan');main.disabled=busy;main.firstChild.textContent=text+' ';$$('[data-payment-provider]').forEach(button=>{button.disabled=busy;button.classList.toggle('loading',busy&&button.dataset.paymentProvider===provider)});$('#payment-cancel').disabled=busy;paymentStatus(text)}
  function reserveCheckoutWindow(){if(tg?.initData)return null;try{const popup=open('about:blank','wadeonix_checkout');if(!popup)return null;popup.document.title='WadeOnix · Оплата';popup.document.body.textContent='Создаем безопасную страницу оплаты...';popup.opener=null;return popup}catch{return null}}
  function openCheckout(url,provider,popup){const link=$('#payment-open');link.href=url;link.hidden=false;link.onclick=()=>{paymentStatus('Переходим к оплате...');tg?.HapticFeedback?.selectionChanged()};let sent=false;try{if(popup&&!popup.closed){popup.location.replace(url);sent=true}else if(provider==='crypto_pay'&&(url.startsWith('https://t.me/')||url.startsWith('https://telegram.me/'))&&tg?.openTelegramLink){tg.openTelegramLink(url);sent=true}else if(tg?.openLink){tg.openLink(url,{try_instant_view:false});sent=true}else{sent=Boolean(open(url,'_blank','noopener,noreferrer'))}}catch{}paymentBusy=false;$$('[data-payment-provider]').forEach(button=>button.classList.remove('loading'));$('#payment-cancel').disabled=false;paymentStatus(sent?'Если страница не открылась, нажмите кнопку ниже':'Нажмите кнопку ниже, чтобы открыть оплату',!sent);return sent}
  async function createCheckout(provider){if(paymentBusy)return;const popup=reserveCheckoutWindow(),loading=provider==='platega'?'Создаем оплату...':'Создаем счет...',intent=`${provider}:${state.plan}:${state.months}`;checkoutRequests[intent]||=requestId();setPaymentState(loading,true,provider);const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);try{const response=await paymentFetch('create',{provider,plan:state.plan,period:state.months,quoted_total:displayQuote().total,request_id:checkoutRequests[intent]},controller.signal);const data=await response.json().catch(()=>({}));if(!response.ok){if(data.code==='PRICE_CHANGED')applySale(data);throw new Error(data.message||'Не удалось создать оплату')};const url=paymentUrl(data.payment_url,provider);if(!url)throw new Error('Платежная ссылка недоступна');delete checkoutRequests[intent];setPaymentState('Переходим к оплате...',true,provider);try{sessionStorage.setItem('wadeonix_pending_order',String(data.order_id||''))}catch{}openCheckout(url,provider,popup)}catch(error){try{popup?.close()}catch{}setPaymentState('Продолжить',false);const message=error.name==='AbortError'?'Сервис оплаты не ответил. Повторите запрос — бот проверит предыдущую попытку':(error.message||'Не удалось создать оплату');paymentStatus(message,true);toast(message)}finally{clearTimeout(timer)}}
  async function checkReturnedPayment(){if(paymentReturnChecked)return;let savedOrder='';try{savedOrder=sessionStorage.getItem('wadeonix_pending_order')}catch{}const query=new URLSearchParams(location.search),orderId=query.get('payment')||savedOrder;if(!orderId||!tg?.initData)return;paymentReturnChecked=true;toast('Проверяем оплату...');try{const response=await paymentFetch('status',{order_id:Number(orderId)},AbortSignal.timeout(20000));const data=await response.json();if(response.ok&&data.paid){try{sessionStorage.removeItem('wadeonix_pending_order')}catch{}toast(`Оплата прошла${data.expires_at?' · до '+new Date(data.expires_at).toLocaleDateString('ru-RU'):''}`);await bootstrap()}else toast('Оплата пока не подтверждена')}catch{paymentReturnChecked=false;toast('Не удалось проверить оплату')}}
  const legal={
    privacy:`<div class="legal-copy">
      <h2>Политика конфиденциальности</h2>
      <p class="legal-date">Редакция от 16.09.2026</p>
      <p>Настоящая Политика регулирует порядок обработки и защиты информации при использовании сервиса WADEONIX: Telegram-бота @WadeOnix_Bot, Telegram Mini App и плагина для Adobe After Effects и Adobe Premiere Pro.</p>
      <h3>1. Общие положения</h3>
      <p>Используя WADEONIX, Пользователь подтверждает ознакомление с настоящей Политикой. Если Пользователь не согласен с её условиями, он должен прекратить использование Сервиса.</p>
      <h3>2. Какие данные обрабатываются</h3>
      <ul><li>Telegram ID, имя, username, язык и фотография профиля, если они доступны через Telegram;</li><li>сведения о подписке, лицензии, выбранном тарифе, платежном заказе и сроке доступа;</li><li>статистика запусков, расход действий, технические идентификаторы устройства и данные, необходимые для защиты лицензии;</li><li>обращения в поддержку и история взаимодействия с Сервисом;</li><li>техническая информация, автоматически передаваемая Telegram, браузером и инфраструктурой Сервиса.</li></ul>
      <p>WADEONIX не требует паспортные данные и не получает реквизиты банковских карт. Платёжные данные обрабатываются выбранным платёжным провайдером.</p>
      <h3>3. Цели обработки</h3>
      <ul><li>авторизация и работа личного кабинета;</li><li>создание, активация и продление лицензии;</li><li>учёт лимитов, устройств и срока подписки;</li><li>обработка платежей, поддержка и предотвращение злоупотреблений;</li><li>диагностика и улучшение работы Сервиса.</li></ul>
      <h3>4. Передача данных</h3>
      <p>Данные передаются только в объёме, необходимом для работы Сервиса, исполнения обязательств или требований закона. В работе могут участвовать Telegram, Cloudflare, GitHub Pages, Platega и Crypto Pay — каждый из них обрабатывает данные по собственным правилам.</p>
      <h3>5. Хранение и защита</h3>
      <p>Данные хранятся не дольше, чем это требуется для указанных целей и исполнения обязательств. Администрация применяет разумные технические меры защиты, однако передача информации через интернет не может быть абсолютно безопасной.</p>
      <h3>6. Права Пользователя</h3>
      <p>Пользователь может запросить сведения об обработке, исправление или удаление своих данных, написав в поддержку @itsWade. Запрос рассматривается с учётом требований законодательства и необходимости хранения данных об исполненных платежах.</p>
      <h3>7. Изменение Политики</h3>
      <p>Актуальная редакция публикуется в Mini App. Продолжение использования WADEONIX после обновления Политики означает ознакомление с новой редакцией.</p>
    </div>`,
    terms:`<div class="legal-copy">
      <h2>Пользовательское соглашение</h2>
      <p class="legal-date">Редакция от 16.09.2026</p>
      <h3>1. Общие положения</h3>
      <p>Настоящее Соглашение регулирует использование сервиса WADEONIX: Telegram-бота @WadeOnix_Bot, Telegram Mini App и плагина для Adobe After Effects и Adobe Premiere Pro. Запуск Сервиса, использование его функций, активация пробного периода или оплата подписки означают принятие Соглашения.</p>
      <p>Если Пользователь не согласен с условиями, он обязан прекратить использование WADEONIX.</p>
      <h3>2. Предмет Соглашения</h3>
      <p>WADEONIX предоставляет ограниченное, неисключительное и непередаваемое право использовать программные функции в пределах выбранного тарифа и оплаченного срока. Актуальные цены и состав тарифов показываются в Mini App до оплаты.</p>
      <p>Пробный доступ действует 3 дня и включает 50 действий. Core включает 350 действий в неделю и 1 устройство; Pro — 350 действий в неделю, Premium Projects и 1 устройство; Ultimate при новой покупке — 2990 ₽ один раз: все функции, безлимит действий и обновления навсегда, 1 компьютер с переносом через бота. Условия ранее оплаченных подписок Ultimate сохраняются.</p>
      <h3>3. Правила использования</h3>
      <p>Пользователь обязуется применять Сервис законно и по прямому назначению. Запрещены передача и перепродажа ключа, обход лицензии и ограничений, вмешательство в работу Сервиса, распространение его файлов без разрешения и использование в целях, нарушающих права третьих лиц.</p>
      <h3>4. Интеллектуальная собственность</h3>
      <p>Программный код, дизайн, материалы, пресеты, проекты и другие компоненты WADEONIX охраняются законодательством об интеллектуальной собственности. Подписка не передаёт Пользователю исключительные права на Сервис.</p>
      <h3>5. Оплата и предоставление доступа</h3>
      <p>Оплата выполняется через Platega или Crypto Pay по цене, показанной перед подтверждением заказа. Доступ и лицензионный ключ выдаются после серверного подтверждения платежа. Срок подписки определяется выбранным периодом.</p>
      <p>Вопросы возврата рассматриваются через поддержку @itsWade с учётом факта предоставления доступа, причины обращения и обязательных требований применимого законодательства. Настоящее Соглашение не ограничивает права потребителя, которые нельзя ограничить договором.</p>
      <h3>6. Доступ и безопасность</h3>
      <p>Администрация вправе временно ограничить доступ при нарушении Соглашения, попытке обхода лицензии, злоупотреблении функциями или по требованию закона и платёжных провайдеров. Пользователь отвечает за сохранность своего Telegram-аккаунта и лицензионного ключа.</p>
      <h3>7. Работа Сервиса и ответственность</h3>
      <p>WADEONIX предоставляется «как есть». Возможны технические работы, обновления и временные ограничения, связанные в том числе с Adobe, Telegram и платёжными сервисами. Администрация не гарантирует совместимость с каждой версией стороннего программного обеспечения и не отвечает за последствия использования Сервиса с нарушением инструкций.</p>
      <h3>8. Изменение условий</h3>
      <p>Актуальная редакция Соглашения публикуется в Mini App. Продолжение использования WADEONIX после обновления означает принятие новой редакции.</p>
      <h3>9. Контакты</h3>
      <p>По вопросам оплаты, доступа, персональных данных и работы Сервиса Пользователь может обратиться в Telegram: @itsWade.</p>
    </div>`
  };
  document.addEventListener('click',e=>{const n=e.target.closest('[data-nav]');if(n)nav(n.dataset.nav);const m=e.target.closest('[data-modal]');if(m){$('#modal-body').innerHTML=legal[m.dataset.modal];$('#modal').showModal()}});$$('#periods [data-months]').forEach(b=>b.onclick=()=>{$$('#periods button').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.months=+b.dataset.months;renderPlans()});$('#trial-button').onclick=()=>{if(state.data?.trial_available===false){toast('Пробный период уже использован');return}const url=`https://t.me/${cfg.botUsername||'WadeOnix_Bot'}?start=trial_3d`;tg?.openTelegramLink?tg.openTelegramLink(url):open(url,'_blank','noopener');toast('Бот выдаст ключ и синхронизирует его с кабинетом')};$('#copy-key').onclick=()=>navigator.clipboard.writeText(state.data?.subscription?.license_key||'').then(()=>toast('Скопировано'));$('#copy-ref').onclick=()=>navigator.clipboard.writeText(state.data?.user?.referral_link||'').then(()=>toast('Ссылка скопирована'));$('#download-win').onclick=()=>{const u=state.data?.app?.windows_url||cfg.windowsDownloadUrl;if(u)tg?.openLink?tg.openLink(u):open(u,'_blank','noopener');else toast('Ссылка на установщик пока не опубликована')};$('#support-link').href='https://t.me/'+(cfg.supportUsername||'itsWade');$('#modal-close').onclick=()=>$('#modal').close();$$('[data-i18n]').forEach(x=>x.textContent=tr(x.dataset.i18n));const tl=cfg.tributeLinks||{};if(tl.basic&&tl.pro&&tl.unlimit){const per=$('#periods');if(per)per.style.display='none'}
  const keyForm=$('#key-form'),keyInput=$('#new-license-key'),saveKey=$('#save-key');$('#change-key').onclick=()=>{keyForm.hidden=false;keyInput.focus()};$('#cancel-key').onclick=()=>{keyForm.hidden=true;keyInput.value=''};keyForm.onsubmit=async e=>{e.preventDefault();const key=keyInput.value.trim().toUpperCase();if(key.length<8){toast('Введите полный ключ');return}saveKey.disabled=true;saveKey.textContent='Проверяю…';try{await selectLicense(key);const loaded=await bootstrap('');keyForm.hidden=true;keyInput.value='';toast(loaded&&state.data.subscription?.license_key===key?'Ключ выбран, статистика обновлена':'Ключ сохранён. Обновите профиль, чтобы увидеть его.')}catch(err){toast(err.message||'Ошибка ключа')}finally{saveKey.disabled=false;saveKey.textContent='Подключить'}};renderTelegramAvatar();tg?.ready();tg?.expand();tg?.setHeaderColor?.('#000000');tg?.setBackgroundColor?.('#000000');bootstrap();
  const toolGroups={
    tools:{label:'Инструменты',title:'Обработка',items:[['scissors','Убрать паузы','Вырезает тишину на таймлайне'],['caption','Субтитры','Распознаёт речь и создаёт субтитры'],['ban','Цензура','Находит мат и запикивает его'],['music','Маркеры по битам','Ставит маркеры в ритм музыки'],['sliders','Шумодав','Очищает звук от фонового шума']]},
    record:{label:'Запись',title:'Записывай',items:[['mic','Запись голоса','Записывайте озвучку для своего проекта'],['music','На таймлайн','Добавляйте готовую запись в проект']]},
    fx:{label:'Fast FX',title:'Создавай',items:[['sliders','Fast FX','Быстрые эффекты для вашего монтажа'],['ducking','Даккинг музыки','Автоматически приглушает музыку под речь','Только Premiere Pro']]},
    sfx:{label:'SFX',title:'Звучание',items:[['music','Библиотека звуков','Звуковые эффекты по категориям'],['search','Поиск по названию','Найдите нужный звук за секунды'],['folder','Мои звуки','Сохранённые звуки на вашем компьютере']]},
    motion:{label:'Motion',title:'Движение',items:[['motion','Motion','Анимация и движение для ваших проектов']]}
  };
  const iconPaths={scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 13 13M8 16 21 3"/>',caption:'<rect x="2" y="4" width="20" height="16" rx="4"/><path d="M10 9H6v6h4m8-6h-4v6h4"/>',ban:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',music:'<path d="M9 18V5l12-2v13M9 8l12-2"/><ellipse cx="5.5" cy="18" rx="3.5" ry="3"/><ellipse cx="17.5" cy="16" rx="3.5" ry="3"/>',ducking:'<path d="M4 14V7l7-2v7M4 9l7-2"/><circle cx="2.8" cy="14.5" r="2.2"/><circle cx="9.8" cy="12.5" r="2.2"/><path d="M14 8h7m-7 4h5m-5 4h3m2-2 2 2 2-2"/>',sliders:'<path d="M2 6h7m4 0h9M2 18h12m4 0h4"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="18" r="2"/>',mic:'<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/>',folder:'<path d="M3 6h7l2 3h9v11H3Z"/>',motion:'<path d="m10 4 9 8-9 8M3 4l9 8-9 8"/>'};
  function renderTools(){
    const tabs=$('#tool-tabs');tabs.replaceChildren();
    Object.entries(toolGroups).forEach(([key,group])=>{const b=document.createElement('button');b.textContent=group.label;b.dataset.tool=key;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(state.tool===key));b.classList.toggle('active',state.tool===key);b.onclick=()=>{state.tool=key;renderTools()};tabs.append(b)});
    const group=toolGroups[state.tool];$('#workspace-title').textContent=group.title;
    $('#tool-list').innerHTML=group.items.map(([icon,name,description,platform])=>`<article class="tool-row"><span class="tool-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths[icon]}</svg></span><div><h4>${name}</h4><p>${description}</p>${platform?`<span class="tool-platform">${platform}</span>`:''}</div></article>`).join('');
  }
  $$('#plan-tabs button').forEach(b=>b.onclick=()=>{state.plan=b.dataset.plan;renderPlans()});
  $('#plan-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const keys=Object.keys(planConfig),step=e.key==='ArrowRight'?1:-1;state.plan=keys[(keys.indexOf(state.plan)+step+keys.length)%keys.length];renderPlans();$('#plan-tabs .active').focus()});
  let touchStart;
  $('#plan-card').addEventListener('touchstart',e=>{touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY}},{passive:true});
  $('#plan-card').addEventListener('touchend',e=>{if(!touchStart)return;const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;touchStart=null;if(Math.abs(dx)<45||Math.abs(dx)<Math.abs(dy))return;const keys=Object.keys(planConfig);state.plan=keys[Math.max(0,Math.min(keys.length-1,keys.indexOf(state.plan)+(dx<0?1:-1)))];renderPlans()},{passive:true});
  $('#continue-plan').onclick=openPaymentSheet;
  $$('[data-payment-provider]').forEach(button=>button.onclick=()=>createCheckout(button.dataset.paymentProvider));
  $('#payment-cancel').onclick=()=>{if(!paymentBusy)$('#payment-sheet').close()};
  $('#payment-sheet').addEventListener('cancel',event=>{if(paymentBusy)event.preventDefault()});
  $('#payment-sheet').addEventListener('close',()=>{if(!paymentBusy)resetPaymentSheet()});
  function launchScreen(){
    const query=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
    const values=[query.get('tab'),query.get('screen'),query.get('route'),query.get('startapp'),query.get('start_param'),query.get('tgWebAppStartParam'),hash.get('tab'),hash.get('tgWebAppStartParam'),tg?.initDataUnsafe?.start_param,new URLSearchParams(tg?.initData||'').get('start_param'),location.hash.slice(1)];
    for(const value of values){const v=String(value||'').toLowerCase().replace(/^\//,'');if(['subs','plans','tariffs','pricing','subscribe','subscription','buy'].includes(v)||v.startsWith('buy_'))return 'subs';if(['app','me','home'].includes(v))return v}
    return 'app';
  }
  function safeArea(){const inset=tg?.safeAreaInset||{},content=tg?.contentSafeAreaInset||{};for(const edge of ['top','bottom','left','right'])document.documentElement.style.setProperty('--tg-safe-'+edge,((inset[edge]||0)+(content[edge]||0))+'px')}
  safeArea();tg?.onEvent?.('safeAreaChanged',safeArea);tg?.onEvent?.('contentSafeAreaChanged',safeArea);
  renderTools();nav(launchScreen());setTimeout(checkReturnedPayment,250);
  refreshSale();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){renderPlans();refreshSale()}});
})();
