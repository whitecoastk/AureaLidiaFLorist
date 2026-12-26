// Google simulado para la demostración: acepta «demo:correo» sin comprobar nada. Solo se carga con datos de ejemplo.
import {HttpError} from '../src/http.mjs';

export const createFakeGoogle=()=>({async verify(credential){
  const email=String(credential).match(/^demo:([^\s@]+@[^\s@]+\.[^\s@]+)$/)?.[1];
  if(!email)throw new HttpError(401,'No pudimos comprobar tu cuenta de Google.','google');
  return {email:email.toLowerCase()};
}});
