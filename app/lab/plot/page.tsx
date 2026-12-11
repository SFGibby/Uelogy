import Link from 'next/link';
import s from './index.module.css';

const DIRS = [
  { href: '/lab/plot/theodolite', name: 'Theodolite', line: 'The map is the screen. Everything is measured: ticks, rulers, a readout strip.' },
  { href: '/lab/plot/block-book', name: 'Block Book', line: 'The street is the screen. House numbers set large, marks made beside them.' },
  { href: '/lab/plot/wayfinding', name: 'Wayfinding', line: 'Signage for the field. One color slab for the thing in front of you.' },
];

export default function Page() {
  return (
    <main className={s.main}>
      <h1 className={s.title}>Plot<span className={s.n}>3</span></h1>
      <ol className={s.list}>
        {DIRS.map((d, i) => (
          <li key={d.href}>
            <Link href={d.href} className={s.row}>
              <span className={s.idx}>{i + 1}</span>
              <span className={s.name}>{d.name}</span>
              <span className={s.line}>{d.line}</span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
