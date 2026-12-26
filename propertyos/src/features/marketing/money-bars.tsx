"use client";

import { BarList } from "@/components/charts/charts";
import { money } from "@/lib/format";

export const MoneyBars = ({ items }: { items: { key: string; label: string; value: number }[] }) => <BarList format={money} items={items} />;
