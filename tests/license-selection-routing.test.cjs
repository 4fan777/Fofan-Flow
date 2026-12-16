const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../miniapp/app.js'),'utf8');
const start=source.indexOf('  async function selectLicense(key)');
const end=source.indexOf('  function render(){',start);
assert.ok(start>0&&end>start,'selectLicense must remain independently testable');
const selection=source.slice(start,end);

function setup({viaGateway=false,primaryDown=false,gatewayDown=false,primaryStatus=200}={}){
  const calls=[];
  const cfg={apiUrl:'https://worker.example'};
  const backup='https://193-124-114-219.sslip.io/miniapp';
  const context={cfg,window:{wadeProfileViaGateway:viaGateway},tg:{initData:'signed-telegram-session'},
    AbortController,setTimeout,clearTimeout,JSON,Error,
    fetch:async(url,options)=>{
      calls.push({url,options});
      if((url.startsWith(cfg.apiUrl)&&primaryDown)||(url.startsWith(backup)&&gatewayDown))throw TypeError('Failed to fetch');
      const status=url.startsWith(cfg.apiUrl)?primaryStatus:200;
      return {ok:status===200,status,json:async()=>status===200?{ok:true}:{message:'Ключ не принадлежит этому аккаунту'}};
    }};
  vm.createContext(context);
  vm.runInContext(selection,context);
  return {context,calls,backup};
}

test('a profile loaded through the gateway selects its key through the same gateway',async()=>{
  const {context,calls,backup}=setup({viaGateway:true,primaryDown:true});
  assert.equal((await context.selectLicense('FF1-TEST')).ok,true);
  assert.deepEqual(calls.map(c=>c.url),[backup+'/v1/select-license']);
  assert.equal(calls[0].options.headers['x-telegram-init-data'],'signed-telegram-session');
});
test('network failure on the primary retries the idempotent key selection through the gateway',async()=>{
  const {context,calls,backup}=setup({primaryDown:true});
  assert.equal((await context.selectLicense('FF1-TEST')).ok,true);
  assert.deepEqual(calls.map(c=>c.url),['https://worker.example/v1/select-license',backup+'/v1/select-license']);
  assert.equal(calls[0].options.body,calls[1].options.body);
});
test('an ownership rejection is never treated as a route failure',async()=>{
  const {context,calls}=setup({primaryStatus:404});
  await assert.rejects(context.selectLicense('FF1-OTHER'),/Ключ не принадлежит/);
  assert.equal(calls.length,1);
});
test('both routes down produces a useful error rather than Failed to fetch',async()=>{
  const {context}=setup({primaryDown:true,gatewayDown:true});
  await assert.rejects(context.selectLicense('FF1-TEST'),/Не удалось связаться/);
});
