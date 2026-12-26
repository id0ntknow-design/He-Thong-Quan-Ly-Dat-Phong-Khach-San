import {
  BedDouble,
  Calendar,
  MapPin,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api/endpoints.ts';
import type { AmenityDto, LocationTreeNode, SearchHotelItemDto } from '../../api/types.ts';
import { ConflictAlertBanner } from '../../components/ConflictAlertBanner.tsx';
import { HotelSearchCard } from '../../components/customer/HotelSearchCard.tsx';
import {
  SearchFilterPanel,
  type QuickDestination,
} from '../../components/customer/SearchFilterPanel.tsx';
import { CacheTelemetryBadge } from '../../components/StatusBadge.tsx';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  LoadingState,
  Pagination,
  Select,
} from '../../components/ui/index.ts';
import { formatDateVi, toIsoDate } from '../../lib/format.ts';
import { HERO_BACKGROUND_IMAGE, HERO_FALLBACK_IMAGE } from '../../lib/hotelMediaAdapter.ts';

interface FlatLocationOption {
  code: string;
  label: string;
}

type SortOption = 'recommended' | 'price_asc' | 'price_desc' | 'rating_desc' | 'stars_desc';

const PAGE_SIZE = 6;

const QUICK_DESTINATIONS: QuickDestination[] = [
  { code: 'VN-HN', label: 'Hà Nội' },
  { code: 'VN-DN', label: 'Đà Nẵng' },
  { code: 'VN-HCM', label: 'TP. Hồ Chí Minh' },
  { code: 'VN-PQ', label: 'Phú Quốc' },
  { code: '', label: 'Tất cả điểm đến' },
];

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

