/**
 * The glass look of the intercom card (`style: glass`).
 *
 * The call, the ring and the history work as in the default look; this file
 * holds what only the glass look needs: its styles, its words and the small
 * helpers that turn the history into days and outcomes. The card reads the
 * colours of a glass theme when one sets them (--glass-text, --glass-chip…)
 * and falls back on Home Assistant's own.
 *
 * At rest the glass look shows no picture at all, not even a still: a still
 * of the entrance would keep the panel busy. A round button opens the view.
 */

const TEXT = {
  en: {
    live: 'Live',
    calls: 'Calls',
    watch: 'Watch the entrance',
    nobody: 'Nobody at the door · tap to watch',
    on_air: 'Live',
    in_call: 'In call',
    calling_home: 'Calling the house',
    connecting: 'Connecting…',
    talk: 'Talk',
    mic: 'Microphone',
    open: 'Open',
    close: 'Close',
    answer: 'Answer',
    reject: 'Reject',
    hang_up: 'Hang up',
    missed: 'Missed',
    answered: 'Answered',
    rejected: 'Rejected',
    today: 'Today',
    yesterday: 'Yesterday',
    missed_n: (n) => (n === 1 ? '1 missed' : `${n} missed`),
    last: 'Last',
    no_calls: 'No calls yet',
    ringing: 'Ringing',
    more: 'More calls',
    loading: 'Loading…',
    no_entry: 'History not available for this intercom',
    previous: 'Previous',
    next: 'Next',
    tap_for_sound: 'Tap the video to hear the sound.',
  },
  it: {
    live: 'Diretta',
    calls: 'Chiamate',
    watch: "Guarda l'esterno",
    nobody: 'Nessuno alla porta · tocca per guardare',
    on_air: 'In diretta',
    in_call: 'In chiamata',
    calling_home: 'Chiamata a casa',
    connecting: 'Connessione…',
    talk: 'Parla',
    mic: 'Microfono',
    open: 'Apri',
    close: 'Chiudi',
    answer: 'Rispondi',
    reject: 'Rifiuta',
    hang_up: 'Chiudi',
    missed: 'Persa',
    answered: 'Risposta',
    rejected: 'Rifiutata',
    today: 'Oggi',
    yesterday: 'Ieri',
    missed_n: (n) => (n === 1 ? '1 persa' : `${n} perse`),
    last: 'Ultima',
    no_calls: 'Nessuna chiamata',
    ringing: 'Suona',
    more: 'Altre chiamate',
    loading: 'Carico…',
    no_entry: 'Cronologia non disponibile per questo citofono',
    previous: 'Precedente',
    next: 'Successiva',
    tap_for_sound: 'Tocca il video per sentire l’audio.',
  },
};

export function glassText(key, lang) {
  const l = (lang || 'en').split('-')[0];
  return TEXT[l]?.[key] ?? TEXT.en[key] ?? key;
}

/** What a call record ended as, in the three words the list shows. */
export const OUTCOME = {
  incoming_call: 'missed',
  missed_call: 'missed',
  accepted_call: 'answered',
  answered_elsewhere: 'answered',
  rejected: 'rejected',
  terminated: 'rejected',
};

export const OUTCOME_ICON = {
  missed: 'mdi:phone-missed',
  answered: 'mdi:phone-in-talk',
  rejected: 'mdi:phone-hangup',
};

