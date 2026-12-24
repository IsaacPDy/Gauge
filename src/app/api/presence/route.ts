import { handlePresence } from "@/lib/presence";

export const POST = (req: Request) =>
  handlePresence(req, { ACCESS_MONITOR_URL: process.env.ACCESS_MONITOR_URL, ACCESS_MONITOR_KEY: process.env.ACCESS_MONITOR_KEY });
