import type { Command as OfficeCommand } from "@office/core/commands";
import type { ShortcutId } from "./shortcuts";

export type Command = OfficeCommand<ShortcutId>;
export { matchesQuery, matchRank, searchCommands } from "@office/core/commands";
