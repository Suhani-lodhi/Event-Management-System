import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import '../Organizer/styles/Step1EventForm.css'
import { useEffect, useRef, useState } from 'react';
import { faCopy, faTrash } from '@fortawesome/free-solid-svg-icons';
import { getVenues, createSession, getSubVenueAvailability } from '../../api/event';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';

// datetime-local gives "2026-12-05T14:00" (no timezone). Send an exact ISO time instead.
const toIso = (v) => (v ? new Date(v).toISOString() : "");

// a slot can be checked only when both times are filled in and the end is after the start
const validSlot = (s) =>
  !!s.startDateTime &&
  !!s.endDateTime &&
  new Date(s.endDateTime) > new Date(s.startDateTime);

const showTime = (d) =>
  new Date(d).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

// "booked 5 Dec, 2:00 pm to 5 Dec, 4:00 pm (+1 more)"
const busyText = (sv) => {
  const first = sv.conflicts?.[0];
  if (!first) return "not available";
  const more = sv.conflicts.length > 1 ? ` (+${sv.conflicts.length - 1} more)` : "";
  return `booked ${showTime(first.startDateTime)} to ${showTime(first.endDateTime)}${more}`;
};

const newSession = (id) => ({
  id,
  startDateTime: "",
  endDateTime: "",
  regStartDateTime: "",
  regEndDateTime: "",
  venueId: "",
  subVenueId: "",
  availability: null,        // sub venues of the chosen venue, each marked available or not
  loadingSubVenues: false,
});

export default function Step2Session(props) {

    const [sessions, setSessions] = useState([newSession(1)]);

    const [venues, setVenues] = useState([]);
    const [loadingVenue, setLoadingVenue] = useState(true);
    const navigate = useNavigate();

    // always holds the latest sessions, so async code never reads old values
    const sessionsRef = useRef(sessions);
    sessionsRef.current = sessions;

    // per session: number of the newest availability request (older answers are ignored)
    const latestRequest = useRef({});


 const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .split("T")[0];

  function addSession() {
    setSessions((prev) => [...prev, newSession(Date.now())]);
  }

  function removeSession(id) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }

  function updateSession(id, field, value) {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  }

  function copySession(id) {
  setSessions((prev) => {
    const index = prev.findIndex((s) => s.id === id);
    if (index === -1) return prev;

    const original = prev[index];
    const duplicate = { ...original, id: Date.now() };

    const updated = [...prev];
    updated.splice(index + 1, 0, duplicate); // insert right after the original
    return updated;
  });
}

useEffect(()=>{
  async function getVenue(){
      console.log("getVenues", props)
       const data = await getVenues({eventId: props.id ? props.id : props.eventId});
       setVenues(data.venues)
       setLoadingVenue(false)
  }
  getVenue()

},[props.id, props.eventId])

useEffect(()=>{
  console.log("create event called")
  if(props.createEvent){
    console.log("vapas create event kar do")
    props.setStep(1);
  }
},[props.createEvent])


// Asks the backend which sub venues of this session's venue are free in its time slot.
// If the chosen sub venue is no longer free, it is cleared.
async function refreshAvailability(id) {
  const s = sessionsRef.current.find((x) => x.id === id);
  if (!s || !s.venueId) return;

  const requestNo = (latestRequest.current[id] = (latestRequest.current[id] || 0) + 1);
  updateSession(id, "loadingSubVenues", true);

  try {
    const slot = validSlot(s)
      ? { start: toIso(s.startDateTime), end: toIso(s.endDateTime) }
      : {};
    const data = await getSubVenueAvailability({ venueId: s.venueId, ...slot });

    if (latestRequest.current[id] !== requestNo) return;   // a newer request is running

    const list = data?.subVenues ?? [];
    const chosen = list.find((sv) => sv.id === s.subVenueId);
    const lostIt = !!chosen && !chosen.available;
    if (lostIt) {
      toast.warn("The sub venue you picked is not free at this time. Please choose another.");
    }

    setSessions((prev) =>
      prev.map((x) =>
        x.id === id
          ? {
              ...x,
              availability: list,
              loadingSubVenues: false,
              subVenueId: lostIt ? "" : x.subVenueId,
            }
          : x
      )
    );
  } catch (err) {
    if (latestRequest.current[id] !== requestNo) return;
    updateSession(id, "loadingSubVenues", false);
    toast.error("Could not check sub venue availability");
  }
}

