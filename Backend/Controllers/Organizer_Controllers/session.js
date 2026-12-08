import { StatusCodes } from "http-status-codes";
import prisma from "../../index.js";
import {
  assertFound,
  assertOwner,
  sendError,
  ServiceError,
} from "../../utils/serviceError.js";
import {
  validateSessions,
  getUniqueSubVenueIds,
  assertSubVenuesFound,
  buildSessionData,
  buildSessionUpdateData,
  assertSlotsFree,
  toSlotConflict,
  SLOT_HOLDING_STATUSES,
} from "../../Sevices/Organizer_Services/session.service.js";
import { findOrganizer } from "../../utils/findOrganizer.js";

const createSession = async (req, res) => {
  try {
    const { eventId } = req.params;
    const validated = validateSessions(req.body);

    const organizer = await findOrganizer(req.user.id);
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    assertFound(event, "event not found");
    assertOwner(
      event,
      organizer,
      "not authorized to add sessions to this event",
    );

    const subVenueIds = getUniqueSubVenueIds(validated);
    const count = await prisma.subVenue.count({
      where: { id: { in: subVenueIds } },
    });
    assertSubVenuesFound(count, subVenueIds);

    // check and save in one transaction, so nobody can take the slot in between
    const sessions = await prisma.$transaction(async (tx) => {
      await assertSlotsFree(tx, validated);

      // a session added to a live event goes live with it; otherwise it stays a draft.
      // (as a draft inside a live event, its registration would never open)
      const sessionStatus = ["PUBLISHED", "ACTIVE"].includes(event.status)
        ? "PUBLISHED"
        : "DRAFTED";

      const created = [];
      for (const v of validated) {
        created.push(
          await tx.session.create({
            data: { ...buildSessionData(eventId, v), status: sessionStatus },
          }),
        );
      }
      return created;
    });

    res.status(StatusCodes.CREATED).json({
      sessions,
      msg: `${sessions.length} session(s) created successfully`,
      success: true,
    });
  } catch (err) {
    sendError(res, toSlotConflict(err), "could not create session(s)");
  }
};

const getSessionsByEventId = async (req, res) => {
  try {
    const { eventId } = req.params;
    console.log("ID-------------------", eventId);

    const sessions = await prisma.session.findMany({
      where: { eventId: req.params.eventId },
      orderBy: { startDateTime: "asc" },
      include: {
        subVenue: { include: { venue: true } },
        // used by the edit page to lock what can no longer change
        _count: {
          select: {
            booking: {
              where: { status: { in: ["CONFIRMED", "PARTIALLY_CANCELLED"] } },
            },
            sessionCategoryPrices: true,
            sessionSeats: true,
          },
        },
      },
    });

    res.status(StatusCodes.OK).json({ sessions, success: true });
  } catch (err) {
    sendError(res, err, "could not fetch sessions");
  }
};

const getSessionById = async (req, res) => {
  try {
    const session = await prisma.session.findUnique({
      where: { id: req.params.sessionId },
    });
    assertFound(session, "session not found");

    res.status(StatusCodes.OK).json({ session, success: true });
  } catch (err) {
    sendError(res, err, "could not fetch sessions");
  }
};

const updateSessionById = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const organizer = await findOrganizer(req.user.id);
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { event: true },
    });
    assertFound(session, "session not found");
    assertOwner(
      session.event,
      organizer,
      "not authorized to update this session",
    );

    const data = buildSessionUpdateData(req.body, session);

    const updated = await prisma.$transaction(async (tx) => {
      const conflict = (msg) => new ServiceError(msg, StatusCodes.CONFLICT);

      // a session that is over (or cancelled) can't be edited
      if (session.endDateTime <= new Date() || session.status === "CANCELLED") {
        throw conflict("This session is over and can't be edited");
      }

      // only draft sessions can be edited
      if (session.status !== "DRAFTED") {
        throw conflict(
          "Only draft sessions can be edited. This session is published.",
        );
      }

      // compare to the minute, because the form works in minutes
      const minute = (d) => Math.floor(d.getTime() / 60000);
      const timeChanged =
        minute(data.startDateTime) !== minute(session.startDateTime) ||
        minute(data.endDateTime) !== minute(session.endDateTime);
      const subVenueChanged =
        Boolean(data.subVenueId) && data.subVenueId !== session.subVenueId;

      // people have booked this session: its time and sub venue must stay as they are
      if (timeChanged || subVenueChanged) {
        const activeBookings = await tx.booking.count({
          where: {
            sessionId,
            status: { in: ["CONFIRMED", "PARTIALLY_CANCELLED"] },
          },
        });
        if (activeBookings > 0) {
          throw conflict(
            "This session already has bookings, so its time and sub venue can't be changed",
          );
        }
      }

      // pricing and seats belong to the old sub venue's seat categories
      if (subVenueChanged) {
        const [pricing, seats] = await Promise.all([
          tx.sessionCategoryPrice.count({ where: { sessionId } }),
          tx.sessionSeat.count({ where: { sessionId } }),
        ]);
        if (pricing > 0 || seats > 0) {
          throw conflict(
            "Pricing is already set for this session, so it can't be moved to another sub venue",
          );
        }
      }

      // only sessions that hold their slot are checked, and never against themselves
      if (SLOT_HOLDING_STATUSES.includes(session.status)) {
        await assertSlotsFree(
          tx,
          [
            {
              subVenueId: data.subVenueId ?? session.subVenueId,
              start: data.startDateTime,
              end: data.endDateTime,
            },
          ],
          { excludeSessionId: sessionId },
        );
      }
      return tx.session.update({ where: { id: sessionId }, data });
    });

    res.status(StatusCodes.OK).json({
      session: updated,
      msg: "session updated successfully",
      success: true,
    });
  } catch (err) {
    sendError(res, toSlotConflict(err), "could not update session");
  }
};

const deleteSessionById = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const organizer = await findOrganizer(req.user.id);
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { event: true },
    });
    assertFound(session, "session not found");
    assertOwner(
      session.event,
      organizer,
      "not authorized to delete this session",
    );

    await prisma.session.delete({ where: { id: sessionId } });

    res.status(StatusCodes.OK).json({
      msg: "session deleted successfully",
      success: true,
    });
  } catch (err) {
    sendError(res, err, "could not delete session");
  }
};

export {
  createSession,
  getSessionsByEventId,
  getSessionById,
  updateSessionById,
  deleteSessionById,
};
