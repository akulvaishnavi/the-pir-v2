"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FxCover, FxPoint, MeterLogEntry } from "@/lib/types";

export function FxPathChart({
  fxSeries,
  currentDay,
  activeCover,
}: {
  fxSeries: FxPoint[];
  currentDay: number;
  activeCover: FxCover | null;
}) {
  const data = fxSeries
    .filter((pt) => pt.day <= Math.max(30, currentDay + 10))
    .map((pt) => ({
      day: `Day ${pt.day}`,
      dayNum: pt.day,
      spot: pt.day <= currentDay ? pt.rate : null,
      projected: pt.day >= currentDay ? pt.rate : null,
      locked: activeCover ? activeCover.locked_rate : null,
    }));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Exchange Rate Protection (USD → PLN)
          </h3>
          <p className="text-xs text-slate-500">
            Market rate up to Day {currentDay} vs. your locked guarantee
          </p>
        </div>
        {activeCover && (
          <span className="tag bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 font-mono">
            Your Rate Lock: {activeCover.locked_rate.toFixed(2)} PLN
          </span>
        )}
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="spotGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8a82d9" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#8a82d9" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#ebe6df" />
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#7d7f86" }} />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fontSize: 11, fill: "#7d7f86" }}
              tickFormatter={(v: number) => v.toFixed(2)}
              width={48}
            />
            <Tooltip
              formatter={(value: unknown) =>
                typeof value === "number" ? `${value.toFixed(4)} PLN` : ""
              }
            />
            {activeCover && (
              <ReferenceLine
                y={activeCover.locked_rate}
                stroke="#74bd94"
                strokeDasharray="4 4"
                label={{
                  value: `Locked ${activeCover.locked_rate.toFixed(2)}`,
                  position: "insideTopRight",
                  fill: "#74bd94",
                  fontSize: 11,
                }}
              />
            )}
            <Area
              type="monotone"
              dataKey="spot"
              name="Market Rate"
              stroke="#8a82d9"
              strokeWidth={2.5}
              fill="url(#spotGrad)"
              connectNulls={false}
            />
            <Area
              type="monotone"
              dataKey="projected"
              name="Forecast"
              stroke="#a8a49e"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              fill="none"
              connectNulls={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function MeterBurnChart({ meterLogs }: { meterLogs: MeterLogEntry[] }) {
  const byDay = new Map<
    number,
    { day: string; dayNum: number; financing: number; fxCover: number }
  >();

  for (const log of meterLogs) {
    const existing = byDay.get(log.sim_day) ?? {
      day: `Day ${log.sim_day}`,
      dayNum: log.sim_day,
      financing: 0,
      fxCover: 0,
    };
    if (log.meter === "financing_dollar_days") {
      existing.financing = Number(
        (existing.financing + log.estimated_cost_usd).toFixed(2)
      );
    } else {
      existing.fxCover = Number(
        (existing.fxCover + log.estimated_cost_usd).toFixed(2)
      );
    }
    byDay.set(log.sim_day, existing);
  }

  const data = Array.from(byDay.values()).sort((a, b) => a.dayNum - b.dayNum);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Daily Cost Breakdown (USD / Day)
        </h3>
        <p className="text-xs text-slate-500">
          You pay only for the days before your buyer settles the invoice
        </p>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
          Accept an offer and advance days (+1 day / +10 days) to see daily
          costs.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#ebe6df" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#7d7f86" }} />
              <YAxis
                tick={{ fontSize: 11, fill: "#7d7f86" }}
                tickFormatter={(v: number) => `$${v}`}
                width={44}
              />
              <Tooltip
                formatter={(value: unknown) =>
                  typeof value === "number" ? `$${value.toFixed(2)}` : ""
                }
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="financing"
                name="Early Cash Fee"
                stackId="a"
                fill="#c4bef4"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="fxCover"
                name="Rate Lock Fee"
                stackId="a"
                fill="#9fd6b6"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
