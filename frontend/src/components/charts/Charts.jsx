import { Box, Typography, useTheme } from '@mui/material'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Section } from '../common/Basics.jsx'

// data: [{ name, value }]. Every chart carries a table view so values never depend on colour or hover.
function useChartStyle() {
  const { palette } = useTheme()
  return {
    colors: palette.chart,
    grid: palette.divider,
    axis: { tick: { fill: palette.text.secondary, fontSize: 12 }, tickLine: false, axisLine: { stroke: palette.divider } },
    tooltip: { contentStyle: { background: palette.background.paper, border: `1px solid ${palette.divider}`, borderRadius: 8 }, itemStyle: { color: palette.text.primary }, labelStyle: { color: palette.text.primary } },
    legendText: (v) => <span style={{ color: palette.text.primary }}>{v}</span>,
    surface: palette.background.paper,
  }
}

function ChartCard({ title, data, valueLabel, children }) {
  const empty = !data.length || data.every((d) => !d.value)
  return (
    <Section title={title}>
      {empty ? <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>No data yet.</Typography> : (
        <>
          <Box sx={{ width: '100%', height: 260 }}><ResponsiveContainer>{children}</ResponsiveContainer></Box>
          <Box component="details" sx={{ mt: 1, typography: 'body2' }}>
            <summary>View as table</summary>
            <table>
              <thead><tr><th align="left">Item</th><th align="right">{valueLabel}</th></tr></thead>
              <tbody>{data.map((d) => <tr key={d.name}><td>{d.name}</td><td align="right">{d.value}</td></tr>)}</tbody>
            </table>
          </Box>
        </>
      )}
    </Section>
  )
}

export function BarCard({ title, data, valueLabel = 'Count' }) {
  const s = useChartStyle()
  return (
    <ChartCard title={title} data={data} valueLabel={valueLabel}>
      <BarChart data={data} margin={{ left: -20 }}>
        <CartesianGrid stroke={s.grid} vertical={false} />
        <XAxis dataKey="name" {...s.axis} />
        <YAxis allowDecimals={false} {...s.axis} />
        <Tooltip {...s.tooltip} cursor={{ fill: s.grid, opacity: 0.35 }} />
        <Bar dataKey="value" name={valueLabel} fill={s.colors[0]} radius={[4, 4, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ChartCard>
  )
}

export function LineCard({ title, data, valueLabel = 'Count' }) {
  const s = useChartStyle()
  return (
    <ChartCard title={title} data={data} valueLabel={valueLabel}>
      <LineChart data={data} margin={{ left: -20, right: 8 }}>
        <CartesianGrid stroke={s.grid} vertical={false} />
        <XAxis dataKey="name" {...s.axis} />
        <YAxis allowDecimals={false} {...s.axis} />
        <Tooltip {...s.tooltip} />
        <Line dataKey="value" name={valueLabel} stroke={s.colors[0]} strokeWidth={2} dot={{ r: 4 }} />
      </LineChart>
    </ChartCard>
  )
}

/** At most four slices, in a fixed order so a colour always means the same thing. */
export function DonutCard({ title, data, valueLabel = 'Count' }) {
  const s = useChartStyle()
  return (
    <ChartCard title={title} data={data} valueLabel={valueLabel}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="80%" stroke={s.surface} strokeWidth={2}>
          {data.map((d, i) => <Cell key={d.name} fill={s.colors[i % 4]} />)}
        </Pie>
        <Tooltip {...s.tooltip} />
        <Legend formatter={s.legendText} />
      </PieChart>
    </ChartCard>
  )
}
