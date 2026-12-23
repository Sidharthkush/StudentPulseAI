import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  LabelList,
  CartesianGrid,
} from "recharts";
import type { Subject } from "../services/academics";

export default function SubjectChart({ records }: { records: Subject[] }) {
  const rows = records.map((row) => ({
    ...row,
    label: "S" + row.semester + " · " + row.subject,
  }));
  return (
    <div className="chart">
      <ResponsiveContainer
        width="100%"
        height={Math.max(205, rows.length * 54 + 40)}
      >
        <BarChart
          layout="vertical"
          data={rows}
          margin={{ right: 60, left: 0, bottom: 0, top: 12 }}
        >
          <CartesianGrid
            stroke="var(--line)"
            horizontal={false}
            strokeDasharray="4 4"
          />
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            unit="%"
            tickLine={false}
            axisLine={false}
            stroke="var(--muted)"
            fontSize={12}
          />
          <YAxis
            dataKey="label"
            type="category"
            width={94}
            tickLine={false}
            axisLine={false}
            stroke="var(--muted)"
            fontSize={12}
            interval={0}
            tickFormatter={(v) => (v.length > 14 ? v.slice(0, 13) + "…" : v)}
          />
          <Tooltip
            cursor={{ fill: "var(--wash)" }}
            contentStyle={{
              background: "var(--bg)",
              borderColor: "var(--line)",
              borderRadius: 10,
            }}
          />
          <Bar
            name="Marks"
            unit="%"
            dataKey="percentage"
            fill="var(--accent)"
            barSize={18}
            radius={[0, 5, 5, 0]}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="percentage"
              position="right"
              fill="var(--ink)"
              fontSize={12}
              formatter={(value) => value + "%"}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ul className="sr-only">
        {rows.map((r) => (
          <li key={r.id}>
            {r.label} {r.percentage}%
          </li>
        ))}
      </ul>
    </div>
  );
}
