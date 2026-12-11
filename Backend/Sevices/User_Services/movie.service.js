import { StatusCodes } from "http-status-codes";
import prisma from "../../index.js";
import { assertFound, ServiceError } from "../../utils/serviceError.js";



const bad = (msg) => new ServiceError(msg, StatusCodes.BAD_REQUEST);
const conflict = (msg) => new ServiceError(msg, StatusCodes.CONFLICT);


const holdMinutes = () => Number(process.env.HOLD_TIME) || 5;
const maxSeats = () => Number(process.env.MAX_SELECTABLE_SEATS) || 10;




export const lockMovieSeats = async (tx, { selectedSeats, sessionId }) => {
  const ids = [
    ...new Set(Array.isArray(selectedSeats) ? selectedSeats : []),
  ].sort();
  if (ids.length < 1 || ids.length > maxSeats()) {
    throw bad(`Select between 1 and ${maxSeats()} seats`);
  }

  const now = new Date();
  const lockedUntil = new Date(now.getTime() + holdMinutes() * 60 * 1000);

  const session = await tx.session.findUnique({
    where: { id: sessionId },
    select: {
      registrationStatus: true,
      regStartdateTime: true,
      regEndDateTime: true,
      startDateTime: true,
    },
  });
  assertFound(session, "Session not found");

  if (
    session.registrationStatus !== "OPEN" ||
    now < session.regStartdateTime ||
    now > session.regEndDateTime ||
    now >= session.startDateTime
  ) {
    throw conflict("Booking is closed for this showtime");
  }

  const seats = await tx.sessionSeat.findMany({
    where: { id: { in: ids }, sessionId, seatDetail: { isActive: true } },
    select: {
      id: true,
      sessionCategoryPrice: {
        select: { id: true, alias: true, price: true },
      },
    },
  });
  if (seats.length !== ids.length) {
    throw conflict("Selected seats don't belong to this showtime");
  }

  
  const claimed = await tx.sessionSeat.updateMany({
    where: {
      id: { in: ids },
      sessionId,
      OR: [
        { status: "AVAILABLE" },
        { status: "LOCKED", lockedUntil: { lt: now } },
      ],
    },
    data: { status: "LOCKED", lockedUntil },
  });
  if (claimed.count !== ids.length) {
    throw conflict("Some seats were just taken. Please choose again.");
  }

  
  const totalPaise = seats.reduce(
    (sum, s) => sum + Math.round(Number(s.sessionCategoryPrice.price) * 100),
    0,
  );

  return { ids, lockedUntil, totalPaise };
};






export const bookMovieSeats = async (
  tx,
  { userId, sessionId, seatIds, lockedUntil },
) => {
  const now = new Date();
  const holdToken = new Date(lockedUntil);

  const session = await tx.session.findUnique({
    where: { id: sessionId },
    select: { startDateTime: true },
  });
  assertFound(session, "Session not found");
  if (now >= session.startDateTime) {
    throw conflict("This showtime has already started");
  }

  const seats = await tx.sessionSeat.findMany({
    where: { id: { in: seatIds }, sessionId, seatDetail: { isActive: true } },
    select: {
      id: true,
      sessionCategoryPrice: {
        select: { id: true, alias: true, price: true },
      },
    },
  });
  if (seats.length !== seatIds.length) {
    throw conflict("Selected seats don't belong to this showtime");
  }

  const totalPaise = seats.reduce(
    (sum, s) => sum + Math.round(Number(s.sessionCategoryPrice.price) * 100),
    0,
  );
  const totalAmount = totalPaise / 100;

  const booking = await tx.booking.create({
    data: {
      userId,
      sessionId,
      status: "CONFIRMED",
      totalAmount,
      totalCount: seatIds.length,
      ticket: {
        create: seats.map((s) => ({
          sessionCategoryPriceId: s.sessionCategoryPrice.id,
          unitPrice: s.sessionCategoryPrice.price,
          status: "CONFIRMED",
          sessionSeatId: s.id,
        })),
      },
    },
    select: { id: true },
  });

  
  const claimed = await tx.sessionSeat.updateMany({
    where: {
      id: { in: seatIds },
      sessionId,
      OR: [
        { status: "LOCKED", lockedUntil: holdToken }, 
        { status: "AVAILABLE" }, 
        { status: "LOCKED", lockedUntil: { lt: now } }, 
      ],
    },
    data: { status: "BOOKED", bookingId: booking.id, lockedUntil: null },
  });
  if (claimed.count !== seatIds.length) {
    throw conflict("Some seats were just taken by another customer");
  }

  
  const lines = new Map();
  for (const s of seats) {
    const c = s.sessionCategoryPrice;
    const line = lines.get(c.id) || {
      sessionCategoryPriceId: c.id,
      alias: c.alias,
      unitPrice: Number(c.price),
      quantity: 0,
      subtotal: 0,
    };
    line.quantity += 1;
    line.subtotal += Number(c.price);
    lines.set(c.id, line);
  }

  return {
    bookingId: booking.id,
    orderLines: [...lines.values()],
    totalCount: seatIds.length,
    totalAmount,
  };
};



export const releaseMovieSeats = (seatIds, lockedUntil) =>
  prisma.sessionSeat.updateMany({
    where: {
      id: { in: seatIds },
      status: "LOCKED",
      lockedUntil: new Date(lockedUntil),
      bookingId: null,
    },
    data: { status: "AVAILABLE", lockedUntil: null },
  });
