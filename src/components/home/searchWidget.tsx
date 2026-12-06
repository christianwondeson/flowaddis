"use client";

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plane,
  Hotel,
  Users,
  Bus,
  Search,
  MapPin,
  Calendar as CalendarIcon,
  Clock,
  User,
  ArrowLeftRight,
  Minus,
  Plus,
  ArrowRight,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LocationInput } from '@/components/search/location-input';
import { CabinClass, TravelerCabinSelector } from '@/components/search/traveler-cabin-selector';
import { GuestSelector } from '@/components/search/guest-selector';
import { useRouter } from 'next/navigation';
import { Popover } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { formatDateLocal, parseDateLocal, formatDateEnglishStr, formatDateRangeShort } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { Counter } from '@/components/shared/counter';
import { RideLogo, FeresLogo, YangoLogo } from '@/components/shuttles/ride-partner-logos';

type TabType = 'flights' | 'hotels' | 'conferences' | 'shuttles';

const TABS: { id: TabType; icon: typeof Plane; label: string; available: boolean }[] = [
  { id: 'flights', icon: Plane, label: 'Flights', available: true },
  { id: 'hotels', icon: Hotel, label: 'Hotels', available: true },
  { id: 'conferences', icon: Users, label: 'Conferences', available: true },
  { id: 'shuttles', icon: Bus, label: 'Shuttles', available: true },
];

const FIELD_LABEL =
  'block text-[10.5px] sm:text-xs font-semibold text-gray-600 dark:text-slate-400 uppercase tracking-wider mb-1 sm:mb-1.5';
const FIELD_TRIGGER =
  'flex items-center gap-2 sm:gap-2.5 w-full min-h-[42px] sm:min-h-[50px] px-2.5 sm:px-3.5 py-2 sm:py-3 bg-gray-50 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-brand-primary/40 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15 transition-all group';
const FIELD_ICON =
  'w-4 h-4 sm:w-5 sm:h-5 text-teal-600 dark:text-teal-400 shrink-0 transition-colors';
const FIELD_VALUE = 'text-gray-900 dark:text-slate-100 font-medium text-xs sm:text-sm truncate min-w-0';
const LOCATION_FIELD =
  '[&>div]:space-y-0 [&_label]:block [&_label]:text-[10.5px] sm:[&_label]:text-xs [&_label]:font-semibold [&_label]:text-gray-600 [&_label]:dark:text-slate-400 [&_label]:uppercase [&_label]:tracking-wider [&_label]:mb-1 sm:[&_label]:mb-1.5 [&_input]:h-[42px] sm:[&_input]:h-[50px] [&_input]:text-xs sm:[&_input]:text-sm [&_input]:rounded-xl [&_input]:bg-gray-50 [&_input]:dark:bg-slate-800/90 [&_input]:border-gray-200 [&_input]:dark:border-slate-600 [&_input]:hover:border-brand-primary/40';

