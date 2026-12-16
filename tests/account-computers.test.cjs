const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../miniapp/app.js'),'utf8');
const slice=source.slice(source.indexOf('  let profileLoad'),source.indexOf('  async function selectLicense'));

test('switching a visible key loads the separate profile and code target without a global selection write',async()=>{
  const nodes=new Map(),calls=[];
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]}});
    return nodes.get(id);
  };
  const keys=['key-1','key-2'];
  const context={$, state:{},cfg:{apiUrl:'https://test.invalid'},window:{addEventListener(){}},
    document:{body:{classList:{add(){},remove(){}}},createElement(){return {}}},tg:{initData:'test-session'},
    render(){ $('#license-key').textContent=context.state.data.subscription.license_key; },toast(){},AbortController,setTimeout,clearTimeout,
    fetch:async(url,request)=>{
      assert.equal(url,'https://test.invalid/v1/bootstrap');
      const body=JSON.parse(request.body);calls.push(body);
      const index=body.subscription_id==='key-2'?1:0;
      return {status:200,ok:true,json:async()=>({user:{},subscription:{id:keys[index],license_key:['FF1-AAAA','FF1-BBBB'][index]},
        licenses:keys.map((id,i)=>({id,plan_name:'Ultimate',suffix:['AAAA','BBBB'][i],access_kind:'lifetime',connected:1})),computers:{connected:2,limit:5}})};
    }};
  vm.createContext(context);vm.runInContext(slice,context);
  await context.bootstrap();
  assert.equal($('#account-computer-count').textContent,'Подключено компьютеров: 2 из 5');
  const choice=$('#account-license-choice');
  assert.deepEqual(choice.children.map(x=>x.value),keys);
  assert.equal($('#license-key').textContent,'FF1-AAAA');
  choice.value='key-2';await choice.onchange();
  assert.equal($('#license-key').textContent,'FF1-BBBB');
  assert.deepEqual(calls,[{},{subscription_id:'key-2'}]);
});
