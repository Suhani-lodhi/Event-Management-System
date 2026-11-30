import prisma from "../../index.js";
import { assertFound, sendError, ServiceError } from "../../utils/serviceError.js";
import { bad, conflict } from "./booking.service.js";


const HOLD_MINUTES = process.env.HOLD_TIME;
const MAX_SEATS = process.env.MAX_SELECTABLE_SEATS;

const invalid = (message) => Object.assign(new Error(message), { status: 400 });   



const payForMovieSeatService = async ({ selectedSeats, sessionId, userId }) => {
  assertFound(userId, "userId not found");
  assertFound(sessionId, "sessionId not found");

  const ids = [...new Set(Array.isArray(selectedSeats) ? selectedSeats : [])].sort();
  if (ids.length < 1 || ids.length > MAX_SEATS) {
    throw invalid(`Select between 1 and ${MAX_SEATS} seats`);
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const lockedUntil = new Date(now.getTime() + HOLD_MINUTES * 60 * 1000);


    const session = await tx.session.findUnique({
      where: { id: sessionId },
      select: { registrationStatus: true, regStartdateTime: true, regEndDateTime: true, startDateTime: true },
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
      select: { id: true },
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

    return { seatIds: ids, lockedUntil };
  });
};


const confirmBooking = async ({selectedSeats, sessionId, userId}) =>{
      assertFound(userId, "userId not found");
  assertFound(sessionId, "sessionId not found");

   const ids = [...new Set(Array.isArray(selectedSeats) ? selectedSeats : [])].sort();
  if (ids.length < 1 || ids.length > MAX_SEATS) {
    throw invalid(`Select between 1 and ${MAX_SEATS} seats`);
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date();



    const session = await tx.session.findUnique({
      where: { id: sessionId },
      select: { registrationStatus: true, regStartdateTime: true, regEndDateTime: true, startDateTime: true },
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
        lockedUntil: true,
        sessionCategoryPrice: {
            select: {
                id: true,
                price: true
            }
        } 
    },
    });
    if (seats.length !== ids.length) {
      throw conflict("Selected seats don't belong to this showtime");
    }

    const totalPaise = seats.reduce(
  (sum, seat) => sum + Math.round(Number(seat.sessionCategoryPrice.price) * 100),
  0
);
const totalAmount = totalPaise / 100;     
    const ticketData = [];
    seats.map((s) =>{
        if(s.lockedUntil < now){
            throw conflict("Time expired for this booking");
        }
        ticketData.push({
          sessionCategoryPriceId: s.sessionCategoryPrice.id,
          unitPrice: s.sessionCategoryPrice.price,
          status: 'CONFIRMED',
          sessionSeatId: s.id
        })
    })


    const booking = await tx.booking.create({
        data: {
          sessionId,
        userId,
        totalCount: ids.length,
        totalAmount,
        status: 'CONFIRMED',
        ticket: { create: ticketData },

        },
        select: { id: true,},

    })

    // seats.map(async (s) => {
        
    //        const tickets = await prisma.tickets.create({
    //         data: {
    //               bookingId: booking.id,
    //               sessionCategoryPriceId: s.sessionCategoryPrice.id,
    //               unitPrice: s.sessionCategoryPrice.price,
    //               status: 'CONFIRMED',
    //               sessionSeatId: s.id
    //         }
    //        })
    // })


    const claimed = await tx.sessionSeat.updateMany({
      where: {
        id: { in: ids },
        sessionId,
        status: "LOCKED", 
        lockedUntil: { gt : now } 
    
      },
      data: { status: "BOOKED", bookingId: booking.id, lockedUntil: null },
    });


    if (claimed.count !== ids.length) {
      throw conflict("Some seats were just taken. Please choose again.");
    }

    return { bookingId: booking.id };
  });

}

// const cancelMovieBookingService = async (bookingId, userId) => {


//     assertFound(bookingId, "Booking Id not found")
//     assertFound(userId, "User id not found");

//   const claimed = await prisma.$transaction(async (tx) =>{

//    const booking = await tx.booking.findFirst({
//       where: { id: bookingId, userId },                        
//       select: {
//         id: true,
//         status: true,
//         paymentRef: true,
//         totalAmount: true,
//         totalCount: true,
//         session: {
//           select: { startDateTime: true, event: { select: { settings: true } } },
//         },
//         ticket: {
//           select: { id: true, status: true, unitPrice: true, attended: true, sessionSeatId: true },
//         },
//       },
//     });

