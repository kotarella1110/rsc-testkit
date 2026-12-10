import { formatDate } from "../lib/ui-kit/index.ts";

export function PublishedOn({ date }: { date: Date }) {
  return <time dateTime={date.toISOString()}>Published on {formatDate(date)}</time>;
}
