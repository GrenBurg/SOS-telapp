// Koppeltest: WebRTC DataChannel tussen laptop en telefoon, signalering via QR heen en terug.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { renderSVG } from 'uqr';
import { decodeCompact, encodeCompact, overrideMdns, type CompactSdp } from '../link/compactSdp';
import { acceptOffer, applyAnswer, createOffer, selectedPair } from '../link/rtc';
import { scanLoop, startCamera, stopCamera } from '../scan/scanner';
import './test.css';

type Role = 'laptop' | 'telefoon';
type Log = (s: string) => void;

function Qr({ text }: { text: string }) {
  return <div class="qr" dangerouslySetInnerHTML={{ __html: renderSVG(text, { ecc: 'L', border: 2 }) }} />;
}

/** Camera die één QR-code scant. */
function QrScanner({ facing, onCode, log }: { facing: 'user' | 'environment'; onCode(t: string): void; log: Log }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | null = null; let loop: { stop(): void } | null = null; let alive = true;
    (async () => {
      try {
        stream = await startCamera(video.current!, facing);
        if (!alive) return stopCamera(stream);
        loop = await scanLoop(video.current!, ['qr_code'], r => {
          if (!r.text.startsWith('S1|')) return false;
          log(`QR gelezen (${r.engine}), ${r.text.length} tekens`);
          onCode(r.text); return true;
        });
        log(`Camera aan, herkenning: ${(loop as any).engine === 'native' ? 'BarcodeDetector (ingebouwd)' : 'zxing-wasm (lokaal)'}`);
      } catch (e) { log(`Camera-fout: ${(e as Error).message}`); }
    })();
    return () => { alive = false; loop?.stop(); stopCamera(stream); };
  }, []);
  return <video ref={video} class="cam" muted playsInline />;
}

function PasteBox({ onCode }: { onCode(t: string): void }) {
  const [v, setV] = useState('');
  return (
    <div class="paste">
      <input placeholder="…of plak hier de code (S1|…)" value={v} onInput={e => setV((e.target as HTMLInputElement).value)} />
      <button onClick={() => v.trim() && onCode(v.trim())}>Gebruik code</button>
    </div>
  );
}

function CodeOut({ code }: { code: string }) {
  return (
    <>
      <Qr text={code} />
      <div class="code"><code>{code}</code> <button onClick={() => navigator.clipboard?.writeText(code)}>Kopieer</button></div>
      <p class="muted">{code.length} tekens</p>
    </>
  );
}