//     assertFound(booking, "Booking not found")

//     const now = new Date();
//     const cancelDate = now + (3 * 60 * 60 * 1000)
//     if(cancelDate<startDateTime){
//       throw conflict("The booking cancellation time has been expired");
//     }

//     const sessionSeatIds =  booking.tickets.map((t) => t.sessionSeatId);
//     const ticketIds = booking.tickets.map((t) => t.id);

//     const refundedAmount = (booking.session.event.settings.refundPercentage/100) * booking.totalAmount;

//     const cancellation = await tx.cancellation.create({
//       bookingId: booking.id,
//       userId,
//       ticketCount: booking.totalCount,
//       refundAmount: refundedAmount,
//     })
    
//     if(!cancellation){
//       throw conflict("Cancellation cannot done");
//     }

//     await tx.booking.update({
//       where: {id: bookingId, userId},
//       data: {
//         status: 'CANCELLED',
//         cancellationId: cancellation.id
//       }
//     })
//     await tx.tickets.update({
//       where: {id: {in: ticketIds}, bookingId},
//       data: {
//         status: 'CANCELLED',
//         cancellationId: cancellation.id
//       }
//     })
//     await tx.sessionSeat.update({
//       where: {id: {id: sessionSeatIds}},
//       data: {
//         status: 'AVAILABLE'
//       }
//     })

//     return {
//       success: "cancelled Successfully",
//       totalCancelled: cancellation.ticketCount,
//       refund: refundedAmount
//     }
    
//   })

//   return {claimed}

// }

const CANCEL_CUTOFF_MS = 3 * 60 * 60 * 1000;   
const cancelMovieBookingService = async (bookingId, userId) => {
  assertFound(bookingId, "Booking Id not found");
  assertFound(userId, "User id not found");

  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, userId },                     
      select: {
        id: true,
        status: true,
        paymentRef: true,
        session: {
          select: { startDateTime: true, event: { select: { settings: true } } },
        },
        ticket: {                                            
          select: { id: true, status: true, unitPrice: true, attended: true, sessionSeatId: true },
        },
      },
    });
    assertFound(booking, "Booking not found");

    if (booking.status !== "CONFIRMED") {
      throw conflict("This booking can't be cancelled");
    }

    const policy = booking.session.event.settings?.booking ?? {};
    if (!policy.cancellationAllowed) {
      throw conflict("Cancellation is not allowed for this booking");
    }

    if (Date.now() + CANCEL_CUTOFF_MS > booking.session.startDateTime.getTime()) {
      throw conflict("The booking cancellation time has expired");
    }

    const active = booking.ticket.filter((t) => t.status === "CONFIRMED");
    if (active.length === 0) throw conflict("There are no tickets left to cancel");
    if (active.some((t) => t.attended)) {
      throw conflict("Tickets that have already been used can't be cancelled");
    }

    const ticketIds = active.map((t) => t.id);
    const sessionSeatIds = active.map((t) => t.sessionSeatId).filter(Boolean);

    const percent = policy.refundAllowed ? Number(policy.refundPercentage ?? 0) : 0;
    const paise = active.reduce((sum, t) => sum + Math.round(Number(t.unitPrice) * 100), 0);
    const refundAmount = Math.round((paise * percent) / 100) / 100;

    const cancellation = await tx.cancellation.create({
      data: {
        bookingId: booking.id,
        userId,
        ticketCount: active.length,
        refundAmount,
      },
    });

    const cancelled = await tx.tickets.updateMany({
      where: { id: { in: ticketIds }, bookingId, status: "CONFIRMED" },
      data: { status: "CANCELLED", cancellationId: cancellation.id },
    });
    if (cancelled.count !== ticketIds.length) {
      throw conflict("These tickets were already cancelled");
    }


    await tx.sessionSeat.updateMany({
      where: { id: { in: sessionSeatIds }, status: "BOOKED" },
      data: { status: "AVAILABLE", lockedUntil: null, bookingId: null },
    });

    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "CANCELLED" },
    });

    return {
      cancellationId: cancellation.id,
      cancelledCount: active.length,
      refundAmount,
      refundRef: cancellation.refundRef,           // null until the gateway refund exists
      refundStatus: cancellation.status,
      paymentRef: booking.paymentRef,
    };
  });

  const { paymentRef, ...response } = result;
  return response;                                 // not { claimed }: the page reads refundAmount, refundRef, refundStatus
};


export {
    payForMovieSeatService,
    confirmBooking,
    cancelMovieBookingService
}