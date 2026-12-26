import { BedDouble, MapPin, Star } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { SearchHotelItemDto } from '../../api/types.ts';
import { formatVnd } from '../../lib/format.ts';
import { getHotelThumbnail } from '../../lib/hotelMediaAdapter.ts';
import { RatingScoreBadge } from './RatingScoreBadge.tsx';

export interface HotelSearchCardProps {
  hotel: SearchHotelItemDto;
  roomsNeeded: number;
  detailParams: URLSearchParams;
}

export function HotelSearchCard({
  hotel,
  roomsNeeded,
  detailParams,
}: HotelSearchCardProps) {
  const lowestTotal = Math.min(
    ...hotel.availableRoomTypes.map((room) => room.estimatedTotalAmount),
  );
  const totalAvailable = hotel.availableRoomTypes.reduce(
    (sum, room) => sum + room.minAvailableRooms,
    0,
  );
  const isScarce = totalAvailable > 0 && totalAvailable <= 2;

  const thumbnail = getHotelThumbnail(hotel.hotelCode, hotel.hotelName);
  const [imgSrc, setImgSrc] = useState(thumbnail.src);

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow duration-200 hover:border-primary/40 hover:shadow-md md:flex-row">
      {/* Left: Hotel Photo with lazy loading & error fallback */}
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-brand-navy-deep md:aspect-auto md:min-h-52 md:w-64">
        <img
          src={imgSrc}
          alt={thumbnail.alt}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (imgSrc !== thumbnail.fallbackSrc) {
              setImgSrc(thumbnail.fallbackSrc);
            }
          }}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/70 to-transparent"
        />
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/70 px-2 py-1 text-xs font-semibold text-white backdrop-blur-xs">
            <Star className="h-3.5 w-3.5 fill-[#ffb700] text-[#ffb700]" aria-hidden="true" />
            <span>{hotel.starRating} sao</span>
          </span>
          {totalAvailable > 0 && (
            <span
              className={`rounded-md px-2 py-1 text-xs font-semibold ${
                isScarce ? 'bg-[#d4111e] text-white' : 'bg-white/95 text-ink'
              }`}
            >
              {isScarce ? `Chỉ còn ${totalAvailable} phòng` : `Còn ${totalAvailable} phòng`}
            </span>
          )}
        </div>

        <div className="absolute bottom-2.5 left-3 right-3 flex items-center gap-1.5 text-xs font-medium text-white">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{hotel.locationName}</span>
        </div>
      </div>

      {/* Middle + Right: Details & Conversion Column */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:flex-row sm:p-5">
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="text-lg font-bold leading-snug text-brand-navy">
              <Link
                to={`/hotels/${hotel.hotelId}?${detailParams}`}
                className="hover:underline"
              >
                {hotel.hotelName}
              </Link>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <BedDouble className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{hotel.availableRoomTypes.length} hạng phòng đang mở bán</span>
            </p>
          </div>

          {hotel.amenityNames.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Tiện nghi nổi bật">
              {hotel.amenityNames.slice(0, 5).map((name) => (
                <span
                  key={name}
                  className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium text-foreground"
                >
                  {name}
                </span>
              ))}
              {hotel.amenityNames.length > 5 && (
                <span className="rounded-md px-1.5 py-0.5 text-xs text-muted-foreground">
                  +{hotel.amenityNames.length - 5}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-row items-end justify-between gap-3 border-t border-border pt-3 sm:w-48 sm:shrink-0 sm:flex-col sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
          <RatingScoreBadge score={hotel.avgRating} reviewCount={hotel.reviewCount} />

          <div className="text-right">
            <p className="text-xs text-muted-foreground">
              Từ {roomsNeeded} phòng, cả kỳ lưu trú
            </p>
            <p className="mt-0.5 text-xl font-bold text-ink tabular-nums">
              {Number.isFinite(lowestTotal) ? formatVnd(lowestTotal) : 'Xem giá phòng'}
            </p>
            <Link
              to={`/hotels/${hotel.hotelId}?${detailParams}`}
              className="mt-2 inline-flex min-h-9 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover"
            >
              Xem phòng
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