function Connected({ pc, dc, log }: { pc: RTCPeerConnection; dc: RTCDataChannel; log: Log }) {
  const [rtt, setRtt] = useState<number | null>(null);
  const [pair, setPair] = useState('');
  const [state, setState] = useState(pc.connectionState);
  const [recv, setRecv] = useState(0);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const m = JSON.parse(e.data);
      if (m.t === 'ping') dc.send(JSON.stringify({ t: 'pong', ts: m.ts }));
      else if (m.t === 'pong') setRtt(Math.round(performance.now() - m.ts));
      else if (m.t === 'msg') { setRecv(n => n + 1); if (m.n === undefined) log(`Ontvangen: ${m.text}`); }
      else if (m.t === 'bulk-done') log(`Bulk ontvangen bij de ander: ${m.count} berichten in ${m.ms} ms`);
    };
    let bulk = { count: 0, start: 0 };
    const onBulk = (e: MessageEvent) => {
      const m = JSON.parse(e.data);
      if (m.t === 'msg' && m.n !== undefined) {
        if (m.n === 0) bulk = { count: 0, start: performance.now() };
        bulk.count++;
        if (m.n === m.total - 1) dc.send(JSON.stringify({ t: 'bulk-done', count: bulk.count, ms: Math.round(performance.now() - bulk.start) }));
      }
    };
    dc.addEventListener('message', onMsg); dc.addEventListener('message', onBulk);
    const ping = setInterval(() => { if (dc.readyState === 'open') dc.send(JSON.stringify({ t: 'ping', ts: performance.now() })); }, 1000);
    const st = () => { setState(pc.connectionState); log(`Verbinding: ${pc.connectionState}`); };
    pc.addEventListener('connectionstatechange', st);
    setState(pc.connectionState); // kan al veranderd zijn vóór dit paneel verscheen
    selectedPair(pc).then(p => { setPair(p); log(`Gekozen paar: ${p}`); });
    return () => { clearInterval(ping); dc.removeEventListener('message', onMsg); dc.removeEventListener('message', onBulk); pc.removeEventListener('connectionstatechange', st); };
  }, []);
  return (
    <div class={`connected ${state}`}>
      <h2>{state === 'connected' || (state === 'connecting' && dc.readyState === 'open') ? '✅ Verbonden' : `⚠ ${state}`}</h2>
      <p>RTT: <b>{rtt ?? '…'} ms</b> · ontvangen berichten: {recv}</p>
      <p class="muted small">{pair}</p>
      <div class="row">
        <button class="big" onClick={() => { dc.send(JSON.stringify({ t: 'msg', text: `Hallo van ${new Date().toLocaleTimeString()}` })); log('Testbericht verstuurd'); }}>Stuur testbericht</button>
        <button class="big" onClick={() => { const total = 500; for (let n = 0; n < total; n++) dc.send(JSON.stringify({ t: 'msg', n, total, pad: 'x'.repeat(200) })); log(`${total} berichten verstuurd`); }}>Stuur 500 berichten</button>
      </div>
    </div>
  );
}

function Laptop({ log }: { log: Log }) {
  const [hotspot, setHotspot] = useState(true);
  const [ip, setIp] = useState('192.168.137.1');
  const [offer, setOffer] = useState<{ pc: RTCPeerConnection; dc: RTCDataChannel; offer: CompactSdp } | null>(null);
  const [scan, setScan] = useState(false);
  const [open, setOpen] = useState<RTCDataChannel | null>(null);

  const start = async () => {
    offer?.pc.close(); setOpen(null);
    const o = await createOffer();
    log(`Offer klaar na ${o.gatherMs} ms. Candidates: ${o.offer.candidates.map(c => `${c.proto} ${c.ip}:${c.port}`).join(', ') || '(geen!)'}`);
    o.pc.addEventListener('iceconnectionstatechange', () => log(`ICE: ${o.pc.iceConnectionState}`));
    o.dc.onopen = () => { log('DataChannel open'); setOpen(o.dc); setScan(false); };
    o.dc.onclose = () => log('DataChannel dicht');
    setOffer(o);
  };
  const code = offer ? encodeCompact(hotspot ? overrideMdns(offer.offer, ip) : offer.offer) : '';
  const onAnswer = async (t: string) => {
    try {
      const a = decodeCompact(t);
      if (a.kind !== 'answer') throw new Error('Dit is geen answer-code');
      log(`Answer ontvangen. Candidates telefoon: ${a.candidates.map(c => `${c.proto} ${c.ip}:${c.port}`).join(', ') || '(geen!)'}`);
      await applyAnswer(offer!.pc, a);
    } catch (e) { log(`Fout: ${(e as Error).message}`); }
  };

  if (offer && open) return <Connected pc={offer.pc} dc={open} log={log} />;
  return (
    <div>
      <ol class="steps">
        <li>
          <b>Maak de koppelcode.</b>{' '}
          <label class="small"><input type="checkbox" checked={hotspot} onChange={() => setHotspot(!hotspot)} /> hotspot-IP toevoegen voor .local-adressen</label>{' '}
          <input class="ip" value={ip} onInput={e => setIp((e.target as HTMLInputElement).value)} disabled={!hotspot} />{' '}
          <button class="big" onClick={start}>{offer ? 'Opnieuw' : 'Start'}</button>
          {offer && <CodeOut code={code} />}
        </li>
        {offer && (
          <li>
            <b>Scan de QR op de telefoon</b> met de webcam:{' '}
            <button class="big" onClick={() => setScan(!scan)}>{scan ? 'Webcam uit' : 'Webcam aan'}</button>
            {scan && <QrScanner facing="user" onCode={t => { setScan(false); onAnswer(t); }} log={log} />}
            <PasteBox onCode={onAnswer} />
          </li>
        )}
      </ol>
    </div>
  );
}

