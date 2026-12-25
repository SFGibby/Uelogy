// The book itself: oxblood leather, the name on the spine, a gold-stamped seal on the front.
// Shared by the lock screen and the shop so they're the same book.
import s from './anthalogy.module.css';

const A_PATH = 'M32 14.6 L45 48 H48 V49.6 H37.5 V48 H40.3 L37.2 39.8 H26.8 L23.7 48 H26.5 V49.6 H16 V48 H19 Z M28.3 36.2 H35.7 L32 26.2 Z';

export default function CoverBook({ title = 'Anthalogy' }: { title?: string }) {
  return (
    <div className={`${s.coverBoard} ${s.leather}`}>
      <span className={s.spineTitle} aria-hidden>{title}</span>
      <span className={s.tooled} aria-hidden />
      <svg className={s.stamp} viewBox="0 0 64 64" role="img" aria-label={title}>
        <defs>
          <linearGradient id="anGold" x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor="#fbeab4" /><stop offset="0.45" stopColor="#d9b25c" /><stop offset="0.7" stopColor="#a77a2b" /><stop offset="1" stopColor="#e6c77e" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="29.5" fill="none" stroke="url(#anGold)" strokeWidth="1.6" />
        <circle cx="32" cy="32" r="26" fill="none" stroke="url(#anGold)" strokeWidth="0.6" />
        <path d={A_PATH} fill="url(#anGold)" />
      </svg>
    </div>
  );
}
