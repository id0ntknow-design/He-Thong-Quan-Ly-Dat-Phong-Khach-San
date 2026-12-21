import {
  ArrowRight,
  BedDouble,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/endpoints.ts';
import type { AmenityDto, LocationTreeNode, SearchHotelItemDto } from '../../api/types.ts';
import { ConflictAlertBanner } from '../../components/ConflictAlertBanner.tsx';
import { CacheTelemetryBadge } from '../../components/StatusBadge.tsx';
import './search.css';
import { formatDateVi, formatVnd, toIsoDate } from '../../lib/format.ts';

interface FlatLocationOption {
  code: string;
  label: string;
}

const QUICK_DESTINATIONS = [
  { code: 'VN-HN', label: 'Hà Nội' },
  { code: 'VN-DN', label: 'Đà Nẵng' },
  { code: 'VN-HCM', label: 'TP. Hồ Chí Minh' },
  { code: 'VN-PQ', label: 'Phú Quốc' },
  { code: '', label: 'Tất cả điểm đến' },
];

const CARD_THEMES = ['theme-bay', 'theme-sunset', 'theme-emerald', 'theme-royal'] as const;

function getCardTheme(hotelId: string): string {
  let hash = 0;
  for (let i = 0; i < hotelId.length; i += 1) {
    hash = (hash * 31 + hotelId.charCodeAt(i)) % CARD_THEMES.length;
  }
  return CARD_THEMES[Math.abs(hash) % CARD_THEMES.length];
}

function flattenLocationTree(nodes: LocationTreeNode[], depth = 0): FlatLocationOption[] {
  const out: FlatLocationOption[] = [];
  for (const node of nodes) {
    const prefix = depth > 0 ? `${'— '.repeat(depth)}` : '';
    out.push({ code: node.code, label: `${prefix}${node.name}` });
    if (node.children.length > 0) {
      out.push(...flattenLocationTree(node.children, depth + 1));
    }
  }
  return out;
}

export function SearchPage() {
  const [locations, setLocations] = useState<FlatLocationOption[]>([]);
  const [amenities, setAmenities] = useState<AmenityDto[]>([]);

  const [locationCode, setLocationCode] = useState('VN-HN');
  const [checkIn, setCheckIn] = useState(() => toIsoDate(1));
  const [checkOut, setCheckOut] = useState(() => toIsoDate(3));
  const [guests, setGuests] = useState(2);
  const [roomsNeeded, setRoomsNeeded] = useState(1);
  const [starRating, setStarRating] = useState<string>('');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);

  const [completedSearch, setCompletedSearch] = useState<{
    items: SearchHotelItemDto[];
    checkIn: string;
    checkOut: string;
    roomsNeeded: number;
    params: URLSearchParams;
  } | null>(null);
  const [cacheMeta, setCacheMeta] = useState<{ hit: boolean; redisEnabled: boolean } | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);

  const runSearch = useCallback(
    async (bypassCache = false, overrideLocation?: string) => {
      const targetLocation = overrideLocation !== undefined ? overrideLocation : locationCode;
      if (checkOut <= checkIn) {
        setError('Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm.');
        return;
      }
      setError(null);
      setLoading(true);
      const started = performance.now();
      try {
        const res = await api.searchHotels({
          locationCode: targetLocation || undefined,
          checkIn,
          checkOut,
          guests,
          roomsNeeded,
          starRating: starRating ? Number(starRating) : undefined,
          amenityCodes: selectedAmenities.length > 0 ? selectedAmenities.join(',') : undefined,
          bypassCache,
        });
        setCompletedSearch({
          items: res.items,
          checkIn,
          checkOut,
          roomsNeeded,
          params: new URLSearchParams({
            checkIn,
            checkOut,
            guests: String(guests),
            roomsNeeded: String(roomsNeeded),
          }),
        });
        setCacheMeta(res.cache);
        setLatencyMs(Math.round(performance.now() - started));
      } catch (err) {
        setError(err instanceof Error ? err : 'Không thể tìm phòng');
      } finally {
        setLoading(false);
      }
    },
    [locationCode, checkIn, checkOut, guests, roomsNeeded, starRating, selectedAmenities],
  );

  useEffect(() => {
    void Promise.all([api.getLocationsTree(), api.getAmenities()])
      .then(([locRes, amRes]) => {
        setLocations(flattenLocationTree(locRes.items));
        setAmenities(amRes.items);
      })
      .catch(() => {
        // Non-blocking catalog bootstrap
      });
  }, []);

  useEffect(() => {
    void runSearch(false);
    // Initial default search only on mount; subsequent updates run via submit or quick refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleAmenity(code: string) {
    setSelectedAmenities((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  function handleQuickDestination(code: string) {
    setLocationCode(code);
    void runSearch(false, code);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch();
  }

  const filterCount = selectedAmenities.length + Number(Boolean(starRating));

  return (
    <div className="stay-search">
      <section className="stay-hero" aria-labelledby="stay-search-title">
        <div className="stay-hero-inner">
          <span className="stay-eyebrow">
            <Sparkles aria-hidden="true" />
            Bộ sưu tập lưu trú tuyển chọn tại Việt Nam
          </span>
          <h1 id="stay-search-title">
            Tìm chốn dừng chân<br />cho hành trình của bạn
          </h1>
          <p className="stay-hero-lead">
            Đặt phòng trực tiếp với quỹ phòng thời gian thực, giữ chỗ nguyên tử và giá niêm yết rõ ràng theo từng đêm.
          </p>
          <div className="stay-trust-strip" aria-label="Cam kết dịch vụ">
            <span><ShieldCheck aria-hidden="true" /> Xác nhận tức thì</span>
            <span><CheckCircle2 aria-hidden="true" /> Không phụ phí ẩn</span>
            <span><BedDouble aria-hidden="true" /> Tồn kho cập nhật theo đêm</span>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="stay-form" aria-label="Tìm khách sạn">
        <div className="stay-fields">
          <label className="stay-destination">
            <span><MapPin aria-hidden="true" /> Điểm đến</span>
            <select value={locationCode} onChange={(e) => setLocationCode(e.target.value)}>
              <option value="">Tất cả địa điểm</option>
              {locationCode && !locations.some((location) => location.code === locationCode) && (
                <option value={locationCode}>Hà Nội</option>
              )}
              {locations.map((location) => (
                <option key={location.code} value={location.code}>{location.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span><Calendar aria-hidden="true" /> Nhận phòng</span>
            <input type="date" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
          </label>
          <label>
            <span><Calendar aria-hidden="true" /> Trả phòng</span>
            <input type="date" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </label>
          <label>
            <span><Users aria-hidden="true" /> Số khách</span>
            <input type="number" min={1} max={50} required value={guests}
              onChange={(e) => setGuests(Number(e.target.value))} />
          </label>
          <label>
            <span><BedDouble aria-hidden="true" /> Số phòng</span>
            <input type="number" min={1} max={20} required value={roomsNeeded}
              onChange={(e) => setRoomsNeeded(Number(e.target.value))} />
          </label>
          <button type="submit" className="stay-action stay-submit" disabled={loading}>
            {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Search aria-hidden="true" />}
            Tìm phòng
          </button>
        </div>

        <div className="stay-form-bottom">
          <div className="stay-quick-destinations" role="group" aria-label="Điểm đến phổ biến">
            <span className="stay-quick-label">Gợi ý nhanh:</span>
            {QUICK_DESTINATIONS.map((dest) => (
              <button
                key={dest.code || 'all'}
                type="button"
                className="stay-dest-pill"
                aria-pressed={locationCode === dest.code}
                onClick={() => handleQuickDestination(dest.code)}
              >
                {dest.label}
              </button>
            ))}
          </div>

          <details className="stay-filters">
            <summary><SlidersHorizontal aria-hidden="true" /> Bộ lọc nâng cao{filterCount > 0 && ` (${filterCount})`}</summary>
            <div className="stay-filter-options">
              <label className="stay-star-filter">
                <span>Hạng sao tối thiểu</span>
                <select value={starRating} onChange={(e) => setStarRating(e.target.value)}>
                  <option value="">Tất cả hạng sao</option>
                  <option value="3">Từ 3 sao</option>
                  <option value="4">Từ 4 sao</option>
                  <option value="5">5 sao</option>
                </select>
              </label>
              {amenities.length > 0 && (
                <fieldset>
                  <legend>Tiện nghi</legend>
                  <div className="stay-amenities">
                    {amenities.map((amenity) => (
                      <button key={amenity.id} type="button" className="stay-chip"
                        aria-pressed={selectedAmenities.includes(amenity.code)}
                        onClick={() => toggleAmenity(amenity.code)}>
                        {amenity.name}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          </details>
        </div>
      </form>

      {error && (
        <ConflictAlertBanner error={error} onRefresh={() => void runSearch(true)}
          refreshing={loading} onDismiss={() => setError(null)} />
      )}

      <section className="stay-results" aria-labelledby="stay-results-title" aria-busy={loading}>
        <div className="stay-results-heading">
          <div>
            <h2 id="stay-results-title">Khách sạn còn phòng</h2>
            <p role="status">
              {loading ? 'Đang tìm phòng phù hợp…' : completedSearch &&
                `${completedSearch.items.length} khách sạn · ${formatDateVi(completedSearch.checkIn)} – ${formatDateVi(completedSearch.checkOut)}`}
            </p>
          </div>
        </div>

        {!loading && completedSearch?.items.length === 0 && (
          <div className="stay-empty">
            <BedDouble aria-hidden="true" />
            <h3>Chưa tìm thấy phòng phù hợp</h3>
            <p>Thử đổi ngày lưu trú, chọn điểm đến khác hoặc bỏ bớt bộ lọc tiện nghi.</p>
          </div>
        )}

        {completedSearch && (
          <div className="stay-grid">
            {completedSearch.items.map((hotel) => {
              const lowestTotal = Math.min(...hotel.availableRoomTypes.map((room) => room.estimatedTotalAmount));
              const totalAvailable = hotel.availableRoomTypes.reduce((sum, room) => sum + room.minAvailableRooms, 0);
              const isScarce = totalAvailable > 0 && totalAvailable <= 2;

              return (
                <article className="stay-hotel" key={hotel.hotelId}>
                  <div className={`stay-hotel-media ${getCardTheme(hotel.hotelId)}`}>
                    <div className="stay-media-top">
                      <span className="stay-star-badge">
                        <Star aria-hidden="true" />
                        {hotel.starRating} sao
                      </span>
                      {totalAvailable > 0 && (
                        <span className={isScarce ? 'stay-avail-badge scarce' : 'stay-avail-badge'}>
                          {isScarce ? `Chỉ còn ${totalAvailable} phòng` : `Còn ${totalAvailable} phòng trống`}
                        </span>
                      )}
                    </div>
                    <div className="stay-media-bottom">
                      <span className="stay-media-location">
                        <MapPin aria-hidden="true" />
                        {hotel.locationName}
                      </span>
                      {hotel.reviewCount > 0 && (
                        <span className="stay-score-pill">
                          <strong>{hotel.avgRating.toFixed(1)}</strong>
                          <span>/5 · {hotel.reviewCount} đánh giá</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="stay-hotel-body">
                    <div className="stay-hotel-info">
                      <h3>{hotel.hotelName}</h3>
                      <p className="stay-room-summary">
                        {hotel.availableRoomTypes.length} hạng phòng đang mở bán
                      </p>
                      {hotel.amenityNames.length > 0 && (
                        <div className="stay-perk-tags" aria-label="Tiện nghi nổi bật">
                          {hotel.amenityNames.slice(0, 4).map((name) => (
                            <span key={name} className="stay-perk-tag">{name}</span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="stay-hotel-footer">
                      <div>
                        <span className="stay-price-label">Từ · {completedSearch.roomsNeeded} phòng, cả kỳ lưu trú</span>
                        <strong className="tabular-nums">
                          {Number.isFinite(lowestTotal) ? formatVnd(lowestTotal) : 'Xem giá phòng'}
                        </strong>
                      </div>
                      <Link className="stay-action stay-cta-link" to={`/hotels/${hotel.hotelId}?${completedSearch.params}`}>
                        Xem phòng <ArrowRight aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {cacheMeta && (
        <details className="stay-demo">
          <summary>Thông tin demo &amp; bộ nhớ đệm</summary>
          <div>
            <CacheTelemetryBadge locationScope hit={cacheMeta.hit} redisEnabled={cacheMeta.redisEnabled} latencyMs={latencyMs} />
            <button type="button" disabled={loading} onClick={() => void runSearch(true)}>Tải lại từ PostgreSQL</button>
          </div>
        </details>
      )}
    </div>
  );
}
