import type { PMAdapter } from "./types";
import { jira } from "./adapters/jira";
import { notion } from "./adapters/notion";
import { asana } from "./adapters/asana";
import { trello } from "./adapters/trello";
import { clickup } from "./adapters/clickup";
import { linear } from "./adapters/linear";
import { monday } from "./adapters/monday";
import { sheets } from "./adapters/sheets";
import { github } from "./adapters/github";
import { todoist } from "./adapters/todoist";

export const pmAdapters: Record<string, PMAdapter> = { jira, notion, asana, trello, clickup, linear, monday, sheets, github, todoist };

export const getAdapter = (p: string) => {
  const a = pmAdapters[p];
  if (!a) throw new Error(`Unknown PM provider: ${p}`);
  return a;
};

export const PM_PROVIDERS = () => Object.values(pmAdapters).map((a) => ({ provider: a.provider, label: a.label }));
