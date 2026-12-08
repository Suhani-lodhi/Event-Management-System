import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import "../Organizer/styles/Step1EventForm.css";
import {
  getSessionsByEventId,
  getVenues,
  getSubVenueAvailability,
  updateSessionById,
  createSession,
} from "../../api/event";

const pad = (n) => String(n).padStart(2, "0");

// date from the server -> value for <input type="datetime-local">
const toInputValue = (value) => {
  if (!value) return "";
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// value of a datetime-local input -> exact ISO time for the server
const toIso = (v) => (v ? new Date(v).toISOString() : "");

const validSlot = (d) =>
  !!d.startDateTime &&
  !!d.endDateTime &&
  new Date(d.endDateTime) > new Date(d.startDateTime);

const showTime = (d) =>
  new Date(d).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const busyText = (sv) => {
  const first = sv.conflicts?.[0];
  if (!first) return "not available";
  const more = sv.conflicts.length > 1 ? ` (+${sv.conflicts.length - 1} more)` : "";
  return `booked ${showTime(first.startDateTime)} to ${showTime(first.endDateTime)}${more}`;
};

const noteStyle = { fontSize: 13, color: "grey", margin: "6px 0" };
const warnStyle = { fontSize: 13, color: "#c0392b", margin: "6px 0" };

function SessionCard({ session, index, venues, onSaved }) {
  // what is locked for this session (the server enforces the same rules)
  const activeBookings = session._count?.booking ?? 0;
  const hasPricing =
    (session._count?.sessionCategoryPrices ?? 0) > 0 ||
    (session._count?.sessionSeats ?? 0) > 0;
  const isOver =
    new Date(session.endDateTime) <= new Date() || session.status === "CANCELLED";
  // only draft sessions can be edited; once published they are locked
  const isDraft = session.status === "DRAFTED";
  const timeLocked = activeBookings > 0;
  const venueLocked = activeBookings > 0 || hasPricing;

  const original = {
    startDateTime: toInputValue(session.startDateTime),
    endDateTime: toInputValue(session.endDateTime),
    regStartDateTime: toInputValue(session.regStartdateTime),
    regEndDateTime: toInputValue(session.regEndDateTime),
    venueId: session.subVenue?.venueId ?? "",
    subVenueId: session.subVenueId ?? "",
  };

  const [draft, setDraft] = useState(original);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState(null);

  const change = (field) => (e) =>
    setDraft((prev) => ({ ...prev, [field]: e.target.value }));

  function startEdit() {
    setDraft(original);
    setEditing(true);
  }

  function cancelEdit() {
    setDraft(original);
    setAvailability(null);
    setEditing(false);
  }

  function onVenueChange(e) {
    setDraft((prev) => ({ ...prev, venueId: e.target.value, subVenueId: "" }));
    setAvailability(null);
  }

  // while editing, ask which sub venues are free in this session's slot.
  // This session itself is excluded, so it never clashes with its own old time.
  const needsAvailability =
    editing && !isOver && (!timeLocked || !venueLocked) && !!draft.venueId;

  useEffect(() => {
    if (!needsAvailability) return;
    let stale = false;

    (async () => {
      try {
        const slot = validSlot(draft)
          ? { start: toIso(draft.startDateTime), end: toIso(draft.endDateTime) }
          : {};
        const data = await getSubVenueAvailability({
          venueId: draft.venueId,
          excludeSessionId: session.id,
          ...slot,
        });
        if (!stale) setAvailability(data?.subVenues ?? []);
      } catch {
        if (!stale) toast.error("Could not check sub venue availability");
      }
    })();

    return () => {
      stale = true;
    };
  }, [needsAvailability, draft.venueId, draft.startDateTime, draft.endDateTime]);

  const chosen = availability?.find((sv) => sv.id === draft.subVenueId);
  const clash = !!chosen && !chosen.available;

  async function save() {
    if (!validSlot(draft)) {
      toast.info("End time must be after start time");
      return;
    }
    if (!draft.regStartDateTime || !draft.regEndDateTime) {
      toast.info("Please fill in the registration dates");
      return;
    }
    if (new Date(draft.regEndDateTime) <= new Date(draft.regStartDateTime)) {
      toast.info("Registration must close after it opens");
      return;
    }
    if (new Date(draft.regEndDateTime) > new Date(draft.startDateTime)) {
      toast.info("Registration must close before the session starts");
      return;
    }
    if (!draft.subVenueId) {
      toast.info("Please select a sub venue");
      return;
    }
    if (clash) {
      toast.error("This sub venue is already booked at this time");
      return;
    }

    // send only what the organizer actually changed
    const payload = {};
    if (!timeLocked) {
      if (draft.startDateTime !== original.startDateTime)
        payload.startDateTime = toIso(draft.startDateTime);
      if (draft.endDateTime !== original.endDateTime)
        payload.endDateTime = toIso(draft.endDateTime);
    }
    if (draft.regStartDateTime !== original.regStartDateTime)
      payload.regStartdateTime = toIso(draft.regStartDateTime);
    if (draft.regEndDateTime !== original.regEndDateTime)
      payload.regEndDateTime = toIso(draft.regEndDateTime);
    if (!venueLocked && draft.subVenueId !== original.subVenueId)
      payload.subVenueId = draft.subVenueId;

    if (Object.keys(payload).length === 0) {
      toast.info("Nothing was changed");
      cancelEdit();
      return;
    }

    setSaving(true);
    try {
      await updateSessionById(session.id, payload);
      toast.success(`Session ${index + 1} updated`);
      await onSaved();   // reloads the list, which also resets this card
    } catch (err) {
      toast.error(err.message || "Could not update session");
    } finally {
      setSaving(false);
    }
  }

  // sub venue choices: the checked list while editing, otherwise just the saved one
  const subVenueOptions =
    availability ?? [
      {
        id: original.subVenueId,
        subVenueName: session.subVenue?.subVenueName,
        available: true,
        conflicts: [],
      },
    ];

  const venueKnown = venues.some((v) => v.id === original.venueId);
  const canEditTime = editing && !timeLocked && !isOver;
  const canEditReg = editing && !isOver;
  const canEditVenue = editing && !venueLocked && !isOver;

  return (
    <div className="ce-card">
      <div className="ce-card-header ce-session-card-header">
        <label>Session {index + 1}</label>
        <span style={{ fontSize: 13, color: "grey" }}>{session.status}</span>
      </div>

      <div className="ce-row">
        <div className="ce-col">
          <div className="ce-session-element">
            <label htmlFor={`start-${session.id}`}>Start Date and Time</label>
          </div>
          <input
            type="datetime-local"
            id={`start-${session.id}`}
            className="startDate"
            value={draft.startDateTime}
            disabled={!canEditTime}
            onChange={change("startDateTime")}
          />
        </div>

        <div className="ce-col">
          <div className="ce-session-element">
            <label htmlFor={`end-${session.id}`}>End Date and Time</label>
          </div>
          <input
            type="datetime-local"
            id={`end-${session.id}`}
            className="endDate"
            value={draft.endDateTime}
            min={draft.startDateTime || undefined}
            disabled={!canEditTime}
            onChange={change("endDateTime")}
          />
        </div>
      </div>

      <br />

      <div className="ce-row">
        <div className="ce-col">
          <div className="ce-session-element">
            <label htmlFor={`regStart-${session.id}`}>Registration Start Date Time</label>
          </div>
          <input
            type="datetime-local"
            id={`regStart-${session.id}`}
            className="startDate"
            value={draft.regStartDateTime}
            disabled={!canEditReg}
            onChange={change("regStartDateTime")}
          />
        </div>

        <div className="ce-col">
          <div className="ce-session-element">
            <label htmlFor={`regEnd-${session.id}`}>Registration End Date Time</label>
          </div>
          <input
            type="datetime-local"
            id={`regEnd-${session.id}`}
            className="endDate"
            value={draft.regEndDateTime}
            min={draft.regStartDateTime || undefined}
            disabled={!canEditReg}
            onChange={change("regEndDateTime")}
          />
        </div>
      </div>

      <br />

      <div className="ce-row">
        <div className="ce-col">
          <div className="ce-session-element">
            <label>Venue</label>
          </div>
          <select
            className="subVenue"
            value={draft.venueId}
            disabled={!canEditVenue}
            onChange={onVenueChange}
          >
            {!venueKnown && original.venueId && (
              <option value={original.venueId}>
                {session.subVenue?.venue?.venueName || "Current venue"}
              </option>
            )}
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.venueName}
              </option>
            ))}
          </select>
        </div>

        <div className="ce-col">
          <div className="ce-session-element">
            <label>Sub Venue</label>
          </div>
          <select
            className="subVenue"
            value={draft.subVenueId}
            disabled={!canEditVenue}
            onChange={change("subVenueId")}
          >
            <option value="" disabled>
              {draft.venueId ? "Select Sub Venue" : "Select a venue first"}
            </option>
            {subVenueOptions.map((sv) => (
              <option key={sv.id} value={sv.id} disabled={!sv.available}>
                {sv.subVenueName}
                {!sv.available ? ` (${busyText(sv)})` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {clash && (
        <p style={warnStyle}>
          This sub venue is {busyText(chosen)}. Change the time
          {venueLocked ? "" : " or pick another sub venue"}.
        </p>
      )}

      {isOver && (
        <p style={noteStyle}>This session is over, so it can't be edited.</p>
      )}
      {!isOver && !isDraft && (
        <p style={noteStyle}>This session is published, so it can't be edited.</p>
      )}
      {!isOver && isDraft && timeLocked && (
        <p style={noteStyle}>
          This session has active bookings, so its time and sub venue can't be changed.
          You can still change the registration dates.
        </p>
      )}
      {!isOver && isDraft && !timeLocked && hasPricing && (
        <p style={noteStyle}>
          Pricing is already set for this session, so it can't be moved to another
          sub venue. You can still change its time and registration dates.
        </p>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {!editing ? (
          isDraft && !isOver && (
            <button type="button" onClick={startEdit}>
              Edit
            </button>
          )
        ) : (
          <>
            <button type="button" onClick={save} disabled={saving || clash}>
              {saving ? "Saving..." : "Save"}
            </button>
            <button type="button" onClick={cancelEdit} disabled={saving}>
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const emptyDraft = {
  startDateTime: "",
  endDateTime: "",
  regStartDateTime: "",
  regEndDateTime: "",
  venueId: "",
  subVenueId: "",
};

// A brand new session: nothing is saved until the organizer presses "Save session".
function NewSessionCard({ eventId, venues, version, onCreated, onRemove }) {
  const [draft, setDraft] = useState(emptyDraft);
  const [availability, setAvailability] = useState(null);
  const [saving, setSaving] = useState(false);

  const change = (field) => (e) =>
    setDraft((prev) => ({ ...prev, [field]: e.target.value }));

  function onVenueChange(e) {
    setDraft((prev) => ({ ...prev, venueId: e.target.value, subVenueId: "" }));
    setAvailability(null);
  }

  // which sub venues of the chosen venue are free in this slot
  // (checked again when a session was saved, because that can take a slot)
  useEffect(() => {
    if (!draft.venueId) return;
    let stale = false;

    (async () => {
      try {
        const slot = validSlot(draft)
          ? { start: toIso(draft.startDateTime), end: toIso(draft.endDateTime) }
          : {};
        const data = await getSubVenueAvailability({
          venueId: draft.venueId,
          ...slot,
        });
        if (!stale) setAvailability(data?.subVenues ?? []);
      } catch {
        if (!stale) toast.error("Could not check sub venue availability");
      }
    })();

    return () => {
      stale = true;
    };
  }, [draft.venueId, draft.startDateTime, draft.endDateTime, version]);

  const chosen = availability?.find((sv) => sv.id === draft.subVenueId);
  const clash = !!chosen && !chosen.available;

  async function save() {
    if (!draft.startDateTime || !draft.endDateTime) {
      toast.info("Please fill in the start and end time");
      return;
    }
    if (!validSlot(draft)) {
      toast.info("End time must be after start time");
      return;
    }
    if (new Date(draft.startDateTime) <= new Date()) {
      toast.info("The session must start in the future");
      return;
    }
    if (!draft.regStartDateTime || !draft.regEndDateTime) {
      toast.info("Please fill in the registration dates");
      return;
    }
    if (new Date(draft.regEndDateTime) <= new Date(draft.regStartDateTime)) {
      toast.info("Registration must close after it opens");
      return;
    }
    if (new Date(draft.regEndDateTime) > new Date(draft.startDateTime)) {
      toast.info("Registration must close before the session starts");
      return;
    }
    if (!draft.venueId || !draft.subVenueId) {
      toast.info("Please select a venue and a sub venue");
      return;
    }
    if (clash) {
      toast.error("This sub venue is already booked at this time");
      return;
    }

    setSaving(true);
    try {
      await createSession(eventId, [
        {
          subVenueId: draft.subVenueId,
          startDateTime: toIso(draft.startDateTime),
          endDateTime: toIso(draft.endDateTime),
          regStartDateTime: toIso(draft.regStartDateTime),
          regEndDateTime: toIso(draft.regEndDateTime),
        },
      ]);
      toast.success("Session added");
      await onCreated();   // reloads the saved sessions and removes this card
    } catch (err) {
      // for example: the slot was taken while the form was open
      toast.error(err.message || "Could not add the session");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ce-card">
      <div className="ce-card-header ce-session-card-header">
        <label>New session</label>
        <span style={{ fontSize: 13, color: "grey" }}>not saved yet</span>
      </div>

      <div className="ce-row">
        <div className="ce-col">
          <div className="ce-session-element">
            <label>Start Date and Time</label>
          </div>
          <input
            type="datetime-local"
            className="startDate"
            value={draft.startDateTime}
            min={toInputValue(Date.now())}
            onChange={change("startDateTime")}
          />
        </div>

        <div className="ce-col">
          <div className="ce-session-element">
            <label>End Date and Time</label>
          </div>
          <input
            type="datetime-local"
            className="endDate"
            value={draft.endDateTime}
            min={draft.startDateTime || undefined}
            onChange={change("endDateTime")}
          />
        </div>
      </div>

      <br />

      <div className="ce-row">
        <div className="ce-col">
          <div className="ce-session-element">
            <label>Registration Start Date Time</label>
          </div>
          <input
            type="datetime-local"
            className="startDate"
            value={draft.regStartDateTime}
            onChange={change("regStartDateTime")}
          />
        </div>

        <div className="ce-col">
          <div className="ce-session-element">
            <label>Registration End Date Time</label>
          </div>
          <input
            type="datetime-local"
            className="endDate"
            value={draft.regEndDateTime}
            min={draft.regStartDateTime || undefined}
            onChange={change("regEndDateTime")}
          />
        </div>
      </div>

      <br />

      <div className="ce-row">
        <div className="ce-col">
          <div className="ce-session-element">
            <label>Venue</label>
          </div>
          <select
            className="subVenue"
            value={draft.venueId}
            onChange={onVenueChange}
          >
            <option value="" disabled>
              Select Venue
            </option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.venueName}
              </option>
            ))}
          </select>
        </div>

        <div className="ce-col">
          <div className="ce-session-element">
            <label>Sub Venue</label>
          </div>
          <select
            className="subVenue"
            value={draft.subVenueId}
            onChange={change("subVenueId")}
          >
            <option value="" disabled>
              {draft.venueId ? "Select Sub Venue" : "Select a venue first"}
            </option>
            {(availability ?? []).map((sv) => (
              <option key={sv.id} value={sv.id} disabled={!sv.available}>
                {sv.subVenueName}
                {!sv.available ? ` (${busyText(sv)})` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {draft.venueId && !validSlot(draft) && (
        <p style={noteStyle}>
          Choose the start and end time to see which sub venues are free.
        </p>
      )}

      {clash && (
        <p style={warnStyle}>
          This sub venue is {busyText(chosen)}. Change the time or pick another
          sub venue.
        </p>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button type="button" onClick={save} disabled={saving || clash}>
          {saving ? "Saving..." : "Save session"}
        </button>
        <button type="button" onClick={onRemove} disabled={saving}>
          Remove
        </button>
      </div>
    </div>
  );
}

export default function EditSessions({ eventId }) {
  const [sessions, setSessions] = useState([]);
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  // ids of the new, unsaved session cards shown below the saved ones
  const [newCards, setNewCards] = useState([]);
  // goes up every time the saved sessions are reloaded
  const [version, setVersion] = useState(0);

  async function loadSessions() {
    try {
      const data = await getSessionsByEventId(eventId);
      setSessions(data.sessions ?? []);
      setVersion((v) => v + 1);
    } catch {
      toast.error("Could not load sessions");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (eventId) loadSessions();
  }, [eventId]);

  useEffect(() => {
    async function loadVenues() {
      try {
        const data = await getVenues({ eventId });
        setVenues(data.venues ?? []);
      } catch {
        toast.error("Could not load venues");
      }
    }
    if (eventId) loadVenues();
  }, [eventId]);

  function addNewCard() {
    setNewCards((prev) => [...prev, Date.now()]);
  }

  function removeNewCard(id) {
    setNewCards((prev) => prev.filter((c) => c !== id));
  }

  // a new session was saved: drop its card and reload the saved sessions
  async function handleCreated(cardId) {
    removeNewCard(cardId);
    await loadSessions();
  }

  return (
    <div className="ce-form-page">
      <div className="ce-form-header ce-session-header">
        <h1>Sessions and Venue</h1>
        <button type="button" onClick={addNewCard}>
          Add session
        </button>
      </div>

      {loading ? (
        <p>Loading sessions...</p>
      ) : (
        <>
          {sessions.length === 0 && newCards.length === 0 && (
            <p>This event has no sessions yet. Click "Add session" to create one.</p>
          )}

          {sessions.map((s, i) => (
            <SessionCard
              // a new key after saving makes the card start again from the saved values
              key={`${s.id}-${s.startDateTime}-${s.endDateTime}-${s.regStartdateTime}-${s.regEndDateTime}-${s.subVenueId}`}
              session={s}
              index={i}
              venues={venues}
              onSaved={loadSessions}
            />
          ))}

          {newCards.map((cardId) => (
            <NewSessionCard
              key={cardId}
              eventId={eventId}
              venues={venues}
              version={version}
              onCreated={() => handleCreated(cardId)}
              onRemove={() => removeNewCard(cardId)}
            />
          ))}
        </>
      )}
    </div>
  );
}