// check again whenever a session's venue or time changes
const availabilityKey = sessions
  .map((s) => `${s.id}|${s.venueId}|${s.startDateTime}|${s.endDateTime}`)
  .join(";");

useEffect(() => {
  sessions.forEach((s) => {
    if (s.venueId) refreshAvailability(s.id);
  });
}, [availabilityKey]);


function onVenueChange(id, venueId) {
  setSessions((prev) =>
    prev.map((s) =>
      s.id === id ? { ...s, venueId, subVenueId: "", availability: null } : s
    )
  );
}

// is this sub venue already used by another session in this same form at an overlapping time?
function usedByOtherSession(session, subVenueId) {
  if (!subVenueId || !validSlot(session)) return false;
  const start = new Date(session.startDateTime).getTime();
  const end = new Date(session.endDateTime).getTime();

  return sessions.some(
    (o) =>
      o.id !== session.id &&
      o.subVenueId === subVenueId &&
      validSlot(o) &&
      start < new Date(o.endDateTime).getTime() &&
      end > new Date(o.startDateTime).getTime()
  );
}


async function submitSession(){
    if (sessions.some((s) => usedByOtherSession(s, s.subVenueId))) {
      toast.error("Two sessions use the same sub venue at the same time. Change one of them.");
      return;
    }

    // same fields as before, with exact ISO times (and both spellings of the registration start)
    const payload = sessions.map(({ availability, loadingSubVenues, ...s }) => ({
      ...s,
      startDateTime: toIso(s.startDateTime),
      endDateTime: toIso(s.endDateTime),
      regStartDateTime: toIso(s.regStartDateTime),
      regEndDateTime: toIso(s.regEndDateTime),
      regStartdateTime: toIso(s.regStartDateTime),
    }));

    try {
      const res = await createSession(props.eventId, payload)
      if(res.status){
        toast.success("sessions created successfully")
        props.setStep((prev) => prev+1);
      }
      else{
        toast.error(res?.message || res?.msg || "Something went wrong")
        sessions.forEach((s) => refreshAvailability(s.id));
      }
    } catch (err) {
      // for example 409: a slot was taken while the form was open
      toast.error(err?.response?.data?.message || err?.response?.data?.msg || err?.message || "Something went wrong");
      sessions.forEach((s) => refreshAvailability(s.id));
    }
}

