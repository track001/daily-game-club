// Resolve an address against the locally loaded IP database. Never use a network lookup.
export function approximateLocation(reader,ip){
 if(!ip||typeof ip!=='string')return null;
 const normalized=ip.toLowerCase();
 if(normalized==='::'||normalized==='::1'||/^f[cd]|^fe[89ab]|^ff|^2001:db8(?::|$)/i.test(normalized))return null;
 const v4=normalized.match(/(?:^|^::ffff:)(\d+\.\d+\.\d+\.\d+)$/)?.[1];
 if(v4){const [a,b,c]=v4.split('.').map(Number);if(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===192&&b===0&&[0,2].includes(c)||a===198&&[18,19].includes(b)||a===198&&b===51&&c===100||a===203&&b===0&&c===113)return null}
 try{const r=reader.get(ip);if(!r)return null;const city=r.city?.names?.en||null,state=r.subdivisions?.[0]?.names?.en||null,country=r.country?.names?.en||r.country?.iso_code||null;return city||state||country?{city,state,country}:null}catch{return null}
}
export const locationLabel=loc=>loc?[...new Set([loc.city,loc.state,loc.country].filter(Boolean))].join(', '):'Location unavailable';