function Telefoon({ log }: { log: Log }) {
  const [scan, setScan] = useState(false);
  const [answer, setAnswer] = useState<string>('');
  const [conn, setConn] = useState<{ pc: RTCPeerConnection; dc: RTCDataChannel } | null>(null);
  const onOffer = async (t: string) => {
    try {
      const o = decodeCompact(t);
      if (o.kind !== 'offer') throw new Error('Dit is geen offer-code');
      log(`Offer ontvangen. Candidates laptop: ${o.candidates.map(c => `${c.proto} ${c.ip}:${c.port}`).join(', ') || '(geen!)'}`);
      const a = await acceptOffer(o);
      a.pc.addEventListener('iceconnectionstatechange', () => log(`ICE: ${a.pc.iceConnectionState}`));
      log(`Answer klaar. Eigen candidates: ${a.answer.candidates.map(c => `${c.proto} ${c.ip}:${c.port}`).join(', ') || '(geen!)'}`);
      setAnswer(encodeCompact(a.answer));
      a.dc.then(dc => {
        const ready = () => { log('DataChannel open'); setConn({ pc: a.pc, dc }); };
        if (dc.readyState === 'open') ready(); else dc.onopen = ready;
        dc.onclose = () => log('DataChannel dicht');
      });
    } catch (e) { log(`Fout: ${(e as Error).message}`); }
  };
  if (conn) return <Connected pc={conn.pc} dc={conn.dc} log={log} />;
  return (
    <ol class="steps">
      <li>
        <b>Scan de QR op de laptop.</b>{' '}
        <button class="big" onClick={() => setScan(!scan)}>{scan ? 'Camera uit' : 'Camera aan'}</button>
        {scan && <QrScanner facing="environment" onCode={t => { setScan(false); onOffer(t); }} log={log} />}
        <PasteBox onCode={onOffer} />
      </li>
      {answer && <li><b>Laat de laptop deze QR scannen.</b><CodeOut code={answer} /></li>}
    </ol>
  );
}

function App() {
  const [role, setRole] = useState<Role | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const log: Log = s => setLines(l => [...l, `${new Date().toLocaleTimeString()}  ${s}`]);
  useEffect(() => {
    log(`Browser: ${navigator.userAgent}`);
    log(`BarcodeDetector: ${typeof (globalThis as any).BarcodeDetector !== 'undefined' ? 'aanwezig' : 'niet aanwezig (zxing-wasm wordt gebruikt)'}`);
  }, []);
  return (
    <div class="wrap">
      <h1>Koppeltest laptop ↔ telefoon</h1>
      <p class="muted">Beide apparaten op de hotspot van de laptop. Geen internet nodig. Kies op elk apparaat zijn rol.</p>
      {!role ? (
        <div class="row">
          <button class="big" onClick={() => setRole('laptop')}>💻 Ik ben de laptop</button>
          <button class="big" onClick={() => setRole('telefoon')}>📱 Ik ben de telefoon</button>
        </div>
      ) : role === 'laptop' ? <Laptop log={log} /> : <Telefoon log={log} />}
      <h3>Logboek <button onClick={() => navigator.clipboard?.writeText(lines.join('\n'))}>Kopieer logboek</button></h3>
      <pre class="log">{lines.join('\n')}</pre>
    </div>
  );
}

render(<App />, document.getElementById('app')!);
