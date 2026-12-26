import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../src/api/endpoints.ts';
import type { SearchHotelItemDto } from '../src/api/types.ts';
import { SearchPage } from '../src/pages/customer/SearchPage.tsx';

afterEach(() => vi.restoreAllMocks());

function makeHotel(id: string, name: string, price: number, rating = 4.2): SearchHotelItemDto {
  return {
    hotelId: id,
    hotelCode: `HTL-${id}`,
    hotelName: name,
    starRating: 4,
    locationName: 'Hà Nội',
    avgRating: rating,
    reviewCount: 12,
    amenityNames: ['Wi-Fi miễn phí'],
    availableRoomTypes: [
      {
        roomTypeId: `rt-${id}`,
        code: 'DLX',
        name: 'Deluxe',
        minAvailableRooms: 3,
        estimatedTotalAmount: price,
      },
    ],
  };
}

it('uses the dates from the displayed quote until the next search succeeds', async () => {
  const cache = { hit: false, redisEnabled: false };
  vi.spyOn(api, 'getLocationsTree').mockResolvedValue({ cache, items: [] });
  vi.spyOn(api, 'getAmenities').mockResolvedValue({ cache, items: [] });
  const search = vi.spyOn(api, 'searchHotels').mockResolvedValue({
    cache,
    items: [
      {
        hotelId: 'hotel-1',
        hotelCode: 'HTL-01',
        hotelName: 'Khách sạn Hồ Tây',
        starRating: 4,
        locationName: 'Tây Hồ',
        avgRating: 0,
        reviewCount: 0,
        amenityNames: [],
        availableRoomTypes: [
          { roomTypeId: 'room-1', code: 'DLX', name: 'Deluxe', minAvailableRooms: 3, estimatedTotalAmount: 1600000 },
          { roomTypeId: 'room-2', code: 'STD', name: 'Standard', minAvailableRooms: 2, estimatedTotalAmount: 1200000 },
        ],
      },
    ],
  });

  render(<MemoryRouter><SearchPage /></MemoryRouter>);

  const link = await screen.findByRole('link', { name: 'Xem phòng' });
  const originalHref = link.getAttribute('href');
  const newDate = '2099-12-31';
  expect(screen.getByText('1.200.000 ₫')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Trả phòng'), { target: { value: newDate } });
  expect(link).toHaveAttribute('href', originalHref);
  expect(search).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Tìm phòng' }));
  await waitFor(() => expect(link.getAttribute('href')).toContain(`checkOut=${newDate}`));
});

it('supports client-side sorting and pagination over search results', async () => {
  const cache = { hit: true, redisEnabled: true };
  vi.spyOn(api, 'getLocationsTree').mockResolvedValue({ cache, items: [] });
  vi.spyOn(api, 'getAmenities').mockResolvedValue({ cache, items: [] });
  vi.spyOn(api, 'searchHotels').mockResolvedValue({
    cache,
    items: [
      makeHotel('1', 'Khách sạn A', 3000000, 4.1),
      makeHotel('2', 'Khách sạn B', 900000, 4.9),
      makeHotel('3', 'Khách sạn C', 2000000, 4.5),
      makeHotel('4', 'Khách sạn D', 1800000, 4.3),
      makeHotel('5', 'Khách sạn E', 2500000, 4.0),
      makeHotel('6', 'Khách sạn F', 2200000, 4.4),
      makeHotel('7', 'Khách sạn G', 1500000, 4.6),
    ],
  });

  render(<MemoryRouter><SearchPage /></MemoryRouter>);

  // Wait for first page (6 items) to render
  expect(await screen.findByText('Khách sạn A')).toBeInTheDocument();
  expect(screen.queryByText('Khách sạn G')).not.toBeInTheDocument();

  // Sort by price ascending -> Khách sạn B (900k) should be first
  fireEvent.change(screen.getByLabelText('Sắp xếp kết quả'), { target: { value: 'price_asc' } });
  const headings = screen.getAllByRole('heading', { level: 3 });
  expect(headings[0]).toHaveTextContent('Khách sạn B');

  // Navigate to page 2 -> highest priced hotel (Khách sạn A, 3M) appears on page 2
  fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
  expect(screen.getByText('Khách sạn A')).toBeInTheDocument();
});
