// 通知の中身を、その端末だけが読める形に暗号化して、通知サーバー（Apple・Google など）に送る
// 決まり：RFC 8291（暗号化）・RFC 8188（aes128gcm）・RFC 8292（VAPID）
const te = new TextEncoder();
export const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a: Uint8Array[]) => {
  const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of a) r.set(x, o), (o += x.length);
  return r;
};
const EC = { name: 'ECDH', namedCurve: 'P-256' };
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, k, n * 8));
}
// fix … 確かめる時だけ使う（決まった鍵と塩で、決まった答えになるか）
export async function encrypt(text: string, p256dh: string, auth: string, fix?: { pair: CryptoKeyPair; salt: Uint8Array }) {
  const ua = unb64(p256dh);
  const pair = fix?.pair ?? ((await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair);
  const salt = fix?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua as BufferSource, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256));
  const ikm = await hkdf(unb64(auth), shared, cat(te.encode('WebPush: info\0'), ua, pub), 32);
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, key, cat(te.encode(text), new Uint8Array([2])) as BufferSource));
  return cat(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, body);
}
export type Key = { pub: string; jwk: JsonWebKey };
export async function newKey(): Promise<Key> {
  const k = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', k.privateKey);
  return { pub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey))), jwk: { kty, crv, x, y, d } };
}
export async function vapid(endpoint: string, key: Key, sub: string) {
  const part = (o: unknown) => b64(te.encode(JSON.stringify(o)));
  const t = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub });
  const k = await crypto.subtle.importKey('jwk', key.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, te.encode(t)));
  return `vapid t=${t}.${b64(s)}, k=${key.pub}`;
}
export type Sub = { endpoint: string; p256dh: string; auth: string };
export async function send(s: Sub, text: string, key: Key, sub: string, ttl: number) {
  const r = await fetch(s.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapid(s.endpoint, key, sub), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: 'high' },
    body: (await encrypt(text, s.p256dh, s.auth)) as BodyInit,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  await r.body?.cancel();
  return r.status;
}
