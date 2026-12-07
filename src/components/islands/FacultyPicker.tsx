// "Fakulteta ali šola" as a wall of die-cut stickers in a radio group; "Drugo" opens a text field. Picking a
// sticker pops it and flies a copy onto the member card, where the card's own sticker lands.
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { FACULTIES, OTHER_ID, type Faculty } from './faculties';

interface Props {
  value: string | null;
  other: string;
  onChange: (id: string) => void;
  onOther: (text: string) => void;
  /** The card's sticker slot, where a picked sticker lands. */
  target: () => HTMLElement | null;
}

const TILTS = [-5, 3, -2, 6, -4, 2, -6, 4, -1, 5, -3, 1];
const tiltOf = (i: number) => TILTS[i % TILTS.length];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function FacultyPicker({ value, other, onChange, onOther, target }: Props) {
  const id = useId();
  const [hint, setHint] = useState<Faculty | null>(null);
  const wallRef = useRef<HTMLDivElement>(null);

  const visibleIds = [...FACULTIES.map((f) => f.id), OTHER_ID];
  const picked = FACULTIES.find((f) => f.id === value) ?? null;
  // Roving tab stop: the checked sticker, else the first one.
  const tabStop = value ?? visibleIds[0];
  const caption = hint ?? picked;

  const radio = (optionId: string) => wallRef.current?.querySelector<HTMLElement>(`[data-option="${optionId}"]`) ?? null;

  const pick = (optionId: string, fly: boolean) => {
    const from = radio(optionId);
    const changed = optionId !== value;
    onChange(optionId);
    if (optionId === OTHER_ID) return;
    if (!from || !changed || reduced()) return;
    // React has rendered the card's new sticker by the next frame.
    requestAnimationFrame(() => {
      const to = target();
      if (fly && to) flySticker(from, to);
      else popSticker(from);
    });
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = (event.target as HTMLElement).closest<HTMLElement>('[data-option]')?.dataset.option;
    if (!current) return;
    const at = visibleIds.indexOf(current);
    const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let next: string | undefined;
    if (event.key in step) next = visibleIds[(at + step[event.key] + visibleIds.length) % visibleIds.length];
    else if (event.key === 'Home') next = visibleIds[0];
    else if (event.key === 'End') next = visibleIds.at(-1);
    else if (event.key === 'Enter') {
      event.preventDefault();
      pick(current, true);
      return;
    }
    if (!next) return;
    event.preventDefault();
    // Radio groups select on arrow keys; the flight is kept for a deliberate pick.
    radio(next)?.focus();
    if (next !== OTHER_ID) pick(next, false);
  };

  return (
    <div className="fp">
      <span className="fp-label" id={`${id}-label`}>
        Fakulteta ali šola
      </span>

      <div
        ref={wallRef}
        id={`${id}-wall`}
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        className="fp-wall"
        onKeyDown={onKey}
        onPointerLeave={() => setHint(null)}
      >
        {FACULTIES.map((f, i) => {
          const checked = value === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={tabStop === f.id ? 0 : -1}
              data-option={f.id}
              data-tone={f.tone}
              className="fp-sticker"
              style={{ '--tilt': `${tiltOf(i)}deg` } as React.CSSProperties}
              onClick={() => pick(f.id, true)}
              onPointerEnter={() => setHint(f)}
              onFocus={() => setHint(f)}
              onBlur={() => setHint(null)}
            >
              <span className="fp-short">{f.short}</span>
              {f.short !== f.full && <span className="fp-full">{f.full}</span>}
              {checked && <span className="fp-check" aria-hidden="true">✓</span>}
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={value === OTHER_ID}
          tabIndex={tabStop === OTHER_ID ? 0 : -1}
          data-option={OTHER_ID}
          className="fp-sticker fp-sticker--other"
          style={{ '--tilt': '-2deg' } as React.CSSProperties}
          onClick={() => pick(OTHER_ID, false)}
          onPointerEnter={() => setHint(null)}
        >
          <span className="fp-short">+ Drugo</span>
          {value === OTHER_ID && <span className="fp-check" aria-hidden="true">✓</span>}
        </button>
      </div>

      <p className="fp-caption" aria-hidden="true">
        {caption && caption.short !== caption.full ? (
          <>
            <strong>{caption.short}</strong> {caption.full}
          </>
        ) : caption ? (
          <strong>{caption.full}</strong>
        ) : value === OTHER_ID ? (
          'Vpiši ime svoje šole ali fakultete.'
        ) : (
          'Tapni svojo nalepko. Ne najdeš je? Izberi Drugo.'
        )}
      </p>

      {value === OTHER_ID && (
        <label className="fp-other" htmlFor={`${id}-other`}>
          <span>Tvoja šola ali fakulteta</span>
          <input
            // Mounts only when "Drugo" is picked, so focus follows the choice.
            autoFocus
            id={`${id}-other`}
            value={other}
            maxLength={60}
            placeholder="Npr. II. gimnazija Maribor"
            onChange={(e) => onOther(e.target.value)}
          />
        </label>
      )}
    </div>
  );
}

/** A quick pop in place, for keyboard picks. */
function popSticker(el: HTMLElement) {
  el.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(.3,1.6,.5,1)' });
}

/**
 * The picked sticker pops, then a copy arcs onto the card and the card's sticker is slapped on
 * where it lands. The copy lives in page coordinates, so when the landing spot is off screen the
 * page can scroll to it during the flight.
 */
function flySticker(from: HTMLElement, to: HTMLElement) {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const margin = 120; // clear of the fixed header and the phone tab bar
  const below = b.bottom - (innerHeight - margin);
  const above = b.top - margin;
  if (below > 0 || above < 0) window.scrollBy({ top: below > 0 ? below : above, behavior: 'smooth' });
  const ghost = from.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('role');
  ghost.removeAttribute('aria-checked');
  ghost.removeAttribute('data-option');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  ghost.querySelector('.fp-check')?.remove();
  ghost.classList.add('fp-ghost');
  Object.assign(ghost.style, {
    left: `${a.left + scrollX}px`,
    top: `${a.top + scrollY}px`,
    width: `${a.width}px`,
    height: `${a.height}px`,
  });
  document.body.append(ghost);

  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const end = Math.max(0.4, Math.min(1.1, b.height / a.height));
  const lift = Math.min(180, 70 + Math.abs(dy) * 0.25);
  const tilt = parseFloat(getComputedStyle(from).getPropertyValue('--tilt')) || 0;

  to.style.visibility = 'hidden';
  const flight = ghost.animate(
    [
      { transform: `translate(0, 0) rotate(${tilt}deg) scale(1)` },
      { transform: `translate(0, -10px) rotate(${tilt - 8}deg) scale(1.3)`, offset: 0.18 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) rotate(${tilt + 14}deg) scale(1.15)`, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) rotate(-4deg) scale(${end})` },
    ],
    { duration: 720, easing: 'cubic-bezier(.45,0,.25,1)' },
  );
  const land = () => {
    ghost.remove();
    to.style.visibility = '';
    to.animate([{ scale: 1.7 }, { scale: 0.88, offset: 0.55 }, { scale: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    to.closest('.mcg-face')?.animate([{ scale: 1 }, { scale: 1.035 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
  };
  flight.onfinish = land;
  flight.oncancel = land;
}
