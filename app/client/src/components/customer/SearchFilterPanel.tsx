import { RotateCcw } from 'lucide-react';
import type { AmenityDto } from '../../api/types.ts';
import { Button, Select } from '../ui/index.ts';

export interface QuickDestination {
  code: string;
  label: string;
}

export interface SearchFilterPanelProps {
  starRating: string;
  onStarRatingChange: (value: string) => void;
  amenities: AmenityDto[];
  selectedAmenities: string[];
  onToggleAmenity: (code: string) => void;
  quickDestinations: QuickDestination[];
  activeLocationCode: string;
  onSelectQuickDestination: (code: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export function SearchFilterPanel({
  starRating,
  onStarRatingChange,
  amenities,
  selectedAmenities,
  onToggleAmenity,
  quickDestinations,
  activeLocationCode,
  onSelectQuickDestination,
  onResetFilters,
  hasActiveFilters,
}: SearchFilterPanelProps) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">Bộ lọc tìm kiếm</h2>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={onResetFilters}
          >
            Xóa lọc
          </Button>
        )}
      </div>

      {/* Quick Destinations */}
      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-xs font-semibold text-foreground">Điểm đến phổ biến</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Điểm đến phổ biến">
          {quickDestinations.map((dest) => {
            const active = activeLocationCode === dest.code;
            return (
              <button
                key={dest.code || 'all'}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectQuickDestination(dest.code)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : 'border-border bg-card text-foreground hover:bg-muted'
                }`}
              >
                {dest.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Star Rating */}
      <div className="border-t border-border pt-4">
        <Select
          label="Hạng sao tối thiểu"
          value={starRating}
          onChange={(e) => onStarRatingChange(e.target.value)}
          options={[
            { value: '', label: 'Tất cả hạng sao' },
            { value: '3', label: 'Từ 3 sao trở lên' },
            { value: '4', label: 'Từ 4 sao trở lên' },
            { value: '5', label: '5 sao' },
          ]}
        />
      </div>

      {/* Amenities */}
      {amenities.length > 0 && (
        <fieldset className="space-y-2 border-t border-border pt-4">
          <legend className="text-xs font-semibold text-foreground">Tiện nghi</legend>
          <div className="flex flex-wrap gap-1.5">
            {amenities.map((amenity) => {
              const selected = selectedAmenities.includes(amenity.code);
              return (
                <button
                  key={amenity.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleAmenity(amenity.code)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-primary bg-primary/10 font-semibold text-primary'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  }`}
                >
                  {amenity.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}
