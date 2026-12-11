import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom";
import { getEventDetails } from "../../api/event";
import '../Organizer/styles/OrganizerDashboard.css'
import Table from "../../Components/Organizer/models/Table"
import { getImageSrc } from "../../utils/imageUrl";
import { EventStatusToggle } from "../../Components/Organizer/StatusToggles";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChartLine, faEdit } from "@fortawesome/free-solid-svg-icons";
import Dialog from "@mui/material/Dialog";
import EventVideo from "../../Components/User/Models/EventVideo";
import SessionTable from "./model/SessionTable";

export default function EventDetails() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [addSessionAllowed, setAddSessionAllowed] = useState(true);
  const [tableVersion, setTableVersion] = useState(0);
  const [videoOpen, setVideoOpen] = useState(false);
  const navigate = useNavigate();

  async function loadEvent() {
    try {
      const data = await getEventDetails(id);

      setEvent(data.event);
      console.log("event details -------> ", data.event)
      if(data.event.status==='CLOSED'||data.event.status==='CANCELLED'){
        setAddSessionAllowed(false);
      }
    }
    catch (err) {
      console.log("error occurred in get all events")
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvent();
  }, [id])


  function editEvent(id) {

    navigate(`../editEvent/${id}`);

  }




  async function handleStatusChange(status) {
    setEvent((prev) => ({ ...prev, status }));
    if (status === "DRAFTED" || status === "CLOSED") {
      await loadEvent();
      setTableVersion((v) => v + 1);
    }
  }

  function showStatistics(eventId, sessionId) {
    navigate('/dashboard/bookingStats', {
      state: { eventId, sessionId }
    })
  }

  function showSessionStatistic(sessionId) {
    showStatistics(event.id, sessionId);
  }



  return (
    <>

      {loading ? (
        <p className="od-loading">Loading events...</p>
      ) : !event ? (
        <p>Event not found.</p>
      ) : (

        <div className="ed-container">
          {/* <div className="ed-header">
                <h1>Event Details</h1>
                <p>View your event details here</p>
            </div> */}



          <button className="backBtn" onClick={() => navigate(-1)}>
            &#8249; Back
          </button>




          <div className="ed-card">
            <div className="ed-banner">

              {event.imageUrl ? (
                <img
                  src={getImageSrc(event.imageUrl)}
                  alt={event.Title}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}

                  className="ed-banner-img"
                />
              ) : (
                <div className="ed-banner-placeholder">No image</div>
              )}
            </div>

            <div className="ed-event-top">
              <h1 title="Title" tooltip>{event.Title}</h1>
              <div className="ed-functions">
                <span className={`od-status od-status-${event.status?.toLowerCase()}`} data-tooltip title="Event Status">
                  {event.status}
                </span>
                <span data-tooltip title="Analytics">
                  <FontAwesomeIcon icon={faChartLine} onClick={() => showStatistics(event.id)} style={{ cursor: "pointer" }} /></span>
                
                <span data-tooltip title="Edit Event">
                  <FontAwesomeIcon icon={faEdit} onClick={() => editEvent(event.id)} style={{ cursor: "pointer" }} >
                    Edit event
                  </FontAwesomeIcon>
                  </span>
              </div>
            </div>
            <p className="od-event-description">{event.Description}</p>



            {event.videoUrl && (
              <button className="btn" onClick={() => setVideoOpen(true)}>▶ Watch trailer</button>
            )}



            <Dialog open={videoOpen} onClose={() => setVideoOpen(false)} maxWidth="md" fullWidth
              sx={{
                "& .MuiDialog-paper": {
                  borderRadius: 3,
                  padding: 1,
                  boxShadow: "0 12px 40px rgba(0,0,0,0.25)",
                },
                "& .MuiBackdrop-root": {
                  backgroundColor: "rgba(0,0,0,0.6)",
                  backdropFilter: "blur(3px)",
                },
              }}>
              <EventVideo videoUrl={event.videoUrl} title={event.Title} />
            </Dialog>




            <div className="od-event-tags" style={{ marginTop: "8px" }}>
              {event.category && (
                <span className="od-tag" title="event category" data-tooltip>{event.category}</span>
              )}
              {event.genre && (
                <span className="od-ntag" title="genre" data-tooltip>{event.genre}</span>
              )}
            </div>

            <EventStatusToggle
              eventId={event.id}
              status={event.status ?? "DRAFTED"}
              onChange={handleStatusChange}
            />

          </div>

          <br />

          <div className="ed-sessions">
            <h1 className="ed-session-heading">Sessions</h1>
         <button onClick={() => navigate(`/dashboard/editEvent/${id}`, {state: {addSession: true}})} disabled={!addSessionAllowed}>Add Session</button>
          </div>

          <br />

          <Table key={tableVersion} sessions={event.sessions} showSessionStatistic={showSessionStatistic} />

          {/* <SessionTable sessions = {event.sessions}/> */}

        </div>
      )
      }
    </>
  )
}