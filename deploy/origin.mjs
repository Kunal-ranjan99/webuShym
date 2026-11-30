import {isIP} from 'node:net';
export function validateOrigin(origin){
 const url=new URL(origin);
 if(url.origin!==origin||!(url.protocol==='https:'||(url.protocol==='http:'&&isIP(url.hostname)===4)))throw Error('Use an HTTPS domain or HTTP IPv4 origin without a trailing slash');
 return origin;
}
