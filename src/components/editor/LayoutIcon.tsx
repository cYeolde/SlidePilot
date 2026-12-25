import { ChartColumn, Columns2, CodeXml, Layers, ListOrdered, Milestone, Network, Presentation, type LucideProps } from "lucide-react";
import type { ComponentType } from "react";
import type { SlideLayout } from "../../engine/schema";

const ICONS: Record<SlideLayout, ComponentType<LucideProps>> = {
  cover: Presentation,
  bullets: ListOrdered,
  architecture: Network,
  code: CodeXml,
  metrics: ChartColumn,
  comparison: Columns2,
  timeline: Milestone,
  freeform: Layers
};

export function LayoutIcon({ layout, ...props }: { layout: SlideLayout } & LucideProps) {
  const Icon = ICONS[layout];
  return <Icon strokeWidth={1.75} {...props} />;
}
