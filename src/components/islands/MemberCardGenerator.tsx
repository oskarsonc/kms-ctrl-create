// Member card generator (home item 8 and /clanstvo): name and faculty in, a tilting holographic
// KMŠ card out. The faculty is a sticker picked from a wall (FacultyPicker) and slapped on the card. The pointer (or the phone's tilt) moves the card and its shine; "Shrani za story"
// draws a 1080x1920 PNG. The member number comes from the name, so the same name gives the same card.
import { useEffect, useId, useRef, useState } from 'react';
import FacultyPicker from './FacultyPicker';
import { FACULTIES, OTHER_ID } from './faculties';
import './member-card.css';

/** Four digits from the name (FNV-1a), never below 0754, the next member after the 753 we have. */
export function memberNumber(name: string): string {
  const key = name.trim().toLocaleLowerCase('sl').replace(/\s+/g, ' ');
  if (!key) return '0754';
  let h = 0x811c9dc5;
  for (const ch of key) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return String(754 + (h % 9246)).padStart(4, '0');
}

interface Props {
  /** School year shown on the card, such as "2026/27". Passed in so server and browser agree. */
  season: string;
}

export default function MemberCardGenerator({ season }: Props) {
  const id = useId();
  const [name, setName] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [tiltAsk, setTiltAsk] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const number = memberNumber(name);
  const shownName = name.trim() || 'Tvoje ime';
  const faculty = FACULTIES.find((f) => f.id === choice);
  // The sticker carries the short name; the line beside it spells it out when that adds anything.
  const badge = faculty ? { text: faculty.short, tone: faculty.tone } : undefined;
  const shownSchool = faculty
    ? faculty.short === faculty.full
      ? ''
      : faculty.full
    : (choice === OTHER_ID && other.trim()) || (choice === OTHER_ID ? 'Tvoja šola' : 'Tvoja fakulteta');

  // Tilt: the pointer or the device orientation sets a target; a spring follows it each frame.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0, vx: 0, vy: 0 };
    let frame = 0;
    let active = false;
    let orient = false;
    let idle = 0;

    const step = () => {
      // An idle card sways a little so the shine is visible before anyone touches it.
      idle += 0.016;
      const tx = active ? target.x : Math.sin(idle * 0.9) * 6;
      const ty = active ? target.y : Math.cos(idle * 0.7) * 8;
      // The phone's tilt gets a stiffer spring: the card should follow the hand, not trail it.
      const k = orient ? 0.22 : 0.08;
      const damp = orient ? 0.7 : 0.8;
      cur.vx = (cur.vx + (tx - cur.x) * k) * damp;
      cur.vy = (cur.vy + (ty - cur.y) * k) * damp;
      cur.x += cur.vx;
      cur.y += cur.vy;
      card.style.setProperty('--rx', `${cur.x.toFixed(2)}deg`);
      card.style.setProperty('--ry', `${cur.y.toFixed(2)}deg`);
      card.style.setProperty('--mx', `${(50 + cur.y * 2.6).toFixed(1)}%`);
      card.style.setProperty('--my', `${(50 - cur.x * 2.6).toFixed(1)}%`);
      frame = requestAnimationFrame(step);
    };

    let visible = false;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible) frame = requestAnimationFrame(step);
    });
    io.observe(card);

    const onMove = (event: PointerEvent) => {
      if (orient) return;
      const r = card.getBoundingClientRect();
      const px = (event.clientX - r.left) / r.width - 0.5;
      const py = (event.clientY - r.top) / r.height - 0.5;
      target.x = -py * 22;
      target.y = px * 26;
      active = true;
    };
    const onLeave = () => {
      if (orient) return;
      active = false;
      target.x = target.y = 0;
    };
    // The tilt counts from the way the phone is held: the first reading is "flat", and that rest
    // pose slowly follows the hand, so a small turn of the wrist always shows.
    let rest: { beta: number; gamma: number } | null = null;
    const onOrient = (event: DeviceOrientationEvent) => {
      if (event.beta == null || event.gamma == null) return;
      if (!orient) {
        orient = true;
        setTiltAsk(false);
      }
      rest ??= { beta: event.beta, gamma: event.gamma };
      rest.beta += (event.beta - rest.beta) * 0.006;
      rest.gamma += (event.gamma - rest.gamma) * 0.006;
      target.x = Math.max(-20, Math.min(20, (event.beta - rest.beta) * 1.6));
      target.y = Math.max(-24, Math.min(24, (event.gamma - rest.gamma) * 1.8));
      active = true;
    };

    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerleave', onLeave);
    const coarse = matchMedia('(pointer: coarse)').matches;
    if (coarse && 'DeviceOrientationEvent' in window) {
      // Some browsers send readings without asking; iOS (and now Chrome) want a tap first. Listen
      // right away, and offer the button until a reading arrives.
      window.addEventListener('deviceorientation', onOrient);
      const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof DOE.requestPermission === 'function') setTiltAsk(true);
    }

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, []);

  // Asked from a tap (the button or the card itself): permission needs a user gesture.
  const askTilt = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (!tiltAsk || typeof DOE?.requestPermission !== 'function') return;
    try {
      if ((await DOE.requestPermission()) !== 'granted') setTiltAsk(false);
    } catch {
      setTiltAsk(false);
    }
  };

  const saveStory = async () => {
    setBusy(true);
    setStatus('Pripravljam sliko …');
    try {
      const { renderStory } = await import('./story');
      const blob = await renderStory({ name: shownName, school: shownSchool, badge, number, season });
      const file = new File([blob], `kms-izkaznica-${number}.png`, { type: 'image/png' });
      const canShare = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] });
      if (canShare) {
        try {
          await navigator.share({ files: [file], title: 'Moja KMŠ izkaznica' });
          setStatus('Deljeno. Se vidimo v Pisarni!');
        } catch {
          setStatus('');
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setStatus('Slika je shranjena. Objavi jo v story in označi @klubmariborskihstudentov.');
      }
    } catch {
      setStatus('Slike ni bilo mogoče narediti. Poskusi znova.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mcg">
      <div className="mcg-stage">
        <div className="mcg-card" ref={cardRef} data-number={number} onClick={askTilt}>
          <div className="mcg-face">
            <span className="mcg-glow mcg-glow--red" aria-hidden="true" />
            <span className="mcg-glow mcg-glow--blue" aria-hidden="true" />
            <div className="mcg-top">
              <img src="/brand/kms-logo-outline.svg" alt="KMŠ" width="96" height="51" className="mcg-logo" />
              <span className="mcg-kind">Članska izkaznica</span>
            </div>
            <div className="mcg-who">
              <p className="mcg-name">{shownName}</p>
              <p className="mcg-school">
                {badge && (
                  <span ref={badgeRef} key={badge.text} className="mcg-badge" data-tone={badge.tone}>
                    {badge.text}
                  </span>
                )}
                {shownSchool && <span className="mcg-school-text">{shownSchool}</span>}
              </p>
            </div>
            <div className="mcg-bottom">
              <span>
                Št. <strong>{number}</strong>
              </span>
              <span>{season}</span>
            </div>
            <span className="mcg-holo" aria-hidden="true" />
            <span className="mcg-shine" aria-hidden="true" />
          </div>
        </div>
        {tiltAsk && (
          <button type="button" className="mcg-tilt" onClick={askTilt}>
            Nagni telefon
          </button>
        )}
      </div>

      <form className="mcg-form" onSubmit={(e) => (e.preventDefault(), saveStory())}>
        <label htmlFor={`${id}-name`}>
          <span>Ime in priimek</span>
          <input
            id={`${id}-name`}
            value={name}
            maxLength={28}
            autoComplete="name"
            placeholder="Npr. Ana Novak"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <FacultyPicker value={choice} other={other} onChange={setChoice} onOther={setOther} target={() => badgeRef.current} />
        <div className="mcg-actions">
          <button type="submit" className="mcg-save" disabled={busy}>
            {busy ? 'Pripravljam …' : 'Shrani za story'}
          </button>
        </div>
        <p className="mcg-status" role="status" aria-live="polite">
          {status}
        </p>
        <p className="mcg-note">Izkaznica je za zabavo. Pravo članstvo urediš s prijavnico.</p>
      </form>
    </div>
  );
}
