import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import { slotService } from '../../services/domainServices';
import {
  formatKarachiDate,
  getEarliestAllowedDate,
  isDateWithinAdvanceRule
} from '../../utils/dateTime';
import { Alert, EmptyState, LoadingState } from '../common/UIPrimitives';

export default function SlotPicker({ selectedDate, selectedSlot, onSelectDate, onSelectSlot, minAdvanceDays = 15 }) {
  const earliestDate = getEarliestAllowedDate(minAdvanceDays);
  const [slots, setSlots] = useState([]);
  const [scheduleConfigured, setScheduleConfigured] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchSlots = useCallback(async (date) => {
    if (!date) return;
    setLoading(true);
    setError(null);
    try {
      const res = await slotService.getAvailableSlots(date);
      setSlots(res.slots || []);
      setScheduleConfigured(res.scheduleConfigured);
    } catch (err) {
      setSlots([]);
      setScheduleConfigured(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedDate) {
      fetchSlots(selectedDate);
    }
  }, [selectedDate, fetchSlots]);

  const advanceValid = selectedDate ? isDateWithinAdvanceRule(selectedDate, minAdvanceDays) : true;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 items-end">
        <div>
          <label htmlFor="nikah-date" className="block text-sm font-medium text-slate-800 mb-1.5">
            Select Nikah Date (Asia/Karachi) <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              id="nikah-date"
              type="date"
              min={earliestDate}
              value={selectedDate}
              onChange={(e) => {
                onSelectDate(e.target.value);
                onSelectSlot(null);
              }}
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-mosque-emerald"
            />
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
          Earliest standard date: <strong>{formatKarachiDate(earliestDate)}</strong> ({minAdvanceDays}-calendar-day advance rule).
          Exceptions require Admin approval.
        </div>
      </div>

      {!advanceValid && selectedDate && (
        <Alert type="warning" title="15-Calendar-Day Advance Rule">
          The selected date is earlier than the {minAdvanceDays}-calendar-day minimum advance booking requirement.
          Standard applicants must choose {earliestDate} or later.
        </Alert>
      )}

      {selectedDate && advanceValid && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-mosque-emerald" />
              30-Minute Slots for {formatKarachiDate(selectedDate)}
            </h3>
            <span className="text-xs text-slate-500">1 booking per slot</span>
          </div>

          {loading && <LoadingState message="Checking live slot availability..." />}

          {error && (
            <Alert type="error" title="Could not load slots" onRetry={() => fetchSlots(selectedDate)}>
              {error}
            </Alert>
          )}

          {!loading && !error && slots.length === 0 && (
            <EmptyState
              title={scheduleConfigured === false ? 'Mosque schedule is not configured' : 'No slots available for this date'}
              description={
                scheduleConfigured === false
                  ? 'An Admin must enter the approved weekly operating hours before appointments can be booked.'
                  : 'This date may be closed, a configured holiday, or outside active weekly mosque operating hours.'
              }
            />
          )}

          {!loading && !error && slots.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {slots.map((slot) => {
                const isAvailable = slot.status === 'Available';
                const isSelected = selectedSlot?.startTime === slot.startTime;
                return (
                  <button
                    key={slot.startTime}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => onSelectSlot(slot)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-mosque-emerald bg-mosque-emerald text-white ring-2 ring-mosque-emerald/30'
                        : isAvailable
                        ? 'border-slate-200 bg-white hover:border-mosque-emerald text-slate-800'
                        : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      {slot.startTime} – {slot.endTime}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                      {slot.status}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
