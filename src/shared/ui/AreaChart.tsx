import { useId } from 'react';

export interface AreaChartPoint {
  label: string;
  value: number;
}

export interface AreaChartProps {
  data: AreaChartPoint[];
  height?: number;
  strokeColor?: string;
  unitSuffix?: string;
  emptyLabel?: string;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    path += ` C ${midX.toFixed(2)} ${curr.y.toFixed(2)}, ${midX.toFixed(2)} ${next.y.toFixed(2)}, ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
  }
  return path;
}

export function AreaChart({
  data,
  height = 170,
  strokeColor,
  unitSuffix = '',
  emptyLabel = 'Sin datos suficientes todavía',
}: AreaChartProps) {
  const gradId = useId();
  const isDefaultStroke = !strokeColor;
  const resolvedStroke = strokeColor ?? 'var(--accent-primary)';

  if (data.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB]/60 dark:bg-[#1C2230]/40 text-[12.5px] text-[#64748B] dark:text-[#94A3B8]"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    );
  }

  const width = 560;
  const padX = 16;
  const padTop = 16;
  const padBottom = 28;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padX + chartW / 2 : padX + (idx / (data.length - 1)) * chartW;
    const y = padTop + chartH - (d.value / maxVal) * chartH;
    return { x, y, ...d };
  });

  const linePath = buildSmoothPath(points);
  const first = points[0];
  const last = points[points.length - 1];
  const baselineY = padTop + chartH;
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Gráfico de evolución"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={resolvedStroke} stopOpacity="0.22" />
            <stop offset="100%" stopColor={resolvedStroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + chartH * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              className={
                ratio === 0
                  ? 'text-[#E2E8F0] dark:text-[#2A3347]'
                  : 'text-[#EEF1F6] dark:text-[#1F2737]'
              }
              strokeWidth="1"
            />
          );
        })}

        {data.length > 1 && <path d={areaPath} fill={`url(#${gradId})`} />}
        {data.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={isDefaultStroke ? undefined : strokeColor}
            className={isDefaultStroke ? 'stroke-[#4F46E5] dark:stroke-[#818CF8]' : undefined}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((pt, idx) => {
          const showLabel =
            data.length <= 8 || idx === 0 || idx === data.length - 1 || idx % Math.ceil(data.length / 6) === 0;
          return (
            <g key={`${pt.label}-${idx}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={data.length === 1 ? '4.5' : '3.25'}
                stroke={isDefaultStroke ? undefined : strokeColor}
                className={`fill-white dark:fill-[#151A25] ${
                  isDefaultStroke ? 'stroke-[#4F46E5] dark:stroke-[#818CF8]' : ''
                }`}
                strokeWidth="2"
              >
                <title>{`${pt.label}: ${pt.value}${unitSuffix}`}</title>
              </circle>
              {showLabel && (
                <text
                  x={pt.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-[#64748B] dark:fill-[#94A3B8] text-[10.5px] tabular-nums"
                >
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
