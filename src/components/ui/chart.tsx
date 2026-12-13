import * as React from "react";
import { ResponsiveContainer, Tooltip as RechartsTooltip, Legend as RechartsLegend } from "recharts";
import { cn } from "../../lib/utils";

export type ChartConfig = Record<
  string,
  {
    label: string;
    color?: string;
  }
>;

interface ChartContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  config: ChartConfig;
  children: React.ReactElement;
}

export function ChartContainer({ config, className, children, ...props }: ChartContainerProps) {
  // Generate CSS color variables for the chart keys
  const colorStyles: React.CSSProperties = {};
  for (const [key, item] of Object.entries(config)) {
    if (item.color) {
      (colorStyles as any)[`--color-${key}`] = item.color;
    }
  }

  return (
    <div className={cn("w-full", className)} style={colorStyles} {...props}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export function ChartTooltip({ content, ...props }: any) {
  return <RechartsTooltip content={content || <ChartTooltipContent />} {...props} />;
}

export function ChartTooltipContent({ active, payload, label }: any) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="rounded-lg border border-gray-800 bg-[#0E1322] p-2.5 shadow-xl text-xs">
      {label && <p className="mb-1 font-semibold text-gray-200">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry: any, index: number) => (
          <div key={`item-${index}`} className="flex items-center justify-between gap-3 text-gray-300">
            <span className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.stroke || entry.fill }}
              />
              <span className="capitalize">{entry.name}:</span>
            </span>
            <span className="font-mono font-medium text-white">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartLegend({ content, ...props }: any) {
  return <RechartsLegend content={content || <ChartLegendContent />} {...props} />;
}

export function ChartLegendContent({ payload }: any) {
  if (!payload || !payload.length) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-4 pt-3 text-xs text-gray-400">
      {payload.map((entry: any, index: number) => (
        <span key={`legend-${index}`} className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="capitalize">{entry.value}</span>
        </span>
      ))}
    </div>
  );
}
