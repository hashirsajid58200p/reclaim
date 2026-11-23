import { NativeBridge } from "./nativeBridge";

export const ReclaimLog = {
  debug(tag: string, message: string) {
    NativeBridge.logMessage("DEBUG", tag, message);
  },
  info(tag: string, message: string) {
    NativeBridge.logMessage("INFO", tag, message);
  },
  warn(tag: string, message: string) {
    NativeBridge.logMessage("WARN", tag, message);
  },
  error(tag: string, message: string, error?: unknown) {
    const errorStr = error ? ` [Error: ${error instanceof Error ? error.stack || error.message : String(error)}]` : "";
    NativeBridge.logMessage("ERROR", tag, `${message}${errorStr}`);
  },
  async getLogs(): Promise<string> {
    return await NativeBridge.exportLogs();
  },
  async clearLogs(): Promise<boolean> {
    return await NativeBridge.clearLogs();
  },
};

export const BlackoutLog = ReclaimLog;
export const TimeCellLog = ReclaimLog;

