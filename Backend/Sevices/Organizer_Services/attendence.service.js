import prisma from "../../index.js"


export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const markAttendanceService = async (bookingId, userId)=>{
     
    const now = new Date();

    const booking = await prisma.booking.findUnique({
        where : {
            id: bookingId,
            status: { in: ["CONFIRMED", "PARTIALLY_CANCELLED"] },
            // session:{
            //     event: {
            //         organizer: {
            //             userid : userId
            //         }
            //     }
            // }
        },
        select:{
            id: true,
            status: true,
            session: {
                select: {
                    id: true,
                    startDateTime: true,
                    endDateTime: true,
                    status: true,
                    event: {
                        select: {
                            status: true
                        }
                    } 
                }
            }
        }
    })

    console.log("booking in attendence", booking);

    if(!booking){
        throw new AppError("Booking not found or you are not authorized", 404);
    }

    const session = booking.session;

    if(session.status === 'CLOSED' || session.status === 'CANCELLED'){
        throw new AppError("this event is closed or cancelled", 401);
    }

    const attendanceStart = new Date(session.startDateTime.getTime() - 3*60*60*1000);

    if(now < attendanceStart){
       throw new AppError("Attendance scanning is not open yet. It opens 3 hours before the session", 400);
    }

    if(now >= session.endDateTime){
        throw new AppError("The session has expired", 400);
    }

    const result = await prisma.tickets.updateMany({
        where: {
            bookingId,
            attended: false,
            status: 'CONFIRMED',
            cancellationId: null
        },
        data:{
            attended: true,
            attendedAt: now,
        }
    })
       
    if(result.count === 0){
        throw new Error("No eligible tickets found. Tickets may already be attended or cancelled");
    }

    return {
        bookingId,
        markedTickets: result.count,
        msg: "Attendance marked successfully"
    }
}