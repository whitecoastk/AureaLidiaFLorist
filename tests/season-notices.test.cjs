const {test}=require('node:test'),assert=require('node:assert/strict');
const {open}=require('./fixtures/mini-dom.cjs'),core=require('../assets/core.js'),view=require('../assets/catalog-view.js'),products=require('../data/products.json');
const inDays=count=>core.localDate(new Date(Date.now()+count*86400000));
const seasons=[{name:'San Valentín',from:inDays(20),to:inDays(25),priced:true},{name:'Primavera',from:inDays(40),to:inDays(40),priced:false}];
async function catalog(extra={}){
  const p=open({html:'catalogo.html',scripts:['assets/live-catalog.js'],url:'https://aurealidiaflorist.com/catalogo.html',catalog:{FloristCatalogView:view,FloristAnalytics:{propagate(){},track(){}}},
    config:{whatsapp:'525618689260',api:{baseUrl:'https://api.test'},staticIds:[],images:{}},responses:{'/data/catalog.json':{status:200,body:products},'/api/catalogo':{status:200,body:{products:products.map(product=>({...product,buyable:true})),zones:[],seasons,checkout:true,stale:false,...extra}}}});
  await p.ready();return p;
}
test('el catálogo muestra una línea por temporada próxima',async()=>{
  const box=(await catalog()).ids['season-notices'];
  assert.equal(box.hidden,false);assert.equal(box.children.length,2);
  assert.equal(box.children[0].textContent,core.seasonNotice(seasons[0],inDays(0)));assert.match(box.children[1].textContent,/WhatsApp/);
});
test('sin temporadas, sin pago en línea o con una respuesta rara no se muestra nada',async()=>{
  for(const extra of [{seasons:[]},{seasons:undefined},{checkout:false},{seasons:[null,{name:5,from:'x',to:'y'}]}]){
    const p=await catalog(extra);assert.equal(p.ids['season-notices'].hidden,true,JSON.stringify(extra));assert.match(p.ids['products-grid'].innerHTML,/Ramo Mediano/,'el catálogo se dibujó');
  }
});
