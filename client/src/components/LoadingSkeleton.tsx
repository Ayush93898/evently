export function EventCardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
      aria-label="Loading events"
      role="status"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-surface-container-low border border-outline-variant rounded-md overflow-hidden animate-pulse"
        >
          <div className="aspect-[16/10] bg-surface-container-high" />
          <div className="p-5 flex flex-col gap-3">
            <div className="h-5 w-20 rounded-full bg-surface-container-high" />
            <div className="h-6 w-3/4 rounded bg-surface-container-high" />
            <div className="h-4 w-1/2 rounded bg-surface-container-high" />
          </div>
          <div className="px-5 py-4 bg-surface-container border-t border-outline-variant flex items-center justify-between">
            <div className="h-6 w-20 rounded bg-surface-container-high" />
            <div className="h-9 w-28 rounded bg-surface-container-high" />
          </div>
        </div>
      ))}
    </div>
  );
}
