import { MAP } from './data';

// Stylized street layer shared by the three mocks. Each passes its own colors
// and draws its own door markers on top.
export default function BaseMap({
  block,
  road,
  roadMajor,
  park,
  water,
  label,
  labelFont,
  roadWidth = 22,
  showLabels = true,
}: {
  block: string;
  road: string;
  roadMajor: string;
  park: string;
  water: string;
  label: string;
  labelFont: string;
  roadWidth?: number;
  showLabels?: boolean;
}) {
  return (
    <g>
      <rect x={-500} y={-500} width={2000} height={2000} fill={block} />
      <path d={MAP.park} fill={park} />
      <path d={MAP.creek} fill="none" stroke={water} strokeWidth={6} />
      {MAP.streets.map((st, i) => (
        <path key={i} d={st.d} fill="none" stroke={st.major ? roadMajor : road} strokeWidth={st.major ? roadWidth * 1.5 : roadWidth} strokeLinecap="butt" />
      ))}
      {MAP.culDeSacs.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={road} />
      ))}
      {showLabels &&
        MAP.streets.map((st, i) => {
          const v = /^M (\d+) \d+ L \1 /.test(st.d);
          return (
            <text
              key={i}
              x={st.label.x}
              y={st.label.y}
              fill={label}
              fontSize={13}
              fontFamily={labelFont}
              transform={v ? `rotate(90 ${st.label.x} ${st.label.y})` : undefined}
            >
              {st.name}
            </text>
          );
        })}
    </g>
  );
}
