import React, { useId } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import './visuals.css'
const activitySeries = [
  { key: 'sources', title: 'Sources', color: '#15a56e' },
  { key: 'workflows', title: 'Workflows', color: '#6587cb' },
]

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="st-chart-tooltip">
      <strong>{label}</strong>
      {payload.map((entry) => (
        <div className="st-chart-legend-item" key={entry.dataKey}>
          <i style={{ backgroundColor: entry.stroke }} />
          <span>{entry.name}</span>
          <b>{Number(entry.value).toLocaleString()}</b>
        </div>
      ))}
    </div>
  )
}

export function ActivityChart({ data = [], height = 208 }) {
  const chartId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  if (!data.length)
    return (
      <p className="st-chart-empty">
        Activity will appear after the first contribution.
      </p>
    )
  return (
    <figure className="st-activity">
      <figcaption className="st-chart-legend">
        {activitySeries.map(({ key, title, color }) => (
          <span className="st-chart-legend-item" key={key}>
            <i style={{ backgroundColor: color }} />
            {title}
          </span>
        ))}
      </figcaption>
      <div className="st-activity-plot" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 12, left: -22, bottom: 0 }}
          >
            <defs>
              {activitySeries.map(({ key, color }) => (
                <linearGradient
                  id={`${chartId}-${key}`}
                  key={key}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={color} stopOpacity={0.19} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.015} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--st-chart-grid)"
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              minTickGap={20}
              tick={{ fill: 'var(--st-chart-muted)', fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tickMargin={7}
              tick={{ fill: 'var(--st-chart-muted)', fontSize: 12 }}
            />
            <Tooltip content={<ChartTooltip />} />
            {activitySeries.map(({ key, title, color }) => (
              <Area
                key={key}
                type="monotone"
                dataKey={key}
                name={title}
                stroke={color}
                strokeWidth={2.3}
                fill={`url(#${chartId}-${key})`}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}

export function CoverageChart({ data = [] }) {
  if (!data.length)
    return (
      <p className="st-chart-empty">
        Coverage will appear when departments have knowledge records.
      </p>
    )
  return (
    <ul className="st-coverage" aria-label="Knowledge coverage by department">
      {data.map(({ department, coverage }) => {
        const value = Math.min(
          100,
          Math.max(0, Math.round(Number(coverage) || 0)),
        )
        return (
          <li key={department}>
            <div>
              <span>{department}</span>
              <strong>{value}%</strong>
            </div>
            <meter min="0" max="100" value={value} aria-label={department} />
          </li>
        )
      })}
    </ul>
  )
}
