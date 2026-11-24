export const exportModes=['print-bleed','marks','proof-bleed','digital-clean'];
export function localOutputAvailable(location){
  return location.protocol==='http:'&&location.hostname==='127.0.0.1';
}
export async function requestOutput(options,signal){
  const readiness=await fetch('/api/output',{signal,cache:'no-store'});
  if(!readiness.ok || !(readiness.headers.get('Content-Type')||'').includes('application/json') ||
     (await readiness.json()).engine!=='psg-local')throw Error('PSG local output assistant is unavailable');
  const response=await fetch('/api/output',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(options),signal});
  if(!response.ok)throw Error((await response.json()).error||'Output failed');
  return response.blob();
}