/** «2026-11-25 17:42:05 — Esterno (missed_call)» → its parts. */
export function parseCallTitle(title, fallbackModule = '') {
  const m = String(title || '').match(/^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2}) — (.+?) \((\w+)\)$/);
  if (!m) return null;
  const type = m[6];
  return {
    date: m[1],
    time: `${m[2]}:${m[3]}`,
    module: m[5] || fallbackModule,
    type,
    outcome: OUTCOME[type] || 'missed',
    // the integration writes the local time of the house
    at: new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}`),
  };
}

function dayKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Oggi, Ieri, the weekday within a week, then the date. */
export function dayLabel(date, lang, now = new Date()) {
  if (date === dayKey(now)) return glassText('today', lang);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (date === dayKey(y)) return glassText('yesterday', lang);
  const d = new Date(`${date}T12:00:00`);
  const days = (now - d) / 86400000;
  const label =
    days < 7
      ? d.toLocaleDateString(lang, { weekday: 'long' })
      : d.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Today's calls, today's missed ones and the time of the last call. */
export function summarize(calls, now = new Date()) {
  const today = dayKey(now);
  const todays = calls.filter((c) => c.date === today);
  return {
    todays,
    today: todays.length,
    missedToday: todays.filter((c) => c.outcome === 'missed').length,
    last: calls[0] || null,
  };
}

export const GLASS_STYLES = `
  :host {
    --g-text: var(--glass-text, var(--primary-text-color, #16181d));
    --g-text-2: var(--glass-text-2, var(--secondary-text-color, rgba(22,24,29,.58)));
    --g-chip: var(--glass-chip, rgba(127,127,140,.16));
    --g-solid: var(--glass-menu, var(--card-background-color, #fff));
    --g-green: #2f9e5f;
    --g-red: #e5484d;
    --g-orange: #d9772f;
  }
  ha-card.glass {
    color: var(--g-text);
    font-family: inherit;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    border-radius: var(--ha-card-border-radius, 20px);
  }
  ha-card.glass.ringing { border: 1px solid color-mix(in srgb, var(--g-orange) 55%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--g-orange) 22%, transparent); }
  .glass .warning-banner { margin: 0; }
  .glass .tab-bar { border: 0; background: var(--g-chip); border-radius: 14px; padding: 3px; gap: 3px; }
  .glass .tab-bar .tab { border: 0; border-radius: 11px; padding: 8px 0; color: var(--g-text); }
  .glass .tab-bar .tab.active { background: var(--g-solid); color: var(--g-text); box-shadow: 0 1px 4px rgba(0,0,0,.12); }
  .glass .tab-bar .tab.ring { color: var(--g-orange); }
  .glass .tab-bar .tab.live { color: var(--g-red); }

  .g-tabs { display: flex; background: var(--g-chip); border-radius: 14px; padding: 3px; gap: 3px; }
  .g-tab {
    flex: 1; height: 34px; border: 0; border-radius: 11px; background: none; color: var(--g-text);
    font: 600 14px/1 inherit; font-family: inherit; display: flex; align-items: center; justify-content: center;
    gap: 6px; cursor: pointer; padding: 0;
  }
  .g-tab ha-icon { --mdc-icon-size: 19px; }
  .g-tab[aria-pressed="true"] { background: var(--g-solid); box-shadow: 0 1px 4px rgba(0,0,0,.12); }
  .g-badge {
    min-width: 18px; height: 18px; border-radius: 9px; background: var(--g-red); color: #fff;
    font-size: 11px; font-weight: 600; display: inline-grid; place-items: center; padding: 0 5px;
  }
  .g-badge[hidden] { display: none; }

  .g-pane { display: flex; flex-direction: column; gap: 10px; }
  .g-callsp { display: none; }
  ha-card.g-on-calls .g-live { display: none; }
  ha-card.g-on-calls .g-callsp { display: flex; }
  ha-card.g-detail-on .g-pane, ha-card.g-detail-on .g-tabs, ha-card.g-detail-on .tab-bar { display: none; }

  /* at rest: one round button, no picture */
  .glass .content-row.g-rest { padding: 2px; gap: 12px; }
  .g-mtxt { flex: 1; min-width: 0; }
  .g-mtxt b { display: block; font-size: 15px; font-weight: 600; }
  .g-mtxt small, .glass .g-mtxt .content-name {
    display: block; font-size: 13px; font-weight: 400; color: var(--g-text-2);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  .g-c {
    display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 0;
    font: 500 12px/1.2 inherit; font-family: inherit; color: var(--g-text-2);
    border: 0; background: none; cursor: pointer; min-width: 64px;
  }
  .g-c .g-o {
    width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center;
    background: var(--g-chip); color: var(--g-text); transition: transform .1s, background .15s;
  }
  .g-c .g-o ha-icon { --mdc-icon-size: 26px; }
  .g-c:active .g-o { transform: scale(.94); }
  .g-c.sm { min-width: 0; }
  .g-c.sm .g-o { width: 46px; height: 46px; }
  .g-c.sm .g-o ha-icon { --mdc-icon-size: 24px; }
  .g-c.g .g-o { background: var(--g-green); color: #fff; }
  .g-c.r .g-o { background: var(--g-red); color: #fff; }
  .g-c.on .g-o { background: var(--g-text); color: var(--g-solid); }
  .g-c.pulse .g-o { animation: action-pulse .35s ease-out; }
  .g-ctrls { display: flex; justify-content: space-around; align-items: flex-start; padding: 2px 2px 4px; }
  .g-ctrls:empty { display: none; }
  ha-card.glass:not(.expanded) .g-ctrls { display: none; }

  /* the view */
  .glass .media-wrapper > .video-area { border-radius: 16px; background: #1b1d24; }
  .glass video { object-fit: cover; }
  ha-card.g-audio .media-wrapper > .video-area { aspect-ratio: auto; height: 120px; }
  ha-card.g-audio .media-wrapper > .video-area::after {
    content: ''; position: absolute; inset: 0; margin: auto; width: 44px; height: 44px; opacity: .35;
    background: center / contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23fff'%3E%3Cpath d='M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z'/%3E%3C/svg%3E");
  }
  .glass .idle-overlay, .glass .call-overlay, .glass .video-controls { display: none !important; }
  .g-vtag, .g-vtime {
    position: absolute; top: 10px; z-index: 4; height: 26px; padding: 0 10px; border-radius: 13px;
    background: rgba(0,0,0,.45); color: #fff; font-size: 12.5px; font-weight: 600;
    display: flex; align-items: center; gap: 6px; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
    pointer-events: none;
  }
  .g-vtag { left: 10px; }
  .g-vtag i { width: 8px; height: 8px; border-radius: 50%; background: #ff5b5b; }
  .g-vtag.off i { background: #9aa0aa; }
  .g-vtime { right: 52px; font-variant-numeric: tabular-nums; font-weight: 500; }
  .g-vtime:empty { display: none; }
  ha-card.ringing .g-vtag, ha-card.ringing .g-vtime { display: none; }
  .g-fs {
    position: absolute; top: 8px; right: 8px; z-index: 4; width: 32px; height: 32px; border-radius: 50%;
    border: 0; padding: 0; background: rgba(0,0,0,.45); color: #fff; display: grid; place-items: center; cursor: pointer;
  }
  .g-fs ha-icon { --mdc-icon-size: 20px; }
  ha-card.g-audio .g-fs { display: none; }
  .glass .connecting-text { text-transform: none; letter-spacing: 0; font-size: 13px; }
  .glass .ring-snapshot .ring-gradient { top: auto; bottom: 0; height: 45%; background: linear-gradient(transparent, rgba(0,0,0,.65)); }
  .glass .ring-snapshot .ring-label { top: auto; bottom: 12px; left: 12px; right: 12px; }
  .glass .ring-label-text { color: #fff; font-size: 15px; font-weight: 600; }
  .glass .ring-label-sub { color: rgba(255,255,255,.7); font-size: 12.5px; }
  .glass .ring-badge { background: var(--g-orange); color: #fff; }

  /* other actions of the intercom (lights…), as small round buttons */
  .glass .action-bar { padding: 0; gap: 14px; justify-content: center; flex-wrap: wrap; }
  .glass .action-bar:empty { display: none; }

  /* calls */
  .g-sum { display: flex; gap: 6px; flex-wrap: wrap; }
  .g-sum span {
    display: flex; align-items: center; gap: 4px; height: 28px; padding: 0 10px 0 8px; border-radius: 14px;
    background: var(--g-chip); font-size: 12.5px; font-weight: 500;
  }
  .g-sum span.miss { color: var(--g-red); }
  .g-sum ha-icon { --mdc-icon-size: 16px; }
  .g-sum:empty { display: none; }
  .g-list { display: flex; flex-direction: column; gap: 2px; }
  .g-day { font-size: 12.5px; font-weight: 600; color: var(--g-text-2); margin: 6px 4px 2px; }
  .g-day:first-child { margin-top: 0; }
  .g-call {
    display: flex; align-items: center; gap: 10px; padding: 6px; border-radius: 14px; cursor: pointer;
    border: 0; background: none; width: 100%; text-align: left; color: inherit; font-family: inherit;
  }
  .g-call:hover { background: var(--g-chip); }
  .g-thumb { width: 64px; height: 48px; border-radius: 10px; overflow: hidden; flex: none; background: #1b1d24; display: grid; place-items: center; color: rgba(255,255,255,.35); }
  .g-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .g-thumb ha-icon { --mdc-icon-size: 22px; }
  .g-call .g-t { flex: 1; min-width: 0; }
  .g-call b { display: block; font-size: 15px; font-weight: 600; }
  .g-call small { display: block; font-size: 12.5px; color: var(--g-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g-tag { height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 4px; flex: none; }
  .g-tag ha-icon { --mdc-icon-size: 15px; }
  .g-tag.missed { background: color-mix(in srgb, var(--g-red) 16%, transparent); color: var(--g-red); }
  .g-tag.answered { background: color-mix(in srgb, var(--g-green) 16%, transparent); color: var(--g-green); }
  .g-tag.rejected { background: var(--g-chip); color: var(--g-text-2); }
  .g-more {
    align-self: center; margin-top: 4px; height: 34px; padding: 0 16px; border-radius: 17px; border: 0;
    background: var(--g-chip); color: var(--g-text); font: 600 13.5px/1 inherit; font-family: inherit; cursor: pointer;
  }
  .g-empty { padding: 18px 6px; text-align: center; color: var(--g-text-2); font-size: 13.5px; }

  /* one call, big */
  .glass .history-detail.g-detail {
    position: static; inset: auto; opacity: 1; pointer-events: auto; background: none; border-radius: 0;
    display: none; flex-direction: column; gap: 12px; transition: none;
  }
  ha-card.g-detail-on .history-detail.g-detail { display: flex; }
  .g-photo { border-radius: 16px; overflow: hidden; aspect-ratio: 4 / 3; background: #1b1d24; }
  .g-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .g-dbar { display: flex; align-items: center; gap: 10px; }
  .g-dbar .g-dt { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; }
  .g-dbar .g-dt small { display: block; font-size: 12.5px; font-weight: 500; color: var(--g-text-2); margin-top: 2px; }
  .g-rb {
    width: 40px; height: 40px; border-radius: 50%; border: 0; padding: 0; background: var(--g-chip);
    color: var(--g-text); display: grid; place-items: center; cursor: pointer; flex: none;
  }
  .g-rb:disabled { opacity: .35; cursor: default; }
  .g-rb ha-icon { --mdc-icon-size: 22px; }
  @media (prefers-reduced-motion: reduce) { .g-c .g-o { transition: none; } }
`;
