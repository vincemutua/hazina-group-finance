/** Static shell shown while the dashboard's data streams in. Same grid, same tile sizes: no layout jump. */
export function DashboardSkeleton() {
  const tile = "animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border";
  return (
    <div className="flex flex-col gap-(--space-grid)" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-16 pt-2">
        <div className="h-4 w-48 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-(--space-grid) md:grid-cols-6 lg:grid-cols-12">
        <div className={`${tile} col-span-2 h-[26rem] md:col-span-6 lg:row-span-2`} />
        <div className={`${tile} col-span-1 h-[12.5rem] md:col-span-3`} />
        <div className={`${tile} col-span-1 h-[12.5rem] md:col-span-3`} />
        <div className={`${tile} col-span-2 h-[12.5rem] md:col-span-3`} />
        <div className={`${tile} col-span-2 h-[12.5rem] md:col-span-3`} />
        <div className={`${tile} col-span-2 h-96 md:col-span-6 lg:col-span-8`} />
        <div className={`${tile} col-span-2 h-96 md:col-span-6 lg:col-span-4`} />
      </div>
    </div>
  );
}
