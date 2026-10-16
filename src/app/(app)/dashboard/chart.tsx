"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function CompletionChart({ data }: { data: { week: string; created: number; completed: number }[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <BarChart data={data}>
          <CartesianGrid stroke="#242424" vertical={false} />
          <XAxis dataKey="week" fontSize={11} stroke="#6b6b6b" tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} fontSize={11} stroke="#6b6b6b" tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#191919", border: "1px solid #242424", borderRadius: 8, color: "#ebebeb", fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12, color: "#9b9b9b" }} />
          <Bar dataKey="created" name="Promised" fill="#525252" radius={[3, 3, 0, 0]} />
          <Bar dataKey="completed" name="Kept" fill="#fafafa" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