function addVenue(){
  navigate("/dashboard/myVenues", { state: { openAddVenue: true } })
}
   

    return (
        <>
            <div className="ce-form-page">
                <div className="ce-form-header ce-session-header">
                    <h1>Create Sessions</h1>
                    <button onClick={addSession}>Add sessions</button>
                </div>

                 <form action={submitSession}>
          {sessions.map((session, index) => (
            <div className="ce-card" key={session.id}>
              <div className="ce-card-header ce-session-card-header">
                <label>Session {index + 1}</label>

                 <div>
                    {sessions.length > 1 && (
                  <FontAwesomeIcon icon={faTrash}
                  className='session-icon'
                  type="button"
                    onClick={() => removeSession(session.id)}
                  />

                )}
                <FontAwesomeIcon icon={faCopy} 
                 className='session-icon'
                 type="button"
                    onClick={() => copySession(session.id)}
                />
                 </div>
            
              </div>

              <div className="ce-row">
                <div className="ce-col">
                  <div className="ce-session-element">
                    <label htmlFor={`startDate-${session.id}`} >
                      Start Date and Time
                    </label>
                  </div>
                  <input
                    type="datetime-local"
                    name="startDateTime"
                    id={`startDate-${session.id}`}
                    defaultValue={session.startDateTime}
                    className='startDate'
                    min={today}
                    onChange={(e) =>
                      updateSession(session.id, "startDateTime", e.target.value)
                    }
                  />
                </div>

                <div className="ce-col">
                  <div className="ce-session-element">
                    <label htmlFor={`endDate-${session.id}`}>
                      End Date and Time
                    </label>
                  </div>
                  <input
                    type="datetime-local"
                    name="endDateTime"
                    id={`endDate-${session.id}`}
                    defaultValue={session.endDateTime}
                    min={session.startDateTime || undefined}
                    className='endDate'
                    onChange={(e) =>
                      updateSession(session.id, "endDateTime", e.target.value)
                    }
                  />
                </div>
              </div>

              <br />


              <div className="ce-row">
                <div className="ce-col">
                  <div className="ce-session-element">
                    <label htmlFor={`regStartDate-${session.id}`} >
                      Registration Start Date Time
                    </label>
                  </div>
                  <input
                    type="datetime-local"
                    name="regStartdateTime"
                    id={`regStartDate-${session.id}`}
                    defaultValue={session.regStartDateTime}
                    className='startDate'
                    onChange={(e) =>
                      updateSession(session.id, "regStartDateTime", e.target.value)
                    }
                  />
                </div>

                <div className="ce-col">
                  <div className="ce-session-element">
                    <label htmlFor={`regEndDate-${session.id}`}>
                      Registration End Date Time
                    </label>
                  </div>
                  <input
                    type="datetime-local"
                    name="regEndDateTime"
                    id={`regEndDate-${session.id}`}
                    defaultValue={session.regEndDateTime}
                    min={session.regStartDateTime || undefined}
                    className='endDate'
                    onChange={(e) =>
                      updateSession(session.id, "regEndDateTime", e.target.value)
                    }
                  />
                </div>
              </div>



<br/>


              <div className="ce-session-element">
                <label htmlFor={`subVenue-${session.id}`}>Select Venue</label>
                <button title="Add your venue if not listed" onClick={addVenue} type='button'>Add your Venue</button>
              </div>
              <select
                name="venueId"
                className='subVenue'
                value={session.venueId}
                onChange={(e) => onVenueChange(session.id, e.target.value)}
                required
              >
                <option value="" disabled>
                  Select Venue
                </option>
                {loadingVenue || venues.length === 0 ? <option>loading venues</option>
                :
                  <>
                    {
                      venues.map((v)=>{
                        return <option key={v.id} value={v.id}>{v.venueName}</option>
                      })
                    }
                  </>
                }
              </select>

              {session.venueId && !validSlot(session) && (
                <p style={{ fontSize: 13, color: "grey", margin: "4px 0" }}>
                  Choose the start and end time first to see which sub venues are free.
                </p>
              )}





             <select
                name="subVenueId"
                className='subVenue'
                value={session.subVenueId}
                onChange={(e) =>
                  updateSession(session.id, "subVenueId", e.target.value)
                }
                required
              >
                <option value="" disabled>
                  Select Sub Venue
                </option>
                {!session.venueId ? <option disabled>Select a venue first</option> :
                 session.loadingSubVenues && !session.availability ? <option disabled>loading sub venues</option> :
                 (session.availability ?? []).length === 0 ? <option disabled>No subVenues available yet</option>
                :
                  <>
                    {
                      session.availability.map((sv)=>{
                        const inForm = usedByOtherSession(session, sv.id);
                        const unavailable = !sv.available || inForm;
                        return (
                          <option key={sv.id} value={sv.id} disabled={unavailable}>
                            {sv.subVenueName}
                            {unavailable
                              ? ` (${inForm ? "used by another session below" : busyText(sv)})`
                              : ""}
                          </option>
                        );
                      })
                    }
                  </>
                }
              </select>

              {usedByOtherSession(session, session.subVenueId) && (
                <p style={{ fontSize: 13, color: "#c0392b", margin: "4px 0" }}>
                  Another session in this form uses this sub venue at the same time. Change the time or the sub venue.
                </p>
              )}






            </div>
          ))}


          <button>Add sessions and move next</button>
        </form>
            </div>
        </>
    )
}