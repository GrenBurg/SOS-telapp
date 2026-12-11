// WebRTC zonder server: non-trickle ICE (alle candidates in één keer), signalering via QR.
import { buildSdp, parseSdp, type CompactSdp } from './compactSdp';

export const RTC_CONFIG: RTCConfiguration = { iceServers: [] }; // geen STUN/TURN: alleen het lokale netwerk

/** Wacht tot alle ICE-candidates verzameld zijn: "complete", of 700 ms stilte na de eerste
 *  candidate (zonder STUN komt er daarna niets meer), met een harde time-out. */
export function gatherComplete(pc: RTCPeerConnection, timeoutMs = 4000, quietMs = 700): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      pc.removeEventListener('icecandidate', onCand);
      clearTimeout(hard); clearTimeout(quiet); resolve();
    };
    const check = () => { if (pc.iceGatheringState === 'complete') done(); };
    const onCand = (e: RTCPeerConnectionIceEvent) => {
      if (!e.candidate) return done();
      clearTimeout(quiet); quiet = setTimeout(done, quietMs);
    };
    const hard = setTimeout(done, timeoutMs);
    pc.addEventListener('icegatheringstatechange', check);
    pc.addEventListener('icecandidate', onCand);
  });
}

/** Laptop: maakt de verbinding en het (compacte) offer. */
export async function createOffer(label = 'tel') {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const dc = pc.createDataChannel(label, { ordered: true });
  await pc.setLocalDescription(await pc.createOffer());
  const t0 = performance.now();
  await gatherComplete(pc);
  return { pc, dc, offer: parseSdp(pc.localDescription!.sdp, 'offer'), gatherMs: Math.round(performance.now() - t0) };
}

/** Telefoon: neemt het offer aan en maakt het (compacte) answer. */
export async function acceptOffer(offer: CompactSdp) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const dc = new Promise<RTCDataChannel>(resolve => { pc.ondatachannel = e => resolve(e.channel); });
  await pc.setRemoteDescription({ type: 'offer', sdp: buildSdp(offer) });
  await pc.setLocalDescription(await pc.createAnswer());
  await gatherComplete(pc);
  return { pc, dc, answer: parseSdp(pc.localDescription!.sdp, 'answer') };
}

/** Laptop: verwerkt het answer van de telefoon. */
export async function applyAnswer(pc: RTCPeerConnection, answer: CompactSdp) {
  await pc.setRemoteDescription({ type: 'answer', sdp: buildSdp(answer) });
}

/** Het gekozen candidate-paar (voor diagnose). */
export async function selectedPair(pc: RTCPeerConnection): Promise<string> {
  const stats = await pc.getStats();
  let pairId = '';
  stats.forEach(s => { if (s.type === 'transport' && s.selectedCandidatePairId) pairId = s.selectedCandidatePairId; });
  let pair: any;
  stats.forEach(s => { if ((pairId && s.id === pairId) || (!pairId && s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded')) pair = s; });
  if (!pair) return '(nog geen paar)';
  const l: any = stats.get(pair.localCandidateId), r: any = stats.get(pair.remoteCandidateId);
  const fmt = (c: any) => c ? `${c.address ?? c.ip}:${c.port} ${c.protocol} ${c.candidateType}` : '?';
  return `lokaal ${fmt(l)} ⇄ remote ${fmt(r)}`;
}
