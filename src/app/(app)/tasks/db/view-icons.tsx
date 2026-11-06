import { CalendarDays, GanttChartSquare, LayoutGrid, List, SquareKanban, Table2 } from "lucide-react";
import type { ViewType } from "@/lib/task-db";

export const VIEW_ICON: Record<ViewType, React.ComponentType<{ className?: string }>> = { table: Table2, board: SquareKanban, list: List, calendar: CalendarDays, timeline: GanttChartSquare, gallery: LayoutGrid };
export const VIEW_LABEL: Record<ViewType, string> = { table: "Table", board: "Board", list: "List", calendar: "Calendar", timeline: "Timeline", gallery: "Gallery" };
