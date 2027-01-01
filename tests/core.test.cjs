const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('../assets/core.js'),{convert}=require('../scripts/import-sheet.cjs');
const catalog=require('../data/products.json');
const base={id:'fixture',slug:'ejemplo-no-publicado',status:'draft',name:'Ejemplo de prueba',description:'Datos solo para pruebas',price:500,priceType:'reference',images:['resources/ramo-rojo.jpg'],category:'ramos',occasions:['cumpleanos'],flowers:['rosa'],colors:['rojo'],variations:[]};
const order={budget:'500',date:'2026-12-15',time:'13-17',region:'cdmx',neighborhood:'Colonia de prueba',borough:'Cuauhtémoc',postalCode:'06000',dedication:'Prueba & cariño #1 + flores',customization:'Solo para pruebas',notes:'No es un pedido real',accepted:true,requestId:'AL-TEST',hasReference:true};
test('El catálogo administrable tiene IDs, slugs, precios e imágenes válidos',()=>{assert.equal(core.validateProducts(catalog).length,catalog.length);assert.equal(new Set(catalog.map(p=>p.id)).size,catalog.length);});
test('El importador conserva nombres, descripciones y precios de la fuente sin inventarlos',()=>{const table=require('../catalog-source.json'),source=convert(table);for(const p of source){const row=table.rows.find(row=>String(row.c[0].v)===p.id);assert.ok(row);assert.equal(p.name,String(row.c[1].v).trim());assert.equal(p.price,Number(row.c[2].v));assert.equal(p.description,String(row.c[4].v).trim());const image=row.c[3].v;assert.equal(p.images[0],image.startsWith('https://')?image:'resources/'+image);}});
test('Los filtros se combinan, no se reemplazan',()=>{const products=[{...base,id:'1',status:'published',price:450},{...base,id:'2',status:'published',category:'plantas',price:400},{...base,id:'3',status:'published',price:650}];assert.deepEqual(core.filterProducts(products,{category:'ramos',budget:500,occasion:'cumpleanos',flower:'rosa',color:'rojo'}).map(p=>p.id),['1']);});
test('Un producto sin etiquetas no se clasifica por inferencias',()=>{assert.equal(core.filterProducts([{...base,status:'published',occasions:[]}],{occasion:'amor'}).length,0);});
test('Borradores y retirados quedan fuera del catálogo público',()=>{assert.equal(core.filterProducts([base,{...base,id:'retired',status:'retired'}]).length,0);});
test('Productos para cotizar no entran en filtros numéricos',()=>{assert.equal(core.filterProducts([{...base,status:'published',priceType:'quote',price:null}],{budget:8000}).length,0);});
test('No se aceptan duplicados, precios inválidos ni rutas inseguras',()=>{assert.throws(()=>core.validateProducts([base,base]));assert.throws(()=>core.validateProducts([{...base,price:NaN}]));assert.throws(()=>core.validateProducts([{...base,images:['javascript:alert(1)']}]));assert.equal(core.safeImage('resources/../secret.jpg'),'');assert.equal(core.safeImage('https://user:secret@example.com/photo.jpg'),'');});
test('Las variaciones solo tienen datos explícitos y válidos',()=>{assert.throws(()=>core.validateProducts([{...base,variations:[{id:'size',label:'Prueba',priceType:'fixed',price:-1}]}]));});
test('Una solicitud completa valida; no pide datos innecesarios',()=>{assert.deepEqual(core.validateOrder(order,'2026-10-08'),{});assert.ok(!('name' in order));assert.ok(!('phone' in order));assert.ok(!('email' in order));});
test('Se rechazan fechas pasadas e inexistentes, CP y zonas inválidas',()=>{for(const date of ['2026-01-01','2026-02-30','fecha inválida'])assert.ok(core.validateOrder({...order,date},'2026-10-08').date);assert.ok(core.validateOrder({...order,postalCode:'123'},'2026-10-08').postalCode);assert.ok(core.validateOrder({...order,borough:'Inventada'},'2026-10-08').borough);assert.ok(core.validateOrder({...order,region:'otra'},'2026-10-08').region);});
test('Municipio del Estado de México y franja flexible son solicitudes válidas',()=>{assert.deepEqual(core.validateOrder({...order,region:'edomex',borough:'Municipio de prueba',time:'flexible'},'2026-10-08'),{});});
test('El presupuesto y reconocimiento de condiciones son obligatorios',()=>{assert.ok(core.validateOrder({...order,budget:'0'},'2026-10-08').budget);assert.ok(core.validateOrder({...order,accepted:false},'2026-10-08').accepted);assert.ok(core.validateOrder({...order,notes:'x'.repeat(1001)},'2026-10-08').notes);});
test('El mínimo de personalización es configurable sin cambiar la validación',()=>{assert.ok(core.validateOrder({...order,budget:'499'},'2026-10-08',500).budget);assert.deepEqual(core.validateOrder({...order,budget:'500'},'2026-10-08',500),{});});
test('Fecha local usa CDMX aunque UTC ya haya cambiado de día',()=>{assert.equal(core.localDate(new Date('2026-10-09T02:00:00Z')),'2026-10-08');});
test('WhatsApp conserva acentos, &, +, # y saltos sin parámetros inyectados',()=>{const text=core.orderMessage(order,base,{brand:'Jardín Eterno CDMX',utm_source:'instagram',utm_campaign:'prueba'}),url=new URL(core.whatsappUrl('525618689260',text));assert.equal(url.searchParams.get('text'),text);assert.equal([...url.searchParams].length,1);assert.match(text,/Fotografía.*no se ha enviado automáticamente/);assert.match(text,/no confirma compra ni pago/);assert.match(text,/AL-TEST/);assert.match(text,/Jardín Eterno CDMX/);assert.throws(()=>core.whatsappUrl('invalid',text));});
test('Precios desde y cotización no se convierten en totales garantizados',()=>{assert.match(core.priceLabel({...base,priceType:'from'}),/^Desde /);assert.equal(core.priceLabel({...base,priceType:'quote'}),'Solicita cotización');});
test('Los importes con centavos no se redondean a un precio distinto',()=>{assert.equal(core.money(500.5),'$500.50');});
test('UTM conserva campos de campaña y rechaza datos personales y ruido',()=>{const a=core.attributionFrom('?marca=jardin-eterno-cdmx&utm_source=instagram&utm_campaign=rosas&utm_term=person%40example.com&email=secret');assert.equal(a.brand,'Jardín Eterno CDMX');assert.equal(a.utm_campaign,'rosas');assert.equal(a.utm_term,undefined);assert.equal(a.email,undefined);});
test('Importar conserva metadatos manuales y retira filas ausentes',()=>{const snapshot=require('../catalog-source.json');const previous=convert(snapshot);previous[0].flowers=['rosa'];previous[0].variations=[{id:'opcion',label:'Variación de prueba',priceType:'reference',price:650}];const result=convert({...snapshot,rows:snapshot.rows.slice(0,-1)},previous);assert.deepEqual(result[0].flowers,['rosa']);assert.equal(result[0].variations.length,1);assert.equal(result.at(-1).status,'retired');});
test('Importación vacía o sin columnas no sobrescribe datos',()=>{assert.throws(()=>convert({cols:[],rows:[]}));assert.throws(()=>convert({cols:[],rows:[{c:[]}]}));});
test('IVA: centavos con impuesto sin error de coma flotante',()=>{
 const tax=require('../assets/core.js');
 assert.equal(tax.toCents(599),59900);assert.equal(tax.toCents(694.84),69484);assert.equal(tax.toCents(0.07),7);
 assert.equal(tax.taxedCents(59900,0.16),69484);assert.equal(tax.taxedCents(99900,0.16),115884);assert.equal(tax.taxedCents(100,0.16),116);assert.equal(tax.taxedCents(33333,0.16),38666);
 assert.equal(tax.taxedCents(59900,0),59900);assert.equal(tax.taxedCents(105,0.16),122);
});
test('applyTax devuelve una copia con precios finales y respeta cotizaciones',()=>{
 const tax=require('../assets/core.js');
 const source=[{price:599,priceType:'fixed',variations:[{id:'a',price:100,priceType:'fixed'},{id:'b',price:null,priceType:'quote'}]},{price:null,priceType:'quote',variations:[]}];
 const result=tax.applyTax(source,0.16);
 assert.equal(result[0].price,694.84);assert.equal(result[0].variations[0].price,116);assert.equal(result[0].variations[1].price,null);assert.equal(result[1].price,null);
 assert.equal(source[0].price,599);assert.equal(source[0].variations[0].price,100);
 assert.equal(tax.applyTax(source,0)[0].price,599);
});
test('los importes se rotulan según traigan o no IVA desglosado',()=>{
 assert.deepEqual(core.amountLabels({subtotalCents:69500,ivaCents:0}),{products:'Arreglos (IVA incluido)',tax:''});
 assert.deepEqual(core.amountLabels({subtotalCents:119800,ivaCents:19168}),{products:'Subtotal sin IVA',tax:'IVA (16 %)'});
 // Un pedido que alguien editó en la hoja no debe mostrar un porcentaje imposible.
 assert.deepEqual(core.amountLabels({subtotalCents:0,ivaCents:500}),{products:'Subtotal sin IVA',tax:'IVA'});
});
test('canBuy exige publicado, disponible, precio fijo y sin variaciones',()=>{
 const tax=require('../assets/core.js');
 const ok={status:'published',availability:'available',priceType:'fixed',price:599,variations:[]};
 assert.equal(tax.canBuy(ok),true);
 assert.equal(tax.canBuy({...ok,availability:'confirm'}),false);assert.equal(tax.canBuy({...ok,availability:'unavailable'}),false);
 assert.equal(tax.canBuy({...ok,priceType:'reference'}),false);assert.equal(tax.canBuy({...ok,priceType:'from'}),false);
 assert.equal(tax.canBuy({...ok,status:'draft'}),false);assert.equal(tax.canBuy({...ok,variations:[{id:'a'}]}),false);
 assert.equal(tax.canBuy(null),false);
});