function getLowestRoomPrice(hotel: SearchHotelItemDto): number {
  if (hotel.availableRoomTypes.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(...hotel.availableRoomTypes.map((r) => r.estimatedTotalAmount));
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [locations, setLocations] = useState<FlatLocationOption[]>([]);
  const [amenities, setAmenities] = useState<AmenityDto[]>([]);

  const [locationCode, setLocationCode] = useState(
    () => searchParams.get('locationCode') ?? 'VN-HN',
  );
  const [checkIn, setCheckIn] = useState(
    () => searchParams.get('checkIn') || toIsoDate(1),
  );
  const [checkOut, setCheckOut] = useState(
    () => searchParams.get('checkOut') || toIsoDate(3),
  );
  const [guests, setGuests] = useState(() =>
    Math.max(1, Number(searchParams.get('guests')) || 2),
  );
  const [roomsNeeded, setRoomsNeeded] = useState(() =>
    Math.max(1, Number(searchParams.get('roomsNeeded')) || 1),
  );
  const [starRating, setStarRating] = useState(() => searchParams.get('starRating') || '');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(() => {
    const raw = searchParams.get('amenityCodes');
    return raw ? raw.split(',').filter(Boolean) : [];
  });

  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [page, setPage] = useState(1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [heroSrc, setHeroSrc] = useState(HERO_BACKGROUND_IMAGE);

  const [completedSearch, setCompletedSearch] = useState<{
    items: SearchHotelItemDto[];
    checkIn: string;
    checkOut: string;
    roomsNeeded: number;
    params: URLSearchParams;
  } | null>(null);
  const [cacheMeta, setCacheMeta] = useState<{ hit: boolean; redisEnabled: boolean } | null>(
    null,
  );
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);

  const runSearch = useCallback(
    async (
      bypassCache = false,
      overrides?: {
        locationCode?: string;
        starRating?: string;
        amenityCodes?: string[];
      },
    ) => {
      const targetLocation =
        overrides?.locationCode !== undefined ? overrides.locationCode : locationCode;
      const targetStar =
        overrides?.starRating !== undefined ? overrides.starRating : starRating;
      const targetAmenities =
        overrides?.amenityCodes !== undefined ? overrides.amenityCodes : selectedAmenities;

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
          starRating: targetStar ? Number(targetStar) : undefined,
          amenityCodes: targetAmenities.length > 0 ? targetAmenities.join(',') : undefined,
          bypassCache,
        });

        const nextUrlParams = new URLSearchParams();
        if (targetLocation) nextUrlParams.set('locationCode', targetLocation);
        nextUrlParams.set('checkIn', checkIn);
        nextUrlParams.set('checkOut', checkOut);
        nextUrlParams.set('guests', String(guests));
        nextUrlParams.set('roomsNeeded', String(roomsNeeded));
        if (targetStar) nextUrlParams.set('starRating', targetStar);
        if (targetAmenities.length > 0) {
          nextUrlParams.set('amenityCodes', targetAmenities.join(','));
        }
        setSearchParams(nextUrlParams, { replace: true });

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
        setPage(1);
        setCacheMeta(res.cache);
        setLatencyMs(Math.round(performance.now() - started));
      } catch (err) {
        setError(err instanceof Error ? err : 'Không thể tìm phòng');
      } finally {
        setLoading(false);
      }
    },
    [
      locationCode,
      checkIn,
      checkOut,
      guests,
      roomsNeeded,
      starRating,
      selectedAmenities,
      setSearchParams,
    ],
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
    // Initial search on mount only; subsequent updates trigger on submit or filter action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch(false);
  }

  function handleQuickDestination(code: string) {
    setLocationCode(code);
    void runSearch(false, { locationCode: code });
  }

  function handleStarRatingChange(value: string) {
    setStarRating(value);
    void runSearch(false, { starRating: value });
  }

  function handleToggleAmenity(code: string) {
    const next = selectedAmenities.includes(code)
      ? selectedAmenities.filter((item) => item !== code)
      : [...selectedAmenities, code];
    setSelectedAmenities(next);
    void runSearch(false, { amenityCodes: next });
  }

  function handleResetFilters() {
    setStarRating('');
    setSelectedAmenities([]);
    void runSearch(false, { starRating: '', amenityCodes: [] });
  }

  const sortedItems = useMemo(() => {
    const items = completedSearch?.items ?? [];
    if (sortBy === 'recommended') return items;
    const copy = [...items];
    switch (sortBy) {
      case 'price_asc':
        return copy.sort((a, b) => getLowestRoomPrice(a) - getLowestRoomPrice(b));
      case 'price_desc':
        return copy.sort((a, b) => getLowestRoomPrice(b) - getLowestRoomPrice(a));
      case 'rating_desc':
        return copy.sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount);
      case 'stars_desc':
        return copy.sort((a, b) => b.starRating - a.starRating);
      default:
        return copy;
    }
  }, [completedSearch, sortBy]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return sortedItems.slice(start, start + PAGE_SIZE);
  }, [sortedItems, safePage]);

  const activeFilterCount = selectedAmenities.length + Number(Boolean(starRating));

  const filterPanelNode = (
    <SearchFilterPanel
      starRating={starRating}
      onStarRatingChange={handleStarRatingChange}
      amenities={amenities}
      selectedAmenities={selectedAmenities}
      onToggleAmenity={handleToggleAmenity}
      quickDestinations={QUICK_DESTINATIONS}
      activeLocationCode={locationCode}
      onSelectQuickDestination={handleQuickDestination}
      onResetFilters={handleResetFilters}
      hasActiveFilters={activeFilterCount > 0}
    />
  );

  return (
    <div className="space-y-8 pb-10">
      {/* Full-Bleed Vietnam Landscape Hero Banner (100% viewport width, ~500px desktop height) */}
      <section
        className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -mt-[clamp(1rem,2.5vw,1.75rem)] flex min-h-[360px] w-screen flex-col justify-center overflow-hidden bg-slate-900 pb-20 pt-12 text-white sm:min-h-[440px] sm:pb-24 sm:pt-14 lg:min-h-[500px]"
        aria-labelledby="stay-search-title"
      >
        <img
          src={heroSrc}
          alt="Thung lũng núi non và cánh đồng xanh tại Việt Nam"
          onError={() => {
            if (heroSrc !== HERO_FALLBACK_IMAGE) {
              setHeroSrc(HERO_FALLBACK_IMAGE);
            }
          }}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/65 via-slate-950/28 to-transparent"
        />

        {/* Inner Slogan Container aligned with Search Form, Sidebar & Hotel Cards */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="max-w-xl space-y-3.5">
            <h1
              id="stay-search-title"
              className="font-serif text-3xl font-bold leading-[1.18] tracking-tight text-white drop-shadow-xs sm:text-5xl lg:text-[3.25rem]"
            >
              Tìm chốn dừng chân giữa lòng Việt Nam
            </h1>
            <p className="line-clamp-2 max-w-md text-sm leading-relaxed text-white/95 sm:text-base">
              Khám phá khách sạn và khu nghỉ dưỡng tuyển chọn trên khắp Việt Nam với quỹ phòng thời gian thực và giá niêm yết minh bạch.
            </p>
          </div>
        </div>
      </section>

      {/* Elevated White Search Form Overlapping Hero Bottom Edge (Container Width) */}
      <div className="relative z-20 mx-auto -mt-20 max-w-6xl px-4 sm:-mt-22 sm:px-6">
        <form
          onSubmit={handleSubmit}
          aria-label="Tìm khách sạn"
          className="rounded-[20px] border border-slate-200/90 bg-card p-3 shadow-[0_18px_40px_rgba(11,31,58,0.14)] sm:p-3.5"
        >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.55fr_1fr_1fr_0.75fr_0.75fr_auto]">
              <label className="flex flex-col rounded-xl border border-slate-200 bg-card px-3.5 py-2.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Điểm đến
                </span>
                <select
                  value={locationCode}
                  onChange={(e) => setLocationCode(e.target.value)}
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-ink focus:outline-none"
                >
                  <option value="">Tất cả địa điểm</option>
                  {locationCode && !locations.some((loc) => loc.code === locationCode) && (
                    <option value={locationCode}>Hà Nội</option>
                  )}
                  {locations.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col rounded-xl border border-slate-200 bg-card px-3.5 py-2.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Nhận phòng
                </span>
                <input
                  type="date"
                  required
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-ink tabular-nums focus:outline-none"
                />
              </label>

              <label className="flex flex-col rounded-xl border border-slate-200 bg-card px-3.5 py-2.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Trả phòng
                </span>
                <input
                  type="date"
                  required
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-ink tabular-nums focus:outline-none"
                />
              </label>

              <label className="flex flex-col rounded-xl border border-slate-200 bg-card px-3.5 py-2.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Số khách
                </span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-ink tabular-nums focus:outline-none"
                />
              </label>

              <label className="flex flex-col rounded-xl border border-slate-200 bg-card px-3.5 py-2.5 transition-colors hover:border-slate-300 hover:bg-slate-50/70 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <BedDouble className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Số phòng
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={roomsNeeded}
                  onChange={(e) => setRoomsNeeded(Number(e.target.value))}
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-ink tabular-nums focus:outline-none"
                />
              </label>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={loading}
                leftIcon={<Search className="h-4 w-4" />}
                className="h-full min-h-14 rounded-xl px-7 text-sm font-bold shadow-sm sm:col-span-2 lg:col-span-1"
              >
                Tìm phòng
              </Button>
            </div>
          </form>
        </div>

      {/* Main Content: 260px Filter Sidebar (Desktop) + Results List */}
      <div className="mx-auto max-w-6xl space-y-4 px-4 sm:px-6">
        {error && (
          <ConflictAlertBanner
            error={error}
            onRefresh={() => void runSearch(true)}
            refreshing={loading}
            onDismiss={() => setError(null)}
          />
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Desktop Left Filter Sidebar */}
          <aside className="hidden lg:block" aria-label="Bộ lọc tìm kiếm">
            <Card padding="md" className="sticky top-20">
              {filterPanelNode}
            </Card>
          </aside>

          {/* Results Column */}
          <section className="min-w-0 space-y-4" aria-labelledby="stay-results-title" aria-busy={loading}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="stay-results-title" className="text-lg font-bold text-ink">
                  Khách sạn còn phòng
                </h2>
                <p role="status" className="text-sm text-muted-foreground tabular-nums">
                  {loading
                    ? 'Đang tìm phòng phù hợp...'
                    : completedSearch
                      ? `${sortedItems.length} khách sạn · ${formatDateVi(completedSearch.checkIn)} – ${formatDateVi(completedSearch.checkOut)}`
                      : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<SlidersHorizontal className="h-4 w-4" />}
                  onClick={() => setMobileFilterOpen(true)}
                  className="lg:hidden"
                >
                  Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Button>

                <Select
                  aria-label="Sắp xếp kết quả"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortOption);
                    setPage(1);
                  }}
                  options={[
                    { value: 'recommended', label: 'Sắp xếp: Đề xuất' },
                    { value: 'price_asc', label: 'Giá: Thấp đến cao' },
                    { value: 'price_desc', label: 'Giá: Cao đến thấp' },
                    { value: 'rating_desc', label: 'Đánh giá cao nhất' },
                    { value: 'stars_desc', label: 'Hạng sao cao nhất' },
                  ]}
                  containerClassName="w-48"
                />
              </div>
            </div>

            {loading && !completedSearch && (
              <LoadingState label="Đang tải danh sách khách sạn..." />
            )}

            {!loading && completedSearch && sortedItems.length === 0 && (
              <EmptyState
                icon={<BedDouble className="h-5 w-5" />}
                title="Chưa tìm thấy phòng phù hợp"
                description="Thử đổi ngày lưu trú, chọn điểm đến khác hoặc bỏ bớt bộ lọc tiện nghi."
                action={
                  activeFilterCount > 0 ? (
                    <Button variant="secondary" onClick={handleResetFilters}>
                      Xóa bộ lọc hiện tại
                    </Button>
                  ) : undefined
                }
              />
            )}

            {completedSearch && paginatedItems.length > 0 && (
              <div className="space-y-3">
                {paginatedItems.map((hotel) => (
                  <HotelSearchCard
                    key={hotel.hotelId}
                    hotel={hotel}
                    roomsNeeded={completedSearch.roomsNeeded}
                    detailParams={completedSearch.params}
                  />
                ))}
              </div>
            )}

            {completedSearch && sortedItems.length > PAGE_SIZE && (
              <Pagination
                page={safePage}
                totalPages={totalPages}
                total={sortedItems.length}
                onPageChange={(nextPage) => {
                  setPage(nextPage);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {cacheMeta && (
              <details className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-semibold text-foreground">
                  Thông tin bộ nhớ đệm tìm kiếm
                </summary>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <CacheTelemetryBadge
                    locationScope
                    hit={cacheMeta.hit}
                    redisEnabled={cacheMeta.redisEnabled}
                    latencyMs={latencyMs}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={loading}
                    onClick={() => void runSearch(true)}
                  >
                    Tải lại từ PostgreSQL
                  </Button>
                </div>
              </details>
            )}
          </section>
        </div>
      </div>

      {/* Mobile / Tablet Filter Drawer */}
      <Drawer
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        title="Bộ lọc tìm kiếm"
        side="left"
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setMobileFilterOpen(false)}>
            Xem kết quả ({sortedItems.length})
          </Button>
        }
      >
        {filterPanelNode}
      </Drawer>
    </div>
  );
}
