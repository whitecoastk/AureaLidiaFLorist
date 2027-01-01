// Almacén de las cuentas de clientes y del acceso al taller: documentos sueltos por tipo e identificador.
// En producción es Firestore, dentro del mismo proyecto de Google Cloud; en la demostración y las pruebas, la memoria.
// Solo el servidor lo usa: el navegador nunca habla con la base. Para cambiar de base basta otra función con estos métodos:
//   get(tipo,id) · set(tipo,id,datos,{owner,expiresAt}) · remove([[tipo,id],…]) · owned(tipo,dueño) · expired(tipo,momento)
// taller: sesiones del propietario en el taller. accesos: enlaces de quienes ayudan. guardados: qué pedido o abono salió de cada envío del teléfono, para que reintentar no duplique.
const KINDS=['cuentas','sesiones','codigos','envios','avisos','taller','accesos','guardados'];
const PAGE=200;
function check(kind,id){
  if(!KINDS.includes(kind))throw Error('Tipo de documento desconocido.');
  if(id!==undefined&&(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(id)))throw Error('Identificador de documento inválido.');
}

export function createMemoryDocuments(){
  const memory=new Map(KINDS.map(kind=>[kind,new Map()]));
  const ids=(kind,test)=>[...memory.get(kind)].filter(([,doc])=>test(doc)).slice(0,PAGE).map(([id])=>id);
  return {
    async get(kind,id){check(kind,id);const doc=memory.get(kind).get(id);return doc?structuredClone(doc):null;},
    async set(kind,id,data,{owner='',expiresAt=null}={}){check(kind,id);memory.get(kind).set(id,structuredClone({data,owner,expiresAt}));},
    async remove(list){for(const [kind,id] of list){check(kind,id);memory.get(kind).delete(id);}},
    async owned(kind,owner){check(kind);return ids(kind,doc=>doc.owner===owner);},
    async expired(kind,before){check(kind);return ids(kind,doc=>doc.expiresAt!==null&&doc.expiresAt<before);},
  };
}

// API REST de Firestore con la misma cuenta de servicio que lee la hoja. Cada documento guarda sus datos como texto JSON
// y dos campos para buscar: dueño y vencimiento.
export function createFirestore({auth,projectId,fetcher=fetch}){
  const root='projects/'+projectId+'/databases/(default)/documents',base='https://firestore.googleapis.com/v1/'+root;
  const name=(kind,id)=>'/tienda_'+kind+'/'+id;
  async function call(path,{method='GET',body}={}){
    const response=await fetcher(base+path,{method,headers:{Authorization:'Bearer '+await auth.token(),Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
    if(response.status===404&&method==='GET')return null;
    // El cuerpo del error puede incluir datos de clientes: no se propaga.
    if(!response.ok)throw Object.assign(Error('Firestore respondió '+response.status),{status:response.status});
    return response.json();
  }
  async function search(kind,field,op,value){
    check(kind);
    const rows=await call(':runQuery',{method:'POST',body:{structuredQuery:{select:{fields:[{fieldPath:'__name__'}]},from:[{collectionId:'tienda_'+kind}],where:{fieldFilter:{field:{fieldPath:field},op,value}},limit:PAGE}}});
    return rows.filter(row=>row.document).map(row=>row.document.name.split('/').at(-1));
  }
  return {
    async get(kind,id){
      check(kind,id);
      const doc=await call(name(kind,id));
      if(!doc)return null;
      const {json,owner,expiresAt}=doc.fields;
      return {data:JSON.parse(json.stringValue),owner:owner.stringValue,expiresAt:expiresAt?.timestampValue?Date.parse(expiresAt.timestampValue):null};
    },
    async set(kind,id,data,{owner='',expiresAt=null}={}){
      check(kind,id);
      await call(name(kind,id),{method:'PATCH',body:{fields:{json:{stringValue:JSON.stringify(data)},owner:{stringValue:owner},expiresAt:expiresAt===null?{nullValue:null}:{timestampValue:new Date(expiresAt).toISOString()}}}});
    },
    // Todo o nada: al eliminar una cuenta no puede quedar una sesión viva.
    async remove(list){
      for(const [kind,id] of list)check(kind,id);
      if(list.length)await call(':commit',{method:'POST',body:{writes:list.map(([kind,id])=>({delete:root+name(kind,id)}))}});
    },
    owned:(kind,owner)=>search(kind,'owner','EQUAL',{stringValue:owner}),
    expired:(kind,before)=>search(kind,'expiresAt','LESS_THAN',{timestampValue:new Date(before).toISOString()}),
  };
}
