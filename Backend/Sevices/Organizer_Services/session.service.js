import { StatusCodes } from "http-status-codes";
import { ServiceError } from "../../utils/serviceError.js";

const assertValidDates = (start, end, regStart, regEnd, prefix = "") => {
  if (end <= start || regEnd <= regStart || regEnd > start) {
    throw new ServiceError(
      `${prefix}invalid dates: session must end after it starts, and registration must close before the session starts`,
      StatusCodes.BAD_REQUEST,
    );
  }
};

// create
export const validateSessions = (sessionsInput) => {
  if (!Array.isArray(sessionsInput) || sessionsInput.length === 0) {
    throw new ServiceError(
      "at least one session is required",
      StatusCodes.BAD_REQUEST,
    );
  }

  return sessionsInput.map((s, i) => {
    const {
      subVenueId,
      startDateTime,
      endDateTime,
      regStartdateTime,
      regEndDateTime,
    } = s;

    if (
      !subVenueId ||
      !startDateTime ||
      !endDateTime ||
      !regStartdateTime ||
      !regEndDateTime
    ) {
      throw new ServiceError(
        `session ${i}: required info not found`,
        StatusCodes.BAD_REQUEST,
      );
    }

    const start = new Date(startDateTime);
    const end = new Date(endDateTime);
    const regStart = new Date(regStartdateTime);
    const regEnd = new Date(regEndDateTime);
    assertValidDates(start, end, regStart, regEnd, `session ${i}: `);

    return { subVenueId, start, end, regStart, regEnd };
  });
};

export const getUniqueSubVenueIds = (validated) => [
  ...new Set(validated.map((v) => v.subVenueId)),
];

export const assertSubVenuesFound = (count, ids) => {
  if (count !== ids.length) {
    throw new ServiceError(
      "one or more subVenues not found",
      StatusCodes.NOT_FOUND,
    );
  }
};

// create data
export const buildSessionData = (eventId, v) => ({
  eventId,
  subVenueId: v.subVenueId,
  startDateTime: v.start,
  endDateTime: v.end,
  regStartdateTime: v.regStart,
  regEndDateTime: v.regEnd,
});

// update
export const buildSessionUpdateData = (body, session) => {
  const {
    subVenueId,
    startDateTime,
    endDateTime,
    regStartdateTime,
    regEndDateTime,
    registrationStatus,
  } = body;

  const start = startDateTime ? new Date(startDateTime) : session.startDateTime;
  const end = endDateTime ? new Date(endDateTime) : session.endDateTime;
  const regStart = regStartdateTime
    ? new Date(regStartdateTime)
    : session.regStartdateTime;
  const regEnd = regEndDateTime
    ? new Date(regEndDateTime)
    : session.regEndDateTime;

  assertValidDates(start, end, regStart, regEnd);

  return {
    ...(subVenueId && { subVenueId }),
    startDateTime: start,
    endDateTime: end,
    regStartdateTime: regStart,
    regEndDateTime: regEnd,
    ...(registrationStatus && { registrationStatus }),
  };
};

// ================= venue / sub venue availability =================

// sessions in these states hold their time slot (cancelled and closed ones do not)
export const SLOT_HOLDING_STATUSES = ["DRAFTED", "PUBLISHED", "ACTIVE"];

// optional gap between two sessions in the same sub venue (SESSION_BUFFER_MINUTES in .env, default 0)
const bufferMs = () =>
  (Number(process.env.SESSION_BUFFER_MINUTES) || 0) * 60 * 1000;

const showTime = (d) =>
  new Date(d).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

// two slots clash when each one starts before the other one ends
const clashes = (aStart, aEnd, bStart, bEnd, gap = 0) =>
  aStart.getTime() < bEnd.getTime() + gap &&
  aEnd.getTime() > bStart.getTime() - gap;

// "saved sessions that overlap [start, end)"
const overlapFilter = (start, end) => {
  const gap = bufferMs();
  return {
    status: { in: SLOT_HOLDING_STATUSES },
    startDateTime: { lt: new Date(end.getTime() + gap) },
    endDateTime: { gt: new Date(start.getTime() - gap) },
  };
};

// Throws a 409 if any slot is already taken.
// slots: [{ subVenueId, start, end }]  (the output of validateSessions works as is)
// Call it inside the same transaction that saves the sessions.
export const assertSlotsFree = async (db, slots, { excludeSessionId } = {}) => {
  const gap = bufferMs();
  const label = (i) => (slots.length > 1 ? `session ${i + 1}: ` : "");

  // 1. the slots in this request must not overlap each other
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (
        a.subVenueId === b.subVenueId &&
        clashes(a.start, a.end, b.start, b.end, gap)
      ) {
        throw new ServiceError(
          `session ${i + 1} and session ${j + 1} overlap in the same sub venue`,
          StatusCodes.CONFLICT,
        );
      }
    }
  }

  // 2. each slot against the sessions that are already saved
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const clash = await db.session.findFirst({
      where: {
        subVenueId: s.subVenueId,
        ...(excludeSessionId && { id: { not: excludeSessionId } }),
        ...overlapFilter(s.start, s.end),
      },
      orderBy: { startDateTime: "asc" },
      select: { startDateTime: true, endDateTime: true },
    });

    if (clash) {
      // venues can be shared by organizers, so only the time is shown, never the event
      throw new ServiceError(
        `${label(i)}this sub venue is already booked from ${showTime(clash.startDateTime)} to ${showTime(clash.endDateTime)}`,
        StatusCodes.CONFLICT,
      );
    }
  }
};

// Every sub venue of a venue, marked available or not for the given time slot.
// Without a valid slot every sub venue is returned as available.
export const getVenueAvailability = async (
  db,
  { venueId, start, end, excludeSessionId },
) => {
  const subVenues = await db.subVenue.findMany({
    where: { venueId, venue: { isDeleted: false } },
    orderBy: { subVenueName: "asc" },
  });

  const s = start ? new Date(start) : null;
  const e = end ? new Date(end) : null;
  const hasSlot =
    s && e && !Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s;

  if (!hasSlot || subVenues.length === 0) {
    return subVenues.map((sv) => ({ ...sv, available: true, conflicts: [] }));
  }

  const busy = await db.session.findMany({
    where: {
      subVenueId: { in: subVenues.map((sv) => sv.id) },
      ...(excludeSessionId && { id: { not: excludeSessionId } }),
      ...overlapFilter(s, e),
    },
    select: { subVenueId: true, startDateTime: true, endDateTime: true },
    orderBy: { startDateTime: "asc" },
  });

  const bySubVenue = new Map();
  for (const b of busy) {
    const list = bySubVenue.get(b.subVenueId) || [];
    list.push({ startDateTime: b.startDateTime, endDateTime: b.endDateTime });
    bySubVenue.set(b.subVenueId, list);
  }

  return subVenues.map((sv) => {
    const conflicts = bySubVenue.get(sv.id) || [];
    return { ...sv, available: conflicts.length === 0, conflicts };
  });
};

// The database constraint (session_no_overlap) is the last line of defence when two
// organizers save the same slot at the same moment. This turns its error into a normal 409.
export const toSlotConflict = (err) =>
  /session_no_overlap|exclusion constraint|23P01/i.test(
    `${err?.message ?? ""} ${err?.code ?? ""}`,
  )
    ? new ServiceError(
        "This time slot was just booked by someone else. Please pick another.",
        StatusCodes.CONFLICT,
      )
    : err;
