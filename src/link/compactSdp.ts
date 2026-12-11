// Minimale SDP voor een WebRTC DataChannel, zodat offer/answer in één QR-code past.
// We nemen alleen wat per verbinding verschilt (ICE-gegevens, DTLS-fingerprint, candidates)
// en bouwen aan de andere kant een volledige, standaard SDP op.
//
// Formaat (tekst):  S1|<o|a>|<ufrag>|<pwd>|<fingerprint base64url>|<cand>;<cand>...
// cand:             <u|t><ip>:<port>   (u = udp, t = tcp passive; alleen host-candidates)

export type SdpKind = 'offer' | 'answer';

export interface CompactCandidate { proto: 'udp' | 'tcp'; ip: string; port: number; }
export interface CompactSdp {
  kind: SdpKind;
  ufrag: string;
  pwd: string;
  fingerprint: string; // "AB:CD:..." (sha-256)
  candidates: CompactCandidate[];
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/** Haalt de compacte velden uit een (volledig verzamelde, non-trickle) SDP. */
export function parseSdp(sdp: string, kind: SdpKind): CompactSdp {
  const line = (k: string) => new RegExp(`^a=${k}:(.+)$`, 'm').exec(sdp)?.[1].trim() ?? '';
  const fp = /^a=fingerprint:sha-256 (.+)$/m.exec(sdp)?.[1].trim();
  if (!fp) throw new Error('Geen sha-256 fingerprint in SDP');
  const candidates: CompactCandidate[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 (udp|tcp) \d+ (\S+) (\d+) typ host(.*)$/gim)) {
    const proto = m[1].toLowerCase() as 'udp' | 'tcp';
    if (proto === 'tcp' && !/tcptype passive/.test(m[4])) continue; // alleen passive tcp is bruikbaar
    const c = { proto, ip: m[2], port: +m[3] };
    if (!candidates.some(x => x.proto === c.proto && x.ip === c.ip && x.port === c.port)) candidates.push(c);
  }
  return { kind, ufrag: line('ice-ufrag'), pwd: line('ice-pwd'), fingerprint: fp, candidates };
}

export function encodeCompact(c: CompactSdp): string {
  const fp = b64url(Uint8Array.from(c.fingerprint.split(':').map(h => parseInt(h, 16))));
  const cands = c.candidates.map(x => `${x.proto[0]}${x.ip}:${x.port}`).join(';');
  return ['S1', c.kind[0], c.ufrag, c.pwd, fp, cands].join('|');
}

export function decodeCompact(s: string): CompactSdp {
  const parts = s.trim().split('|');
  if (parts[0] !== 'S1' || parts.length !== 6) throw new Error('Onbekende of beschadigde koppelcode');
  const [, k, ufrag, pwd, fp, cands] = parts;
  const fingerprint = [...unb64url(fp)].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  const candidates = cands ? cands.split(';').map(x => {
    const proto = x[0] === 't' ? 'tcp' : 'udp';
    const i = x.lastIndexOf(':');
    return { proto, ip: x.slice(1, i), port: +x.slice(i + 1) } as CompactCandidate;
  }) : [];
  return { kind: k === 'o' ? 'offer' : 'answer', ufrag, pwd, fingerprint, candidates };
}

/** Bouwt een volledige SDP op uit de compacte vorm. */
export function buildSdp(c: CompactSdp): string {
  const ipv = (ip: string) => (ip.includes(':') && !ip.endsWith('.local') ? 'IP6' : 'IP4');
  const cand = c.candidates.map((x, i) => {
    const prio = (x.proto === 'udp' ? 2122260223 : 1518280447) - i * 256;
    const tcp = x.proto === 'tcp' ? ' tcptype passive' : '';
    return `a=candidate:${1000 + i} 1 ${x.proto} ${prio} ${x.ip} ${x.port} typ host${tcp} generation 0`;
  });
  const first = c.candidates[0];
  return [
    'v=0',
    `o=- ${Date.now()} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    `m=application ${first?.port ?? 9} UDP/DTLS/SCTP webrtc-datachannel`,
    `c=IN ${first ? ipv(first.ip) : 'IP4'} ${first && !first.ip.endsWith('.local') ? first.ip : '0.0.0.0'}`,
    ...cand,
    `a=ice-ufrag:${c.ufrag}`,
    `a=ice-pwd:${c.pwd}`,
    `a=fingerprint:sha-256 ${c.fingerprint}`,
    `a=setup:${c.kind === 'offer' ? 'actpass' : 'active'}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n');
}

/** Voor elk mDNS-adres (xxx.local) een extra candidate met een vast IP toevoegen,
 *  bijv. de hotspot van Windows (192.168.137.1). Het origineel blijft staan. */
export function overrideMdns(c: CompactSdp, ip: string): CompactSdp {
  const out: CompactCandidate[] = [...c.candidates];
  for (const x of c.candidates) {
    if (!x.ip.endsWith('.local')) continue;
    const y = { ...x, ip };
    if (!out.some(z => z.proto === y.proto && z.ip === y.ip && z.port === y.port)) out.unshift(y);
  }
  return { ...c, candidates: out };
}
