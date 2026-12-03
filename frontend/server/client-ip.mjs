import {isIP} from 'node:net';
import {readFile} from 'node:fs/promises';

// The Web BFF sits behind the Gateway (ADR 0028). It believes the forwarded client address
// only when the TCP peer proved, with a client certificate, that it is the Gateway.
const FINGERPRINT=/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;
export const CLIENT_IP_HEADER='x-smartgym-client-ip';

export function parseTrustedFingerprints(value){
  if(!value)return [];
  let list;try{list=JSON.parse(value);}catch{throw new Error('Invalid trusted proxy fingerprint allowlist');}
  if(!Array.isArray(list)||!list.every(item=>typeof item==='string'&&FINGERPRINT.test(item)))throw new Error('Invalid trusted proxy fingerprint allowlist');
  return list;
}
const trusted=parseTrustedFingerprints(process.env.BFF_TRUSTED_PROXY_FINGERPRINTS);

export const socketAddress=req=>{let ip=req.socket.remoteAddress??'';if(ip.startsWith('::ffff:'))ip=ip.slice(7);return ip;};

/** Real client address: the Gateway's header when the peer is the Gateway, else the socket address. */
export function clientIp(req,allowed=trusted){
  const direct=socketAddress(req);
  if(allowed.length&&req.socket.authorized===true){
    const fingerprint=req.socket.getPeerCertificate?.()?.fingerprint256;
    const forwarded=req.headers[CLIENT_IP_HEADER];
    if(fingerprint&&allowed.includes(fingerprint)&&typeof forwarded==='string'&&isIP(forwarded))return forwarded;
  }
  return direct;
}

/** Extra HTTPS options that ask the peer for a client certificate when a Gateway is configured. */
export async function trustedProxyTlsOptions(){
  if(!trusted.length)return {};
  if(!process.env.BFF_TRUSTED_PROXY_CA_FILE)throw new Error('Missing BFF_TRUSTED_PROXY_CA_FILE');
  // rejectUnauthorized stays false: direct health probes without a certificate still connect, but are never trusted.
  return {requestCert:true,rejectUnauthorized:false,ca:await readFile(process.env.BFF_TRUSTED_PROXY_CA_FILE,'utf8')};
}
