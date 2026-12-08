export const days = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const;
export type TimeSlot = { day: string; start: string; end: string };

export function parseAvailability(input: unknown): TimeSlot[] | null {
  if (!Array.isArray(input) || !input.length || input.length > 14) return null;
  const slots: TimeSlot[] = [];
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  for (const entry of input) {
    if (!entry || !days.includes(entry.day) || typeof entry.start !== "string" || typeof entry.end !== "string"
      || !clock.test(entry.start) || !clock.test(entry.end) || entry.start >= entry.end) return null;
    if (slots.some(slot => slot.day === entry.day && slot.start < entry.end && entry.start < slot.end)) return null;
    slots.push({ day: entry.day, start: entry.start, end: entry.end });
  }
  return slots;
}

export function describeSlot(slot: TimeSlot) {
  return `${slot.day} ${slot.start}–${slot.end}`;
}
