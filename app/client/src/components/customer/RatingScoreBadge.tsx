/** Booking.com-inspired boxed numeric score badge for the Customer marketplace. */
export function RatingScoreBadge({
  score,
  reviewCount,
}: {
  score: number;
  reviewCount?: number;
}) {
  const formatted = score > 0 ? score.toFixed(1) : 'Mới';
  const label =
    score >= 4.5
      ? 'Xuất sắc'
      : score >= 4.0
        ? 'Rất tốt'
        : score >= 3.5
          ? 'Tốt'
          : score > 0
            ? 'Ổn định'
            : 'Chưa có đánh giá';

  return (
    <div className="inline-flex items-center gap-2">
      <div className="text-right leading-tight">
        <p className="text-xs font-bold text-ink">{label}</p>
        {typeof reviewCount === 'number' && (
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {reviewCount} đánh giá
          </p>
        )}
      </div>
      <span
        className="inline-flex h-8 min-w-8 items-center justify-center rounded-t-md rounded-br-md bg-brand-navy px-1.5 text-xs font-bold text-white tabular-nums"
        aria-label={`Điểm đánh giá ${formatted}`}
      >
        {formatted}
      </span>
    </div>
  );
}