function formatTimeDisplay(time: string) {
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

interface DualDatePopoverProps {
  checkIn: string;
  checkOut: string;
  onCheckIn: (d: Date) => void;
  onCheckOut: (d: Date) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  labels?: [string, string];
}

const DualDatePopover = React.memo(function DualDatePopover({
  checkIn,
  checkOut,
  onCheckIn,
  onCheckOut,
  open,
  setOpen,
  labels = ['Check-in', 'Check-out'],
}: DualDatePopoverProps) {
  const minDate = React.useMemo(() => new Date(), []);
  const checkInDate = React.useMemo(() => (checkIn ? parseDateLocal(checkIn) : undefined), [checkIn]);
  const checkOutDate = React.useMemo(() => (checkOut ? parseDateLocal(checkOut) : undefined), [checkOut]);
  const [mobilePart, setMobilePart] = React.useState<'start' | 'end'>('start');

  return (
    <Popover
      align="center"
      isOpen={open}
      onOpenChange={setOpen}
      trigger={
        <div className="w-full">
          <label className={FIELD_LABEL}>Dates</label>
          <div className={FIELD_TRIGGER}>
            <CalendarIcon className={FIELD_ICON} aria-hidden />
            <span className={FIELD_VALUE}>{formatDateRangeShort(checkIn, checkOut)}</span>
          </div>
        </div>
      }
      content={
        <div className="p-0.5 sm:p-2 w-[min(100vw-2.5rem,20rem)] sm:w-auto sm:min-w-[520px]">
          <div className="grid grid-cols-2 gap-1.5 mb-2 sm:hidden bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMobilePart('start')}
              className={cn(
                'py-1.5 px-2 rounded-lg text-xs font-bold transition-colors',
                mobilePart === 'start'
                  ? 'bg-white dark:bg-slate-900 text-brand-primary shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300',
              )}
            >
              {labels[0]}
            </button>
            <button
              type="button"
              onClick={() => setMobilePart('end')}
              className={cn(
                'py-1.5 px-2 rounded-lg text-xs font-bold transition-colors',
                mobilePart === 'end'
                  ? 'bg-white dark:bg-slate-900 text-brand-primary shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300',
              )}
            >
              {labels[1]}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={mobilePart === 'start' ? 'block' : 'hidden sm:block'}>
              <label className={cn(FIELD_LABEL, 'mb-1.5')}>{labels[0]}</label>
              <Calendar
                selected={checkInDate}
                onSelect={(date) => {
                  onCheckIn(date);
                  if (checkOut && parseDateLocal(checkOut) <= date) {
                    onCheckOut(new Date(date.getTime() + 86400000));
                  }
                  setMobilePart('end');
                }}
                minDate={minDate}
              />
            </div>
            <div className={mobilePart === 'end' ? 'block' : 'hidden sm:block'}>
              <label className={cn(FIELD_LABEL, 'mb-1.5')}>{labels[1]}</label>
              <Calendar
                selected={checkOutDate}
                onSelect={(date) => {
                  onCheckOut(date);
                  setOpen(false);
                }}
                minDate={checkInDate || minDate}
              />
            </div>
          </div>
        </div>
      }
    />
  );
});

interface SingleDatePopoverProps {
  label: string;
  value: string;
  onSelect: (d: Date) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  minDate?: Date;
}

const SingleDatePopover = React.memo(function SingleDatePopover({
  label,
  value,
  onSelect,
  open,
  setOpen,
  minDate,
}: SingleDatePopoverProps) {
  const defaultMin = React.useMemo(() => new Date(), []);
  const selectedDate = React.useMemo(() => (value ? parseDateLocal(value) : undefined), [value]);

  return (
    <Popover
      align="center"
      isOpen={open}
      onOpenChange={setOpen}
      trigger={
        <div className="w-full">
          <label className={FIELD_LABEL}>{label}</label>
          <div className={FIELD_TRIGGER}>
            <CalendarIcon className={FIELD_ICON} aria-hidden />
            <span className={FIELD_VALUE}>{value ? formatDateEnglishStr(value) : 'Select date'}</span>
          </div>
        </div>
      }
      content={
        <div className="p-1">
          <Calendar
            selected={selectedDate}
            onSelect={(date) => {
              onSelect(date);
              setOpen(false);
            }}
            minDate={minDate ?? defaultMin}
          />
        </div>
      }
    />
  );
});

export function SearchWidget({ onTabChange }: { onTabChange?: (tab: TabType) => void }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('hotels');
  const [isSearching, setIsSearching] = useState(false);

  const handleTabChange = (tab: TabType) => {
    const tabConfig = TABS.find((t) => t.id === tab);
    if (tabConfig?.available) {
      setActiveTab(tab);
      onTabChange?.(tab);
    }
  };

  // Flight State
  const [flightFromCode, setFlightFromCode] = useState('ADD.AIRPORT');
  const [flightToCode, setFlightToCode] = useState('JFK.AIRPORT');
  const [flightFromId, setFlightFromId] = useState('ADD.AIRPORT');
  const [flightToId, setFlightToId] = useState('JFK.AIRPORT');
  const [flightDate, setFlightDate] = useState<string>(formatDateLocal(new Date(Date.now() + 86400000)));
  const [flightReturnDate, setFlightReturnDate] = useState<string>(
    formatDateLocal(new Date(Date.now() + 172800000)),
  );
  const [trav, setTrav] = useState({
    adults: 1,
    children: 0,
    cabinClass: 'ECONOMY' as CabinClass,
  });
  const [flightType, setFlightType] = useState<'ROUNDTRIP' | 'ONEWAY'>('ROUNDTRIP');
  const [orderBy] = useState<'BEST' | 'CHEAPEST' | 'FASTEST'>('BEST');
  const [flightDatesOpen, setFlightDatesOpen] = useState(false);

  // Hotel State
  const [hotelDestination, setHotelDestination] = useState('Addis Ababa, Ethiopia');
  const [hotelLocation, setHotelLocation] = useState<{ dest_id?: string; dest_type?: string }>({
    dest_id: '-603097',
    dest_type: 'city',
  });
  const [hotelCheckIn, setHotelCheckIn] = useState<string>(formatDateLocal(new Date(Date.now() + 86400000)));
  const [hotelCheckOut, setHotelCheckOut] = useState<string>(
    formatDateLocal(new Date(Date.now() + 172800000)),
  );
  const [hotelGuests, setHotelGuests] = useState({ adults: 2, children: 0, rooms: 1 });
  const [hotelDatesOpen, setHotelDatesOpen] = useState(false);

  // Conference State
  const [confLocation, setConfLocation] = useState('Addis Ababa');
  const [confDate, setConfDate] = useState<string>(formatDateLocal(new Date(Date.now() + 86400000)));
  const [confAttendees, setConfAttendees] = useState(50);
  const [confDateOpen, setConfDateOpen] = useState(false);

  // Shuttle State
  const [shuttlePickup, setShuttlePickup] = useState('Bole International Airport');
  const [shuttleDropoff, setShuttleDropoff] = useState('Addis Ababa');
  const [shuttleDate, setShuttleDate] = useState<string>(formatDateLocal(new Date(Date.now() + 86400000)));
  const [shuttleTime, setShuttleTime] = useState('09:00');
  const [shuttleDateOpen, setShuttleDateOpen] = useState(false);

  const swapFlightAirports = () => {
    setFlightFromCode(flightToCode);
    setFlightToCode(flightFromCode);
    setFlightFromId(flightToId);
    setFlightToId(flightFromId);
  };

  const handleSearch = () => {
    if (
      activeTab !== 'flights' &&
      activeTab !== 'hotels' &&
      activeTab !== 'conferences' &&
      activeTab !== 'shuttles'
    )
      return;
    setIsSearching(true);
    if (activeTab === 'flights') {
      const params = new URLSearchParams();
      if (flightFromId) params.append('fromId', flightFromId);
      if (flightToId) params.append('toId', flightToId);
      if (flightFromCode) params.append('fromCode', flightFromCode);
      if (flightToCode) params.append('toCode', flightToCode);
      if (flightDate) params.append('departDate', flightDate);
      if (flightType === 'ROUNDTRIP' && flightReturnDate) params.append('returnDate', flightReturnDate);
      params.append('flightType', flightType);
      params.append('cabinClass', trav.cabinClass);
      params.append('orderBy', orderBy);
      params.append('adults', String(trav.adults || 1));
      params.append('children', String(trav.children || 0));
      router.push(`/flights?${params.toString()}`);
    } else if (activeTab === 'hotels') {
      const params = new URLSearchParams();
      const rawQuery = hotelDestination.trim();
      const queryForApi = rawQuery === 'Addis Ababa, Ethiopia' ? 'Addis Ababa' : rawQuery;
      if (queryForApi) params.append('query', queryForApi);
      const destId =
        hotelLocation.dest_id ?? (queryForApi.toLowerCase() === 'addis ababa' ? '-603097' : undefined);
      const destType =
        hotelLocation.dest_type ?? (queryForApi.toLowerCase() === 'addis ababa' ? 'city' : undefined);
      if (destId) params.append('destId', destId);
      if (destType) params.append('destType', destType);
      if (hotelCheckIn) params.append('checkIn', hotelCheckIn);
      if (hotelCheckOut) params.append('checkOut', hotelCheckOut);
      params.append('adults', hotelGuests.adults.toString());
      params.append('children', hotelGuests.children.toString());
      params.append('rooms', hotelGuests.rooms.toString());
      params.append('sortOrder', 'class_descending');
      router.push(`/hotels?${params.toString()}`);
    } else if (activeTab === 'conferences') {
      const params = new URLSearchParams();
      if (confLocation) params.append('location', confLocation);
      if (confDate) params.append('date', confDate);
      params.append('attendees', confAttendees.toString());
      router.push(`/conferences?${params.toString()}`);
    } else if (activeTab === 'shuttles') {
      const params = new URLSearchParams();
      if (shuttlePickup.trim()) params.append('pickup', shuttlePickup.trim());
      if (shuttleDropoff.trim()) {
        params.append('dropoff', shuttleDropoff.trim());
        params.append('city', shuttleDropoff.trim());
      } else if (shuttlePickup.trim()) {
        params.append('city', shuttlePickup.trim());
      }
      if (shuttleDate) params.append('date', shuttleDate);
      if (shuttleTime) params.append('time', shuttleTime);
      router.push(`/shuttles?${params.toString()}`);
    }
    setTimeout(() => setIsSearching(false), 800);
  };

  const searchButton = (
    <div className="shrink-0">
      <Button
        type="button"
        disabled={isSearching}
        aria-busy={isSearching}
        className="w-full h-10 lg:w-[132px] lg:h-[50px] shrink-0 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold bg-brand-primary hover:bg-teal-700 text-white rounded-xl shadow-md shadow-brand-primary/20 transition-colors disabled:opacity-70"
        onClick={handleSearch}
      >
        {isSearching ? (
          <>
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            …
          </>
        ) : (
          <>
            <Search className="w-4 h-4 shrink-0" aria-hidden />
            Search
          </>
        )}
      </Button>
    </div>
  );

  const renderSearchFields = () => {
    switch (activeTab) {
      case 'flights':
        return (
          <div className="space-y-4 w-full">
            <div
              className="inline-flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1"
              role="group"
              aria-label="Trip type"
            >
              {(['ROUNDTRIP', 'ONEWAY'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFlightType(type)}
                  aria-pressed={flightType === type}
                  className={cn(
                    'px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                    flightType === type
                      ? 'bg-white dark:bg-slate-900 text-brand-primary shadow-sm'
                      : 'text-gray-600 dark:text-slate-300 hover:text-brand-primary',
                  )}
                >
                  {type === 'ROUNDTRIP' ? 'Round trip' : 'One way'}
                </button>
              ))}
            </div>

            <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
                <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-1 lg:col-span-3 relative">
                    <LocationInput
                      label="From"
                      placeholder="City or airport"
                      value={flightFromCode}
                      onChange={setFlightFromCode}
                      onSelectLocation={(loc) => setFlightFromId(loc.id || loc.code || loc.iata_code)}
                      api="flights"
                      className={LOCATION_FIELD}
                    />
                    <button
                      type="button"
                      onClick={swapFlightAirports}
                      className="hidden sm:flex absolute z-10 right-[-14px] top-[34px] w-8 h-8 items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-600 shadow-sm text-gray-500 hover:text-brand-primary hover:border-brand-primary/40"
                      aria-label="Swap airports"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="sm:col-span-1 lg:col-span-3">
                    <LocationInput
                      label="To"
                      placeholder="City or airport"
                      value={flightToCode}
                      onChange={setFlightToCode}
                      onSelectLocation={(loc) => setFlightToId(loc.id || loc.code || loc.iata_code)}
                      api="flights"
                      dropdownAlign="right"
                      className={LOCATION_FIELD}
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    {flightType === 'ROUNDTRIP' ? (
                      <DualDatePopover
                        checkIn={flightDate}
                        checkOut={flightReturnDate}
                        onCheckIn={(date) => setFlightDate(formatDateLocal(date))}
                        onCheckOut={(date) => setFlightReturnDate(formatDateLocal(date))}
                        open={flightDatesOpen}
                        setOpen={setFlightDatesOpen}
                        labels={['Departure', 'Return']}
                      />
                    ) : (
                      <SingleDatePopover
                        label="Departure"
                        value={flightDate}
                        onSelect={(date) => setFlightDate(formatDateLocal(date))}
                        open={flightDatesOpen}
                        setOpen={setFlightDatesOpen}
                      />
                    )}
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className={FIELD_LABEL}>Travelers & class</label>
                    <TravelerCabinSelector value={trav} onChange={setTrav} />
                  </div>
                </div>
                {searchButton}
              </div>
          </div>
        );

      case 'hotels':
        return (
          <div className="flex flex-col lg:flex-row gap-2.5 sm:gap-3 lg:items-end w-full">
            <div className="flex-1 min-w-0 grid grid-cols-2 lg:grid-cols-9 gap-2.5 sm:gap-3 items-end">
              <div className="col-span-2 lg:col-span-4">
                <LocationInput
                  label="Destination"
                  placeholder="e.g. Addis Ababa, Ethiopia"
                  value={hotelDestination}
                  onChange={(val) => {
                    setHotelDestination(val);
                    setHotelLocation({});
                  }}
                  onSelectLocation={(loc) => {
                    setHotelLocation({ dest_id: loc.dest_id, dest_type: loc.dest_type });
                    setHotelDestination(loc.name ?? loc.label ?? hotelDestination);
                    if (loc.dest_id != null && loc.dest_type != null) {
                      const params = new URLSearchParams();
                      params.set('query', (loc.name ?? loc.label ?? hotelDestination).trim() || 'Addis Ababa');
                      params.set('destId', String(loc.dest_id));
                      params.set('destType', String(loc.dest_type));
                      params.set('checkIn', hotelCheckIn);
                      params.set('checkOut', hotelCheckOut);
                      params.append('adults', String(hotelGuests.adults));
                      params.append('children', String(hotelGuests.children));
                      params.append('rooms', String(hotelGuests.rooms));
                      params.append('sortOrder', 'class_descending');
                      setIsSearching(true);
                      router.push(`/hotels?${params.toString()}`);
                      setTimeout(() => setIsSearching(false), 800);
                    }
                  }}
                  api="hotels"
                  clearable
                  onClear={() => {
                    setHotelDestination('');
                    setHotelLocation({});
                  }}
                  icon={<MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
                  className={LOCATION_FIELD}
                />
              </div>
              <div className="col-span-1 lg:col-span-3">
                <DualDatePopover
                  checkIn={hotelCheckIn}
                  checkOut={hotelCheckOut}
                  onCheckIn={(date) => setHotelCheckIn(formatDateLocal(date))}
                  onCheckOut={(date) => setHotelCheckOut(formatDateLocal(date))}
                  open={hotelDatesOpen}
                  setOpen={setHotelDatesOpen}
                />
              </div>
              <div className="col-span-1 lg:col-span-2">
                <label className={FIELD_LABEL}>Guests</label>
                <Popover
                  trigger={
                    <div className={cn(FIELD_TRIGGER, 'cursor-pointer')}>
                      <User className={FIELD_ICON} aria-hidden />
                      <span className={cn(FIELD_VALUE, 'sm:hidden')}>
                        {hotelGuests.rooms} Rm, {hotelGuests.adults + hotelGuests.children} Guest
                        {hotelGuests.adults + hotelGuests.children !== 1 ? 's' : ''}
                      </span>
                      <span className={cn(FIELD_VALUE, 'hidden sm:inline')}>
                        {hotelGuests.rooms} Room{hotelGuests.rooms !== 1 ? 's' : ''},{' '}
                        {hotelGuests.adults + hotelGuests.children} Guest
                        {hotelGuests.adults + hotelGuests.children !== 1 ? 's' : ''}
                      </span>
                    </div>
                  }
                  content={
                    <div className="p-2 min-w-[260px]">
                      <GuestSelector
                        adults={hotelGuests.adults}
                        children={hotelGuests.children}
                        rooms={hotelGuests.rooms}
                        onChange={(adults, children, rooms) => setHotelGuests({ adults, children, rooms })}
                        contentOnly
                      />
                    </div>
                  }
                />
              </div>
            </div>
            {searchButton}
          </div>
        );

      case 'conferences':
        return (
          <div className="flex flex-col lg:flex-row gap-2.5 sm:gap-3 lg:items-end w-full">
            <div className="flex-1 min-w-0 grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3 items-end">
              <div className="col-span-2 lg:col-span-5">
                <LocationInput
                  label="Location"
                  placeholder="City or venue area"
                  value={confLocation}
                  onChange={setConfLocation}
                  api="hotels"
                  clearable
                  onClear={() => setConfLocation('')}
                  icon={<MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
                  className={LOCATION_FIELD}
                />
              </div>
              <div className="col-span-1 lg:col-span-4">
                <SingleDatePopover
                  label="Event date"
                  value={confDate}
                  onSelect={(date) => setConfDate(formatDateLocal(date))}
                  open={confDateOpen}
                  setOpen={setConfDateOpen}
                />
              </div>
              <div className="col-span-1 lg:col-span-3">
                <label className={FIELD_LABEL}>Attendees</label>
                <Popover
                  trigger={
                    <div className={cn(FIELD_TRIGGER, 'cursor-pointer')}>
                      <Users className={FIELD_ICON} aria-hidden />
                      <span className={FIELD_VALUE}>
                        {confAttendees} guest{confAttendees !== 1 ? 's' : ''}
                      </span>
                    </div>
                  }
                  content={
                    <div className="p-3 min-w-[260px] space-y-3">
                      <Counter
                        label="Attendees"
                        subLabel="Min. 10 · Max. 5,000"
                        value={confAttendees}
                        min={10}
                        max={5000}
                        onChange={setConfAttendees}
                      />
                      <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                        <button
                          type="button"
                          className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                          onClick={() => setConfAttendees((n) => Math.max(10, n - 10))}
                          aria-label="Decrease by 10"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="flex-1 text-center text-sm font-semibold text-gray-900 tabular-nums">
                          {confAttendees}
                        </span>
                        <button
                          type="button"
                          className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                          onClick={() => setConfAttendees((n) => Math.min(5000, n + 10))}
                          aria-label="Increase by 10"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  }
                />
              </div>
            </div>
            {searchButton}
          </div>
        );

      case 'shuttles':
        return (
          <div className="flex flex-col gap-3 w-full">
            <div className="flex flex-col lg:flex-row gap-2.5 sm:gap-3 lg:items-end w-full">
              <div className="flex-1 min-w-0 grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3 items-end">
                <div className="col-span-1 lg:col-span-3">
                  <label className={FIELD_LABEL} htmlFor="shuttle-pickup">
                    Pick-up
                  </label>
                  <div className={FIELD_TRIGGER}>
                    <MapPin className={FIELD_ICON} aria-hidden />
                    <input
                      id="shuttle-pickup"
                      type="text"
                      value={shuttlePickup}
                      onChange={(e) => setShuttlePickup(e.target.value)}
                      placeholder="Airport or hotel"
                      className="flex-1 min-w-0 bg-transparent text-gray-900 dark:text-slate-100 font-medium text-xs sm:text-sm outline-none placeholder:text-gray-400"
                    />
                  </div>
                </div>
                <div className="col-span-1 lg:col-span-3">
                  <label className={FIELD_LABEL} htmlFor="shuttle-dropoff">
                    Drop-off
                  </label>
                  <div className={FIELD_TRIGGER}>
                    <MapPin className={FIELD_ICON} aria-hidden />
                    <input
                      id="shuttle-dropoff"
                      type="text"
                      value={shuttleDropoff}
                      onChange={(e) => setShuttleDropoff(e.target.value)}
                      placeholder="Destination"
                      className="flex-1 min-w-0 bg-transparent text-gray-900 dark:text-slate-100 font-medium text-xs sm:text-sm outline-none placeholder:text-gray-400"
                    />
                  </div>
                </div>
                <div className="col-span-1 lg:col-span-3">
                  <SingleDatePopover
                    label="Date"
                    value={shuttleDate}
                    onSelect={(date) => setShuttleDate(formatDateLocal(date))}
                    open={shuttleDateOpen}
                    setOpen={setShuttleDateOpen}
                  />
                </div>
                <div className="col-span-1 lg:col-span-3">
                  <label className={FIELD_LABEL} htmlFor="shuttle-time">
                    Time
                  </label>
                  <div className={cn(FIELD_TRIGGER, 'relative')}>
                    <Clock className={FIELD_ICON} aria-hidden />
                    <span className={cn(FIELD_VALUE, 'pointer-events-none')}>
                      {formatTimeDisplay(shuttleTime)}
                    </span>
                    <input
                      id="shuttle-time"
                      type="time"
                      value={shuttleTime}
                      onChange={(e) => setShuttleTime(e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                      aria-label="Pick-up time"
                    />
                  </div>
                </div>
              </div>
              {searchButton}
            </div>

            {/* Ride-Hailing Partners Strip (RIDE, FERES, YANGO) */}
            <div className="pt-2 border-t border-gray-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="font-semibold text-gray-600 dark:text-slate-400">
                  Trusted ride-hailing partners:
                </span>
                <div className="flex items-center gap-2.5">
                  <Link href="/shuttles?mode=rides" title="RIDE - Call 8294">
                    <RideLogo className="h-6 sm:h-7 w-auto hover:opacity-90 transition-opacity" />
                  </Link>
                  <Link href="/shuttles?mode=rides" title="FERES - Call 6090">
                    <FeresLogo className="h-6 sm:h-7 w-auto hover:opacity-90 transition-opacity" />
                  </Link>
                  <Link href="/shuttles?mode=rides" title="Yango - Book via app">
                    <YangoLogo className="h-5 sm:h-6 w-auto hover:opacity-90 transition-opacity" />
                  </Link>
                </div>
              </div>

              <Link
                href="/shuttles?mode=rides"
                className="font-bold text-brand-primary hover:text-teal-700 dark:hover:text-teal-400 transition-colors inline-flex items-center gap-1"
              >
                <span>Compare ride fares & hotlines</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35, duration: 0.4 }}
      className="w-full max-w-5xl mx-auto relative z-50 mb-2 sm:mb-6 md:mb-10"
    >
      <div
        role="search"
        aria-label="Search flights, hotels, conferences, and shuttles"
        className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl md:rounded-3xl shadow-[0_12px_36px_rgba(15,23,42,0.18)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] ring-1 ring-white/40 dark:ring-slate-700 overflow-visible"
      >
        <div className="grid grid-cols-4 sm:flex sm:items-center gap-1 sm:gap-2 p-1.5 sm:px-6 sm:pt-3.5 sm:pb-0 bg-slate-100/80 dark:bg-slate-800/70 sm:bg-transparent border-b border-gray-200/70 dark:border-slate-700 rounded-t-2xl md:rounded-t-3xl">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              disabled={!tab.available}
              aria-pressed={activeTab === tab.id}
              aria-disabled={!tab.available}
              className={cn(
                'flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-0.5 py-1.5 sm:px-4 sm:py-2.5 text-[10.5px] sm:text-sm font-semibold transition-all duration-200 relative whitespace-nowrap rounded-xl sm:rounded-b-none sm:rounded-t-xl sm:-mb-px min-w-0',
                activeTab === tab.id
                  ? 'text-white bg-brand-primary shadow-xs sm:shadow-none'
                  : tab.available
                    ? 'text-gray-600 dark:text-slate-300 hover:text-brand-primary hover:bg-white/70 dark:hover:bg-slate-800'
                    : 'text-gray-400 dark:text-slate-500 cursor-not-allowed',
              )}
            >
              <tab.icon
                className={cn(
                  'w-4 h-4 shrink-0',
                  activeTab === tab.id
                    ? 'text-white'
                    : tab.available
                      ? 'text-gray-500 dark:text-slate-400'
                      : 'text-gray-400 dark:text-slate-500',
                )}
              />
              <span className="max-w-full leading-none sm:leading-normal">{tab.label}</span>
              {activeTab === tab.id && (
                <motion.div
                  layoutId="activeTab"
                  className="hidden sm:block absolute bottom-0 left-0 right-0 h-0.5 bg-brand-primary rounded-t-full"
                  initial={false}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              )}
            </button>
          ))}
        </div>

        <div className="p-3 sm:p-5 md:p-6">{renderSearchFields()}</div>
      </div>
    </motion.div>
  );
}
